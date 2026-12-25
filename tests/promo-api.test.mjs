// Promo Page storefront API: products, guest data, orders, codes, taps. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';
import { dialOf, priceOrder } from '../shared/promo-pages.ts';

const { onRequest: promo } = await bundle('functions/api/promo/[[path]].ts');
const { onRequest: invitations } = await bundle('functions/api/invitations/[[path]].ts');
const { runCleanup } = await bundle('server/cleanup.ts');
const { onRequestGet: photoRoute } = await bundle('functions/photos/[[key]].ts');

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) {
    const form = new URLSearchParams(init.body);
    return Response.json({ success: form.get('secret') === 'turnstile-secret' && form.get('response') === 'good-token' });
  }
  throw new Error('Unexpected fetch ' + url);
};

const DAY = 86_400_000;
const inDays = (n) => new Date(Date.now() + 8 * 3600_000 + n * DAY).toISOString().slice(0, 10); // Manila date, like the server
const hash = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'manage-token-1';
const PNG = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
const PNG2 = 'data:image/png;base64,' + Buffer.from('other-png').toString('base64');
const details = (extra = {}) => ({
  businessName: 'Kape', headline: 'Merry Christmas', eventDate: inDays(10), cta: 'order', fulfilment: ['delivery', 'pickup'], askDate: false,
  promoCode: { code: 'XMAS10', percentOff: 10 }, pay: [{ label: 'GCash', accountName: 'Juan', accountNumber: '0917' }], ...extra,
});

