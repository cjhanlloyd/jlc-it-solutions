/// <reference types="@cloudflare/workers-types" />
// Promo Page storefront: the owner's products, and guests' codes, taps and orders.
import { findManagedInvitation, isLive, manageWrite } from '../../../server/customer-session';
import { photoError, putPhoto, rand6 } from '../../../server/event-features';
import { extrasOf, ifTable, photosInput, withPhotos } from '../../../server/item-photos';
import { decodeSegment, findGuestInvitation, todayUtc } from '../../../server/guest-invitation';
import { notifyPromoOrder } from '../../../server/order-emails';
import { sha256 } from '../../../server/crypto';
import { turnstileError } from '../../../server/turnstile';
import { CODE_ERROR, codeMatches, insightsOf, itemOf, itemView, ORDER_STATUSES, phToday, priceOrder, PROMO_LIMITS, promoOpen, USED_UP_ERROR, validateItem } from '../../../shared/promo-pages';
import { tierOf } from '../../../shared/tiers';

interface Env { DB: D1Database; PHOTOS: R2Bucket; TURNSTILE_SECRET_KEY?: string }

const json = (data: unknown, status = 200) => Response.json(data, { status });
const parse = (s: string, fallback: unknown) => { try { return JSON.parse(s); } catch { return fallback; } };
const NOT_FOUND = () => json({ error: 'Promo page not found.' }, 404);
const DATE_RE = /^\d{4}-\d\d-\d\d$/;

export const onRequest: PagesFunction<Env> = (context) => manageWrite(context.env.DB, context.request, () => dispatch(context));