let db, r2;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  db.exec.exec(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type) VALUES
    (1, 'noel', 'Noel', 'noel', 49900, '[]', 1, 0, 'promo_page'), (2, 'wed', 'Wed', 'classic', 49900, '[]', 1, 0, 'wedding_invitation')`);
  page(1, 'kape', details(), 'standard', TOKEN);
});
const page = (id, slug, d, tier, token, design = 1, qr = null) => db.exec.prepare(
  `INSERT INTO invitations (id, design_id, slug, color_scheme, details, status, event_date, manage_token_hash, tier, gift_qr) VALUES (?, ?, ?, '{}', ?, 'live', ?, ?, ?, ?)`,
).run(id, design, slug, JSON.stringify(d), d.eventDate ?? inDays(10), hash(token), tier, qr);
const env = () => ({ DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 'turnstile-secret' });
const call = (fn, method, path, body, token) => fn({ request: new Request('https://shop.test' + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: token ? { 'X-Manage-Token': token } : {} }), env: env(), waitUntil() {} });
const manage = (method, path, body, token = TOKEN) => call(promo, method, '/api/promo/manage/items' + path, body, token);
const guest = (path, body) => call(promo, 'POST', '/api/promo/i/kape' + path, body);
const q = (s, ...a) => db.exec.prepare(s).all(...a);
const add = async (extra = {}) => (await (await manage('POST', '', { name: 'Latte', priceCentavos: 10000, ...extra })).json()).item;
const orderBody = (lines, extra = {}) => ({ turnstileToken: 'good-token', name: 'Ana', phone: '0917 123 4567', fulfilment: 'pickup', lines, ...extra });

test('priceOrder: sale price wins, discount rounds down, code is trimmed and case-insensitive', () => {
  const items = [{ id: 1, name: 'A', priceCentavos: 333, salePriceCentavos: null, availability: 'available', mode: 'order' }, { id: 2, name: 'B', priceCentavos: 1000, salePriceCentavos: 500, availability: 'available', mode: 'order' }];
  const r = priceOrder(items, [{ itemId: 1, qty: 1 }, { itemId: 2, qty: 2 }], { code: 'XMAS10', percentOff: 90 }, ' xmas10 ');
  assert.deepEqual([r.subtotal, r.discount, r.total], [1333, 1199, 134]);
  assert.equal(priceOrder(items, [{ itemId: 1, qty: 1 }], { code: 'XMAS10', percentOff: 10 }, 'nope').ok, false);
  assert.equal(priceOrder(items, [{ itemId: 1, qty: 1 }], undefined, 'x').ok, false);
});

test('manage items: only the owner of a promo page; others get 404', async () => {
  assert.equal((await manage('GET', '', undefined, 'wrong')).status, 404);
  assert.equal((await manage('GET', '', undefined, '')).status, 404);
  page(2, 'wed', { eventDate: inDays(5) }, 'standard', 'wed-token', 2);
  assert.equal((await manage('GET', '', undefined, 'wed-token')).status, 404);
  assert.equal((await manage('POST', '', { name: 'x', priceCentavos: 1 }, 'wed-token')).status, 404);
});

test('create, list, update, delete and reorder products', async () => {
  const a = await add({ photo: PNG }); const b = await add({ name: 'Mocha' });
  assert.equal(a.photo.startsWith('/photos/inv/1/item-'), true);
  assert.equal(r2.map.size, 1);
  assert.equal((await manage('POST', '', { name: '', priceCentavos: 1 })).status, 400);
  assert.deepEqual((await (await manage('GET', '')).json()).items.map((i) => i.name), ['Latte', 'Mocha']);
  await manage('POST', '/order', { ids: [b.id, a.id] });
  assert.deepEqual((await (await manage('GET', '')).json()).items.map((i) => i.name), ['Mocha', 'Latte']);
  assert.equal((await manage('POST', `/${a.id}`, { name: 'Flat white' })).status, 200);
  assert.equal(q('SELECT name, price_centavos FROM campaign_items WHERE id = ?', a.id)[0].name, 'Flat white');
  assert.equal((await manage('POST', `/${a.id}/delete`, {})).status, 200);
  assert.equal(r2.map.size, 0);
  assert.equal(q('SELECT * FROM campaign_items').length, 1);
});

test('update enforces the sale price against the stored price', async () => {
  const a = await add();
  assert.equal((await manage('POST', `/${a.id}`, { salePriceCentavos: 10000 })).status, 400);
  assert.equal((await manage('POST', `/${a.id}`, { salePriceCentavos: 9000 })).status, 200);
  assert.equal((await manage('POST', `/${a.id}`, { priceCentavos: 8000 })).status, 400);
});

test('photo: absent keeps, replace deletes the old key, null removes', async () => {
  const a = await add({ photo: PNG });
  const old = q('SELECT photo_key FROM campaign_items')[0].photo_key;
  await manage('POST', `/${a.id}`, { name: 'Same' });
  assert.equal(q('SELECT photo_key FROM campaign_items')[0].photo_key, old);
  await manage('POST', `/${a.id}`, { photo: PNG2 });
  const next = q('SELECT photo_key FROM campaign_items')[0].photo_key;
  assert.notEqual(next, old);
  assert.deepEqual([...r2.map.keys()], [next]);
  await manage('POST', `/${a.id}`, { photo: null });
  assert.equal(r2.map.size, 0);
  assert.equal(q('SELECT photo_key FROM campaign_items')[0].photo_key, null);
});

test('item cap: 12 on Standard, 40 on Premium', async () => {
  for (let i = 0; i < 12; i++) await add();
  const r = await manage('POST', '', { name: 'No', priceCentavos: 1, photo: PNG });
  assert.equal(r.status, 400);
  assert.equal(r2.map.size, 0);
  page(3, 'big', details(), 'premium', 'big-token');
  for (let i = 0; i < 40; i++) assert.equal((await manage('POST', '', { name: 'p', priceCentavos: 1 }, 'big-token')).status, 200);
  assert.equal((await manage('POST', '', { name: 'p', priceCentavos: 1 }, 'big-token')).status, 400);
});

test('guest API: visible items, orderingOpen, hasPromoCode, never the code, counts a view', async () => {
  const a = await add({ tag: 'new' }); await add({ name: 'Secret', availability: 'hidden' }); await add({ name: 'Gone', availability: 'soldout' });
  const g = await (await call(invitations, 'GET', '/api/invitations/i/kape')).json();
  assert.deepEqual(g.items.map((i) => i.name), ['Latte', 'Gone']);
  assert.equal(g.items[0].tag, 'new'); assert.equal(g.orderingOpen, true); assert.equal(g.hasPromoCode, true);
  assert.equal(JSON.stringify(g).includes('XMAS10'), false);
  assert.equal(g.promoPercent, 10); assert.equal('promoCode' in g.details, false);
  await call(invitations, 'GET', '/api/invitations/i/kape');
  assert.equal(q('SELECT views FROM campaign_stats WHERE item_id = 0')[0].views, 2);
  assert.equal(a.id, g.items[0].id);
});

test('guest API leaves invitations without promo fields or stats', async () => {
  page(2, 'wed', { partner1: 'A', partner2: 'B', eventDate: inDays(5), ceremony: { name: 'X' } }, 'standard', 'wed-token', 2);
  const g = await (await call(invitations, 'GET', '/api/invitations/i/wed')).json();
  assert.equal('items' in g, false); assert.equal('hasPromoCode' in g, false);
  assert.equal(q('SELECT * FROM campaign_stats').length, 0);
});

test('promo code endpoint: lowercase and spaces match, wrong code is a clear 400', async () => {
  assert.deepEqual(await (await guest('/code', { code: ' xmas10 ' })).json(), { percentOff: 10 });
  const bad = await guest('/code', { code: 'nope' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, "That promo code isn't valid.");
  assert.equal((await guest('/code', {})).status, 400);
});

test('tap counts per item per day; unknown or foreign items write nothing', async () => {
  const a = await add();
  assert.equal((await guest('/tap', { itemId: a.id })).status, 204);
  await guest('/tap', { itemId: a.id });
  assert.equal(q('SELECT taps FROM campaign_stats WHERE item_id = ?', a.id)[0].taps, 2);
  page(3, 'other', details(), 'standard', 'o-token');
  const foreign = (await (await manage('POST', '', { name: 'F', priceCentavos: 1 }, 'o-token')).json()).item;
  assert.equal((await guest('/tap', { itemId: foreign.id })).status, 204);
  assert.equal((await guest('/tap', { itemId: 9999 })).status, 204);
  assert.equal(q('SELECT * FROM campaign_stats').length, 1);
});

test('order: the server prices it, ignoring anything the client sends', async () => {
  const a = await add({ priceCentavos: 10000, salePriceCentavos: 8000 });
  const r = await guest('/order', orderBody([{ itemId: a.id, qty: 3, unitCentavos: 1, priceCentavos: 1 }], { total: 1, code: ' xmas10' }));
  assert.equal(r.status, 200);
  const o = await r.json();
  assert.match(o.reference, /^P-[a-z0-9]{6}$/);
  assert.equal(o.total, 21600); assert.deepEqual(o.pay, details().pay); assert.equal(o.payQr, null);
  const row = q('SELECT * FROM campaign_orders')[0];
  assert.deepEqual([row.subtotal_centavos, row.discount_centavos, row.total_centavos, row.promo_code, row.phone], [24000, 2400, 21600, 'XMAS10', '639171234567']);
  assert.equal(JSON.parse(row.items)[0].unitCentavos, 8000);
});

test('order refuses bad products, quantities, line counts, codes and spam', async () => {
  const a = await add(); const hidden = await add({ availability: 'hidden' }); const sold = await add({ availability: 'soldout' });
  page(3, 'other', details(), 'standard', 'o-token');
  const foreign = (await (await manage('POST', '', { name: 'F', priceCentavos: 1 }, 'o-token')).json()).item;
  const refused = async (body) => assert.equal((await guest('/order', body)).status, 400, JSON.stringify(body));
  for (const id of [hidden.id, sold.id, foreign.id, 9999]) await refused(orderBody([{ itemId: id, qty: 1 }]));
  for (const qty of [0, 100, 1.5, '2']) await refused(orderBody([{ itemId: a.id, qty }]));
  await refused(orderBody(Array.from({ length: 21 }, () => ({ itemId: a.id, qty: 1 }))));
  await refused(orderBody([]));
  await refused(orderBody([{ itemId: a.id, qty: 1 }], { code: 'wrong' }));
  await refused(orderBody([{ itemId: a.id, qty: 1 }], { turnstileToken: 'bad' }));
  await refused(orderBody([{ itemId: a.id, qty: 1 }], { name: '' }));
  await refused(orderBody([{ itemId: a.id, qty: 1 }], { phone: '12' }));
  await refused(orderBody([{ itemId: a.id, qty: 1 }], { fulfilment: 'delivery' }));
  await refused(orderBody([{ itemId: a.id, qty: 1 }], { fulfilment: 'reserve' }));
  assert.equal(q('SELECT * FROM campaign_orders').length, 0);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { fulfilment: 'delivery', address: 'Rizal St' }))).status, 200);
});

test('reserve items need a date and party size and force a reservation', async () => {
  const t = await add({ name: 'Table', mode: 'reserve' });
  assert.equal((await guest('/order', orderBody([{ itemId: t.id, qty: 1 }]))).status, 400);
  assert.equal((await guest('/order', orderBody([{ itemId: t.id, qty: 1 }], { date: inDays(3), partySize: 51 }))).status, 400);
  assert.equal((await guest('/order', orderBody([{ itemId: t.id, qty: 1 }], { date: inDays(3), partySize: 4, fulfilment: 'delivery' }))).status, 200);
  const row = q('SELECT * FROM campaign_orders')[0];
  assert.deepEqual([row.fulfilment, row.party_size, row.preferred_date], ['reserve', 4, inDays(3)]);
});

test('after the end date the order is refused, and the owner can still manage', async () => {
  const a = await add();
  db.exec.prepare('UPDATE invitations SET details = ? WHERE id = 1').run(JSON.stringify(details({ eventDate: inDays(-1) })));
  const r = await guest('/order', orderBody([{ itemId: a.id, qty: 1 }]));
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /ended/);
  assert.equal((await manage('GET', '')).status, 200);
  const g = await (await call(invitations, 'GET', '/api/invitations/i/kape')).json();
  assert.equal(g.orderingOpen, false);
});

test('the 6th order from one phone within an hour is refused; another phone is fine', async () => {
  const a = await add();
  for (let i = 0; i < 5; i++) assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: '0917-123-4567' }))).status, 200);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: '09171234567' }))).status, 400);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: '09999999999' }))).status, 200);
  db.exec.exec("UPDATE campaign_orders SET created_at = datetime('now', '-2 hours')");
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }]))).status, 200);
});

test('the per-page order cap is enforced in the insert', async () => {
  const a = await add();
  db.exec.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
    INSERT INTO campaign_orders (invitation_id, reference, customer_name, phone, fulfilment) SELECT 1, 'P-' || i, 'x', '0' || i, 'pickup' FROM n`);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }]))).status, 400);
});

test('guest endpoints 404 for unknown and non-promo pages', async () => {
  page(2, 'wed', { eventDate: inDays(5) }, 'standard', 'wed-token', 2);
  assert.equal((await call(promo, 'POST', '/api/promo/i/wed/code', { code: 'x' })).status, 404);
  assert.equal((await call(promo, 'POST', '/api/promo/i/none/tap', { itemId: 1 })).status, 404);
});

test('reformatted phone numbers count as one number for the hourly limit', async () => {
  const a = await add();
  for (const p of ['0917 123 4567', '9171234567', '639171234567', '+63 917-123-4567', '+639171234567']) assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: p }))).status, 200, p);
  assert.deepEqual([...new Set(q('SELECT phone FROM campaign_orders').map((r) => r.phone))], ['639171234567']);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: '09171234567' }))).status, 400);
});

test('phones: junk, a plus in the middle and bad lengths are refused; other countries keep their digits', async () => {
  const a = await add();
  for (const p of ['-------', '0917123456+7', '+', '123456', '1234567890123456']) assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: p }))).status, 400, p);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: '+1 (415) 555-0100' }))).status, 400);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: '+1 415 555 0100' }))).status, 200);
  assert.equal(q('SELECT phone FROM campaign_orders')[0].phone, '14155550100');
});