async function dispatch({ request, env, waitUntil }: EventContext<Env, any, any>): Promise<Response> {
  const route = `${request.method} ${new URL(request.url).pathname.replace(/\/+$/, '')}`;
  try {
    const m = route.match(/^POST \/api\/promo\/manage\/items(?:\/(order|\d+)(\/delete)?)?$/);
    if (m || route === 'GET /api/promo/manage/items') {
      const inv = await findManagedInvitation(env.DB, request);
      if (!inv || inv.product_type !== 'promo_page') return NOT_FOUND();
      if (!m) return json({ items: await withPhotos(env.DB, inv.id, ((await env.DB.prepare('SELECT * FROM campaign_items WHERE invitation_id = ? ORDER BY sort_order, id').bind(inv.id).all<any>()).results || []).map(itemView)) });
      const body: any = await request.json().catch(() => ({}));
      if (!m[1]) return await createItem(env, inv, body);
      if (m[1] === 'order') return await reorder(env, inv, body);
      return m[2] ? await deleteItem(env, inv, Number(m[1])) : await updateItem(env, inv, Number(m[1]), body);
    }
    const o = route.match(/^(?:GET \/api\/promo\/manage\/(orders|orders\.csv|insights)|POST \/api\/promo\/manage\/orders\/(\d+)\/status)$/);
    if (o) {
      const inv = await findManagedInvitation(env.DB, request);
      if (!inv || inv.product_type !== 'promo_page') return NOT_FOUND();
      if (!isLive(inv)) return json({ error: 'Available once your invitation is live.' }, 409);
      if (o[2]) return await setStatus(env, inv, Number(o[2]), await request.json().catch(() => ({})));
      if (o[1] === 'insights') return await insights(env, inv);
      const rows = await ordersOf(env, inv);
      return o[1] === 'orders' ? json({ orders: rows.map(orderView), promoCode: parse(inv.details, {}).promoCode ?? null }) : ordersCsv(rows, inv.slug);
    }
    const g = route.match(/^POST \/api\/promo\/i\/([^/]+)\/(code|tap|order)$/);
    if (g) {
      const slug = decodeSegment(g[1]);
      const inv = slug === null ? null : await findGuestInvitation(env.DB, slug);
      if (!inv || inv.product_type !== 'promo_page') return NOT_FOUND();
      const body: any = await request.json().catch(() => ({}));
      if (g[2] === 'code') return await code(request, env, inv, body);
      if (g[2] === 'tap') return await tap(env, inv, body);
      return await order(request, env, inv, body, waitUntil);
    }
    return json({ error: 'Not found.' }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}

const cap = (inv: any) => PROMO_LIMITS.items[tierOf(inv)];

async function createItem(env: Env, inv: any, body: any): Promise<Response> {
  const v = validateItem(body);
  if (v.ok === false) return json({ error: v.error }, 400);
  const photo = body.photo ?? null;
  if (photo !== null) { const err = photoError(photo); if (err) return json({ error: err }, 400); }
  const extra = photosInput(body.photos, tierOf(inv) === 'premium', photoError, []);
  if ('error' in extra) return json({ error: extra.error }, 400);
  const name = () => `item-${Date.now()}-${rand6()}`;
  const key = photo ? await putPhoto(env, inv.id, name(), photo) : null;
  const extraKeys: [number, string][] = [];
  const i = v.item as Required<typeof v.item>;
  try {
    for (const p of extra.list ?? []) extraKeys.push([extraKeys.length + 1, await putPhoto(env, inv.id, name(), p)]);
    // One statement, so the tier cap holds under concurrent saves
    const ins = await env.DB.prepare(
      `INSERT INTO campaign_items (invitation_id, name, description, price_centavos, sale_price_centavos, tag, availability, mode, photo_key, sort_order)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT MAX(sort_order) + 1 FROM campaign_items WHERE invitation_id = ?), 0)
       WHERE (SELECT COUNT(*) FROM campaign_items WHERE invitation_id = ?) < ?`,
    ).bind(inv.id, i.name, i.description, i.priceCentavos, i.salePriceCentavos, i.tag, i.availability, i.mode, key, inv.id, inv.id, cap(inv)).run();
    if (!ins.meta.changes) {
      await Promise.all([key, ...extraKeys.map(([, k]) => k)].filter(Boolean).map((k) => env.PHOTOS.delete(k!)));
      return json({ error: `You can add up to ${cap(inv)} products.` }, 400);
    }
    const id = ins.meta.last_row_id;
    if (extraKeys.length) {
      try {
        await env.DB.batch(extraKeys.map(([n, k]) => env.DB.prepare('INSERT INTO campaign_item_photos (item_id, sort, key) VALUES (?, ?, ?)').bind(id, n, k)));
      } catch (e) {
        await env.DB.prepare('DELETE FROM campaign_items WHERE id = ?').bind(id).run();
        throw e;
      }
    }
    const [item] = await withPhotos(env.DB, inv.id, [itemView(await env.DB.prepare('SELECT * FROM campaign_items WHERE id = ?').bind(id).first<any>() as any)]);
    return json({ item });
  } catch (e) {
    await Promise.all([key, ...extraKeys.map(([, k]) => k)].filter(Boolean).map((k) => env.PHOTOS.delete(k!)));
    throw e;
  }
}

async function updateItem(env: Env, inv: any, id: number, body: any): Promise<Response> {
  const row = await env.DB.prepare('SELECT * FROM campaign_items WHERE id = ? AND invitation_id = ?').bind(id, inv.id).first<any>();
  if (!row) return json({ error: 'Product not found.' }, 404);
  const v = validateItem(body, true);
  if (v.ok === false) return json({ error: v.error }, 400);
  // validateItem cannot compare a lone sale price with the stored price, so check the merged result
  const m = { ...itemOf(row), ...v.item };
  if (m.salePriceCentavos !== null && m.salePriceCentavos >= m.priceCentavos) return json({ error: 'The sale price must be lower than the price.' }, 400);
  const old = body.photos === undefined ? [] : await extrasOf(env.DB, id);
  const extra = photosInput(body.photos, tierOf(inv) === 'premium', photoError, old.map((e) => e.key));
  if ('error' in extra) return json({ error: extra.error }, 400);
  let key: string | null = row.photo_key;
  if (body.photo === null) key = null;
  else if (body.photo !== undefined) {
    const err = photoError(body.photo);
    if (err) return json({ error: err }, 400);
    key = await putPhoto(env, inv.id, `item-${Date.now()}-${rand6()}`, body.photo);
  }
  // One atomic batch: the extras list is rewritten 1..n with the item. Objects are deleted only after it commits;
  // if it fails, only this request's uploads go and the database is as it was.
  const added: string[] = [], writes: D1PreparedStatement[] = [];
  let stale: string[] = [];
  try {
    if (extra.list) {
      const final: string[] = [];
      for (const p of extra.list) {
        if (p.startsWith('/photos/')) final.push(p.slice('/photos/'.length));
        else { const k = await putPhoto(env, inv.id, `item-${Date.now()}-${rand6()}`, p); added.push(k); final.push(k); }
      }
      stale = old.map((e) => e.key).filter((k) => !final.includes(k));
      writes.push(env.DB.prepare('DELETE FROM campaign_item_photos WHERE item_id = ?').bind(id),
        ...final.map((k, n) => env.DB.prepare('INSERT INTO campaign_item_photos (item_id, sort, key) VALUES (?, ?, ?)').bind(id, n + 1, k)));
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE campaign_items SET name = ?, description = ?, price_centavos = ?, sale_price_centavos = ?, tag = ?, availability = ?, mode = ?, photo_key = ? WHERE id = ? AND invitation_id = ?')
        .bind(m.name, m.description, m.priceCentavos, m.salePriceCentavos, m.tag, m.availability, m.mode, key, id, inv.id), ...writes]);
  } catch (e) {
    if (key && key !== row.photo_key) await env.PHOTOS.delete(key);
    await Promise.all(added.map((k) => env.PHOTOS.delete(k)));
    throw e;
  }
  if (row.photo_key && row.photo_key !== key) await env.PHOTOS.delete(row.photo_key);
  await Promise.all(stale.map((k) => env.PHOTOS.delete(k)));
  const [item] = await withPhotos(env.DB, inv.id, [itemView({ ...row, name: m.name, description: m.description, price_centavos: m.priceCentavos, sale_price_centavos: m.salePriceCentavos, tag: m.tag, availability: m.availability, mode: m.mode, photo_key: key })]);
  return json({ item });
}

async function deleteItem(env: Env, inv: any, id: number): Promise<Response> {
  const row = await env.DB.prepare('SELECT photo_key FROM campaign_items WHERE id = ? AND invitation_id = ?').bind(id, inv.id).first<any>();
  if (!row) return json({ error: 'Product not found.' }, 404);
  const extras = await extrasOf(env.DB, id);
  await env.DB.prepare('DELETE FROM campaign_items WHERE id = ? AND invitation_id = ?').bind(id, inv.id).run();
  await ifTable(() => env.DB.prepare('DELETE FROM campaign_item_photos WHERE item_id = ?').bind(id).run(), null);
  await Promise.all([...(row.photo_key ? [row.photo_key] : []), ...extras.map((e) => e.key)].map((k) => env.PHOTOS.delete(k)));
  return json({ ok: true });
}

async function reorder(env: Env, inv: any, body: any): Promise<Response> {
  const ids = body.ids;
  if (!Array.isArray(ids) || ids.length > 100 || ids.some((n) => !Number.isInteger(n))) return json({ error: 'The product order is invalid.' }, 400);
  if (ids.length) await env.DB.batch(ids.map((n: number, i: number) => env.DB.prepare('UPDATE campaign_items SET sort_order = ? WHERE id = ? AND invitation_id = ?').bind(i, n, inv.id)));
  return json({ ok: true });
}

// A use is an order that carried the code and was not cancelled
const USES_SQL = "(SELECT COUNT(*) FROM campaign_orders WHERE invitation_id = ? AND promo_code = ? AND status != 'cancelled')";
const usesLeft = async (env: Env, inv: any, promo: { code: string; maxUses: number }) =>
  promo.maxUses - (await env.DB.prepare(`SELECT ${USES_SQL} AS n`).bind(inv.id, promo.code).first<any>()).n;

const CODE_TRIES_PER_HOUR = 20;
async function code(request: Request, env: Env, inv: any, body: any): Promise<Response> {
  const promo = parse(inv.details, {}).promoCode;
  if (codeMatches(promo, body.code)) {
    if (!promo.maxUses) return json({ percentOff: promo.percentOff });
    const left = await usesLeft(env, inv, promo);
    return left > 0 ? json({ percentOff: promo.percentOff, usesLeft: left }) : json({ error: USED_UP_ERROR }, 400);
  }
  // Wrong tries are counted per visitor (the order form checks the code again behind Turnstile)
  const visitor = await sha256(request.headers.get('CF-Connecting-IP') || 'unknown');
  const ins = await env.DB.prepare(
    "INSERT INTO campaign_code_fails (invitation_id, visitor) SELECT ?, ? WHERE (SELECT COUNT(*) FROM campaign_code_fails WHERE invitation_id = ? AND visitor = ? AND created_at >= datetime('now', '-1 hour')) < ?",
  ).bind(inv.id, visitor, inv.id, visitor, CODE_TRIES_PER_HOUR).run();
  return ins.meta.changes ? json({ error: CODE_ERROR }, 400) : json({ error: 'Too many tries. Please wait a few minutes.' }, 429);
}

const bump = (env: Env, invId: number, itemId: number) => env.DB.prepare(
  'INSERT INTO campaign_stats (invitation_id, day, item_id, taps) VALUES (?, ?, ?, 1) ON CONFLICT (invitation_id, day, item_id) DO UPDATE SET taps = taps + 1',
).bind(invId, todayUtc(), itemId).run();

async function tap(env: Env, inv: any, body: any): Promise<Response> {
  const hit = Number.isInteger(body.itemId) && inv.status === 'live'
    ? await env.DB.prepare('SELECT id FROM campaign_items WHERE id = ? AND invitation_id = ?').bind(body.itemId, inv.id).first<any>() : null;
  if (hit) await bump(env, inv.id, hit.id);
  return new Response(null, { status: 204 });
}

async function order(request: Request, env: Env, inv: any, body: any, waitUntil: (p: Promise<unknown>) => void): Promise<Response> {
  const spam = await turnstileError(request, env.TURNSTILE_SECRET_KEY, body.turnstileToken);
  if (spam) return spam;
  const details = parse(inv.details, {});
  if (inv.status !== 'live' || !promoOpen(details, new Date())) return json({ error: 'This promo has ended.' }, 400);
  const bad = (error: string) => json({ error }, 400);

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > PROMO_LIMITS.name) return bad(`Please enter your name (up to ${PROMO_LIMITS.name} characters).`);
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const digits = rawPhone.replace(/\D/g, '');
  if (!/^\+?\d[\d -]*$/.test(rawPhone) || digits.length < 7 || digits.length > 15) return bad('Please enter a valid phone number.');
  // Digits only; 09XXXXXXXXX, 9XXXXXXXXX, 639XXXXXXXXX and +639XXXXXXXXX are one Philippine number
  const phone = digits.replace(/^(?:0|63)?(9\d{9})$/, '63$1');

  const { results } = await env.DB.prepare('SELECT * FROM campaign_items WHERE invitation_id = ?').bind(inv.id).all<any>();
  const priced = priceOrder((results || []).map(itemOf), body.lines, details.promoCode, body.code);
  if (priced.ok === false) return bad(priced.error);

  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim() : '').slice(0, max);
  // A date must fall between today and the promo's end date
  const dateError = (d: string) => (d < phToday(new Date()) ? 'Please choose today or a later date.' : d > details.eventDate ? 'Please choose a date on or before the promo end date.' : '');
  const reserve = priced.lines.some((l) => l.mode === 'reserve');
  let fulfilment: string = body.fulfilment, date: string | null = null, time: string | null = null, party: number | null = null;
  const address = text(body.address, 300);
  if (reserve) {
    if (typeof body.date !== 'string' || !DATE_RE.test(body.date) || Number.isNaN(Date.parse(body.date))) return bad('Please choose a date for your reservation.');
    if (dateError(body.date)) return bad(dateError(body.date));
    if (!Number.isInteger(body.partySize) || body.partySize < 1 || body.partySize > PROMO_LIMITS.partyMax) return bad(`Party size must be from 1 to ${PROMO_LIMITS.partyMax}.`);
    fulfilment = 'reserve'; date = body.date; party = body.partySize;
  } else {
    if (!(details.fulfilment || []).includes(fulfilment)) return bad('Please choose delivery or pickup.');
    if (fulfilment === 'delivery' && !address) return bad('Please enter your delivery address.');
    if (details.askDate && typeof body.date === 'string' && DATE_RE.test(body.date) && !Number.isNaN(Date.parse(body.date))) {
      if (dateError(body.date)) return bad(dateError(body.date));
      date = body.date;
    }
  }
  if (typeof body.time === 'string' && /^\d\d:\d\d$/.test(body.time)) time = body.time;

  const reference = `P-${rand6()}`;
  const used = typeof body.code === 'string' && body.code.trim() ? details.promoCode.code : null;
  const maxUses: number | null = (used && details.promoCode.maxUses) || null;
  // One statement, so all the caps hold under concurrent orders (like the RSVP cap)
  const ins = await env.DB.prepare(
    `INSERT INTO campaign_orders (invitation_id, reference, customer_name, phone, items, subtotal_centavos, discount_centavos, total_centavos, promo_code, fulfilment, address, preferred_date, preferred_time, party_size, notes)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM campaign_orders WHERE invitation_id = ?) < ?
       AND (SELECT COUNT(*) FROM campaign_orders WHERE invitation_id = ? AND phone = ? AND created_at >= datetime('now', '-1 hour')) < ?
       AND (? IS NULL OR ${USES_SQL} < ?)`,
  ).bind(inv.id, reference, name, phone, JSON.stringify(priced.lines), priced.subtotal, priced.discount, priced.total, used,
    fulfilment, fulfilment === 'delivery' ? address : '', date, time, party, text(body.notes, PROMO_LIMITS.notes),
    inv.id, PROMO_LIMITS.ordersPerPage, inv.id, phone, PROMO_LIMITS.ordersPerPhoneHour,
    maxUses, inv.id, used, maxUses).run();
  if (!ins.meta.changes && maxUses && (await usesLeft(env, inv, details.promoCode)) <= 0) return bad(USED_UP_ERROR);
  if (!ins.meta.changes) return bad('Too many orders from this number or for this page right now. Please try again later or contact the business.');
  waitUntil(notifyPromoOrder(env.DB, request, inv.id, { reference, name, phone, lines: priced.lines, total: priced.total, fulfilment, address: fulfilment === 'delivery' ? address : '', date, time, party }));
  return json({ reference, total: priced.total, pay: details.pay ?? [], payQr: inv.gift_qr ? `/photos/${inv.gift_qr}` : null });
}