test('the 21st wrong code within an hour is throttled, the right code still orders', async () => {
  const a = await add();
  for (let i = 0; i < 20; i++) assert.equal((await guest('/code', { code: 'bad' + i })).status, 400);
  const r = await guest('/code', { code: 'bad21' });
  assert.equal(r.status, 429);
  assert.equal((await r.json()).error, 'Too many tries. Please wait a few minutes.');
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { code: 'xmas10' }))).status, 200);
  db.exec.exec("UPDATE campaign_code_fails SET created_at = datetime('now', '-2 hours')");
  assert.equal((await guest('/code', { code: 'bad' })).status, 400);
});

test('the photo route serves a product photo, but not a hidden product, a removed photo or another page\'s key', async () => {
  const a = await add({ photo: PNG }); const h = await add({ photo: PNG2, availability: 'hidden' });
  const get = (url) => photoRoute({ request: new Request('https://shop.test' + url), env: env() });
  assert.equal((await get(a.photo)).status, 200);
  assert.equal((await get(h.photo)).status, 404);
  assert.equal((await get('/photos/inv/1/item-1-zzzzzz')).status, 404);
  await manage('POST', `/${a.id}`, { photo: null });
  assert.equal((await get(a.photo)).status, 404);
});

test('wrong codes are counted per visitor, so one visitor cannot lock the page for others', async () => {
  const from = (ip, code) => promo({ request: new Request('https://shop.test/api/promo/i/kape/code', { method: 'POST', body: JSON.stringify({ code }), headers: { 'CF-Connecting-IP': ip } }), env: env(), waitUntil() {} });
  for (let i = 0; i < 20; i++) assert.equal((await from('1.1.1.1', 'bad' + i)).status, 400);
  assert.equal((await from('1.1.1.1', 'bad')).status, 429);
  assert.equal((await from('2.2.2.2', 'bad')).status, 400);
  assert.equal((await from('2.2.2.2', 'xmas10')).status, 200);
});

test('a reservation or preferred date in the past or after the promo ends is refused', async () => {
  const t = await add({ name: 'Table', mode: 'reserve' });
  const lines = [{ itemId: t.id, qty: 1 }];
  for (const date of [inDays(-1), inDays(11)]) {
    const r = await guest('/order', orderBody(lines, { date, partySize: 2 }));
    assert.equal(r.status, 400, date);
    assert.match((await r.json()).error, /date/i);
  }
  assert.equal((await guest('/order', orderBody(lines, { date: inDays(0), partySize: 2 }))).status, 200);
  assert.equal((await guest('/order', orderBody(lines, { date: inDays(10), partySize: 2 }))).status, 200);
});

test('dialOf: Philippine mobiles and other country codes get a plus, local numbers stay as stored', () => {
  assert.equal(dialOf('639171234567'), '+639171234567');
  assert.equal(dialOf('14155550100'), '+14155550100');
  assert.equal(dialOf('0281234567'), '0281234567');
});

// Product galleries: up to four photos, extras on Premium only (migration 0021)
const PNG3 = 'data:image/png;base64,' + Buffer.from('third-png').toString('base64');
const PNG4 = 'data:image/png;base64,' + Buffer.from('fourth-png').toString('base64');
const guestItems = async () => (await (await call(invitations, 'GET', '/api/invitations/i/kape')).json()).items;
const premium = () => db.exec.exec("UPDATE invitations SET tier = 'premium' WHERE id = 1");

test('gallery: Premium item with 3 extras shows 4 photos in order; slot 3 removed deletes its object', async () => {
  premium();
  const a = await add({ photo: PNG, photos: [PNG2, PNG3, PNG4] });
  const [it] = await guestItems();
  assert.equal(it.photos.length, 4);
  assert.equal(it.photos[0], it.photo);
  assert.equal(r2.map.size, 4);
  const extras = q('SELECT sort, key FROM campaign_item_photos ORDER BY sort');
  assert.deepEqual(extras.map((e) => e.sort), [1, 2, 3]);
  assert.deepEqual((await guestItems())[0].photos.slice(1), extras.map((e) => `/photos/${e.key}`));
  const list = async () => (await (await manage('GET', '')).json()).items[0].extraPhotos;
  const [e1, e2, e3] = await list();
  // clear the middle one by sending the list without it: the rest become slots 1-2
  assert.equal((await manage('POST', `/${a.id}`, { photos: [e1, e3] })).status, 200);
  assert.equal(r2.map.size, 3);
  assert.deepEqual(q('SELECT sort FROM campaign_item_photos ORDER BY sort').map((e) => e.sort), [1, 2]);
  assert.deepEqual(await list(), [e1, e3]);
  // sending the read list back changes nothing
  await manage('POST', `/${a.id}`, { photos: await list() });
  assert.deepEqual(await list(), [e1, e3]);
  assert.equal(r2.map.size, 3);
  // a URL that is not an extra of this item is refused, and nothing changes
  assert.equal((await manage('POST', `/${a.id}`, { photos: [e1, e2] })).status, 400);
  assert.equal((await manage('POST', `/${a.id}`, { photos: [e1, e1] })).status, 400);
  assert.equal((await manage('POST', `/${a.id}`, { photos: [e1, null] })).status, 400);
  assert.deepEqual(await list(), [e1, e3]);
  // keep one, add a new one
  await manage('POST', `/${a.id}`, { photos: [e3, PNG2] });
  assert.equal((await list()).length, 2);
  assert.equal((await list())[0], e3);
  assert.equal(r2.map.size, 3);
  const read = (await (await manage('GET', '')).json()).items[0];
  assert.equal(read.photos.length, 3);
  assert.equal(read.extraPhotos.length, 2);
  assert.equal((await manage('POST', `/${a.id}/delete`, {})).status, 200);
  assert.equal(r2.map.size, 0);
  assert.equal(q('SELECT COUNT(*) AS n FROM campaign_item_photos')[0].n, 0);
});