const ordersOf = async (env: Env, inv: any) => ((await env.DB.prepare('SELECT * FROM campaign_orders WHERE invitation_id = ? ORDER BY id DESC').bind(inv.id).all<any>()).results || []);
const orderView = (r: any) => ({
  id: r.id, reference: r.reference, name: r.customer_name, phone: r.phone, items: parse(r.items, []), subtotal: r.subtotal_centavos, discount: r.discount_centavos, total: r.total_centavos,
  promoCode: r.promo_code, fulfilment: r.fulfilment, address: r.address, date: r.preferred_date, time: r.preferred_time, party: r.party_size, notes: r.notes, status: r.status, created: r.created_at,
});

async function setStatus(env: Env, inv: any, id: number, body: any): Promise<Response> {
  if (!(ORDER_STATUSES as readonly unknown[]).includes(body.status)) return json({ error: 'That status is not valid.' }, 400);
  const r = await env.DB.prepare("UPDATE campaign_orders SET status = ?, updated_at = datetime('now') WHERE id = ? AND invitation_id = ?").bind(body.status, id, inv.id).run();
  return r.meta.changes ? json({ ok: true }) : json({ error: 'Order not found.' }, 404);
}

// Quotes every cell; a leading = + - @ gets a ' so spreadsheets do not run it as a formula.
function ordersCsv(rows: any[], slug: string): Response {
  const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const pesos = (c: number) => (c / 100).toFixed(2);
  const lines = ['Reference,Date,Name,Phone,Items,Fulfilment,Address,Preferred date,Preferred time,Party size,Notes,Subtotal,Discount,Total,Status',
    ...rows.map((r) => [r.reference, r.created_at, r.customer_name, r.phone, parse(r.items, []).map((l: any) => `${l.qty} x ${l.name}`).join('; '), r.fulfilment, r.address,
      r.preferred_date, r.preferred_time, r.party_size, r.notes, pesos(r.subtotal_centavos), pesos(r.discount_centavos), pesos(r.total_centavos), r.status].map(cell).join(','))];
  return new Response(lines.join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="orders-${slug}.csv"` } });
}

async function insights(env: Env, inv: any): Promise<Response> {
  const [stats, orders, items] = await Promise.all([
    env.DB.prepare('SELECT day, item_id, views, taps FROM campaign_stats WHERE invitation_id = ?').bind(inv.id).all<any>(),
    ordersOf(env, inv),
    env.DB.prepare('SELECT id, name FROM campaign_items WHERE invitation_id = ?').bind(inv.id).all<any>(),
  ]);
  const names: Record<number, string> = {};
  for (const i of items.results || []) names[i.id] = i.name;
  return json(insightsOf((stats.results || []).map((s) => ({ day: s.day, itemId: s.item_id, views: s.views, taps: s.taps })),
    orders.map((o) => ({ day: String(o.created_at).slice(0, 10), status: o.status, lines: parse(o.items, []) })), names, tierOf(inv) === 'premium', todayUtc()));
}