test('gallery: Standard is refused extras, a fifth photo is refused, a bad photo is refused', async () => {
  let r = await manage('POST', '', { name: 'Latte', priceCentavos: 1, photo: PNG, photos: [PNG2] });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'Extra product photos come with the Premium package.');
  assert.equal(r2.map.size, 0);
  premium();
  r = await manage('POST', '', { name: 'Latte', priceCentavos: 1, photos: [PNG, PNG2, PNG3, PNG4] });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'A product can have up to 4 photos.');
  r = await manage('POST', '', { name: 'Latte', priceCentavos: 1, photos: ['data:text/plain;base64,AAAA'] });
  assert.equal(r.status, 400);
  assert.equal(r2.map.size, 0);
  assert.equal(q('SELECT COUNT(*) AS n FROM campaign_items')[0].n, 0);
});

test('gallery: extra photos are served, but not for a hidden product or once removed', async () => {
  premium();
  const a = await add({ photos: [PNG, PNG2] });
  const get = (url) => photoRoute({ request: new Request('https://shop.test' + url), env: env() });
  const [, one] = (await guestItems())[0].photos;
  assert.equal((await get(one)).status, 200);
  await manage('POST', `/${a.id}`, { availability: 'hidden' });
  assert.equal((await get(one)).status, 404);
  await manage('POST', `/${a.id}`, { availability: 'available', photos: [] });
  assert.equal((await get(one)).status, 404);
});

test('gallery: before migration 0021 the guest and manage reads still work with photos: [photo1]', async () => {
  premium();
  await add({ photo: PNG, photos: [PNG2] });
  db.exec.exec('DROP TABLE campaign_item_photos');
  const [it] = await guestItems();
  assert.deepEqual(it.photos, [it.photo]);
  assert.equal((await (await manage('GET', '')).json()).items[0].photos.length, 1);
  assert.equal((await manage('POST', `/${it.id}`, { name: 'Renamed' })).status, 200);
  assert.equal((await manage('POST', `/${it.id}/delete`, {})).status, 200);
  assert.equal((await add({ photo: PNG2 })).photos.length, 1);
});

test('gallery: cleanup removes extra photo rows and objects with the page', async () => {
  premium();
  db.exec.exec(`UPDATE invitations SET event_date = '${inDays(-90)}', details = '${JSON.stringify(details({ eventDate: inDays(-90) }))}' WHERE id = 1`);
  await add({ photo: PNG, photos: [PNG2, PNG3] });
  assert.equal(r2.map.size, 3);
  await runCleanup(db, r2, new Date());
  assert.equal(r2.map.size, 0);
  assert.equal(q('SELECT COUNT(*) AS n FROM campaign_item_photos')[0].n, 0);
  assert.equal(q('SELECT COUNT(*) AS n FROM campaign_items')[0].n, 0);
});

test('gallery: a failed item update leaves the photo rows and objects as they were and removes this request\'s uploads', async () => {
  premium();
  const a = await add({ photo: PNG, photos: [PNG2, PNG3] });
  const before = q('SELECT sort, key FROM campaign_item_photos ORDER BY sort');
  const keys = [...r2.map.keys()].sort();
  db.exec.exec("CREATE TRIGGER boom BEFORE UPDATE ON campaign_items BEGIN SELECT RAISE(ABORT, 'boom'); END");
  const kept = `/photos/${before[1].key}`;
  assert.equal((await manage('POST', `/${a.id}`, { name: 'X', photo: PNG4, photos: [kept, PNG4] })).status, 500);
  assert.deepEqual(q('SELECT sort, key FROM campaign_item_photos ORDER BY sort'), before);
  assert.deepEqual([...r2.map.keys()].sort(), keys);
});

const limited = (maxUses, id = 1) => db.exec.prepare('UPDATE invitations SET details = ? WHERE id = ?').run(JSON.stringify(details({ promoCode: { code: 'XMAS10', percentOff: 10, maxUses } })), id);
const USED_UP = 'Sorry, this promo code has been fully redeemed and is no longer available.';
const withCode = (a, extra = {}) => orderBody([{ itemId: a.id, qty: 1 }], { code: 'xmas10', ...extra });

test('a limited code reports uses left, then refuses the check and the order; cancelling frees a use', async () => {
  const a = await add(); limited(2);
  assert.deepEqual(await (await guest('/code', { code: 'xmas10' })).json(), { percentOff: 10, usesLeft: 2 });
  assert.equal((await guest('/order', withCode(a, { phone: '09170000001' }))).status, 200);
  assert.equal((await (await guest('/code', { code: 'xmas10' })).json()).usesLeft, 1);
  assert.equal((await guest('/order', withCode(a, { phone: '09170000002' }))).status, 200);
  for (const r of [await guest('/code', { code: 'xmas10' }), await guest('/order', withCode(a, { phone: '09170000003' }))]) {
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error, USED_UP);
  }
  assert.equal(q('SELECT * FROM campaign_code_fails').length, 0);
  assert.equal(q('SELECT * FROM campaign_orders').length, 2);
  assert.equal((await guest('/order', orderBody([{ itemId: a.id, qty: 1 }], { phone: '09170000004' }))).status, 200); // without the code
  db.exec.exec("UPDATE campaign_orders SET status = 'cancelled' WHERE id = 1");
  assert.equal((await (await guest('/code', { code: 'xmas10' })).json()).usesLeft, 1);
  assert.equal((await guest('/order', withCode(a, { phone: '09170000003' }))).status, 200);
});

test('two orders at once for the last use: exactly one gets it', async () => {
  const a = await add(); limited(1);
  const rs = await Promise.all(['09170000001', '09170000002'].map((phone) => guest('/order', withCode(a, { phone }))));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await rs.find((r) => r.status === 400).json()).error, USED_UP);
  assert.equal(q('SELECT * FROM campaign_orders').length, 1);
});

test('uses are per page, and a page without maxUses is unlimited', async () => {
  const a = await add();
  page(3, 'other', details(), 'standard', 'o-token');
  db.exec.exec("INSERT INTO campaign_orders (invitation_id, reference, customer_name, phone, fulfilment, promo_code) VALUES (3, 'P-o', 'x', '1', 'pickup', 'XMAS10')");
  for (const phone of ['09170000001', '09170000002']) assert.equal((await guest('/order', withCode(a, { phone }))).status, 200);
  assert.deepEqual(await (await guest('/code', { code: 'xmas10' })).json(), { percentOff: 10 });
  limited(3);
  assert.equal((await (await guest('/code', { code: 'xmas10' })).json()).usesLeft, 1);
});

test('the owner gets the code and limit with the orders; the public page does not', async () => {
  limited(5);
  assert.deepEqual((await (await call(promo, 'GET', '/api/promo/manage/orders', undefined, TOKEN)).json()).promoCode, { code: 'XMAS10', percentOff: 10, maxUses: 5 });
  const g = await (await call(invitations, 'GET', '/api/invitations/i/kape')).text();
  assert.equal(g.includes('maxUses') || g.includes('usesLeft'), false);
});
