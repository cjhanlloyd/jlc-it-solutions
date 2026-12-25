// Checkout from a saved draft: POST /api/invitations/checkout { draftToken, ... }. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequest } = await bundle('functions/api/invitations/[[path]].ts');

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) return Response.json({ success: new URLSearchParams(init.body).get('response') === 'good-token' });
  throw new Error('Unexpected fetch ' + url);
};

const hash = (s) => createHash('sha256').update(s).digest('hex');
const SCHEMES = JSON.stringify([{ name: 'Blush', primary: '#b76e79', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' }]);
const PACKAGES = JSON.stringify([
  { key: 'standard', name: 'Standard', priceCentavos: 99900, inclusions: [], kind: 'template' },
  { key: 'premium', name: 'Premium', priceCentavos: 199900, inclusions: [], kind: 'template', tier: 'premium' },
  { key: 'custom', name: 'Custom', priceCentavos: 499900, inclusions: [], kind: 'custom' },
]);
const PNG = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
const details = { partner1: 'Maria', partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } };

let db, r2;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  globalThis.SMTP_SENT = [];
  const add = db.exec.prepare(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, packages, color_schemes, active, sort_order, product_type)
    VALUES (?, ?, 'X', 'classic', 99900, ?, ?, 1, 0, ?)`);
  add.run(1, 'classic', PACKAGES, SCHEMES, 'wedding_invitation');
  add.run(2, 'noel', PACKAGES, SCHEMES, 'promo_page');
  db.exec.exec("UPDATE payment_settings SET gcash_account_name = 'JLC', gcash_number = '0917', qr_key = 'settings/qr.png'");
});

const env = () => ({ DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 's', PAYMONGO_SECRET_KEY: 'sk_test_x' });
const post = (path, body, headers) => onRequest({ request: new Request('https://shop.test' + path, { method: 'POST', body: JSON.stringify(body), headers }), env: env(), waitUntil() {} });
const q = (s, ...a) => db.exec.prepare(s).all(...a);
const sql = (s, ...a) => db.exec.prepare(s).run(...a);
const row = (id = 1) => q('SELECT * FROM invitations WHERE id = ?', id)[0];
const count = (t) => q(`SELECT COUNT(*) AS n FROM ${t}`)[0].n;
const draft = async (seed = {}, extra = {}) => {
  const res = await post('/api/invitations/draft', { designSlug: 'classic', turnstileToken: 'good-token', seed: { details, ...seed }, ...extra });
  assert.equal(res.status, 201, await res.clone().text());
  return (await res.json()).token;
};
const checkout = (draftToken, extra = {}) => post('/api/invitations/checkout', { draftToken, email: 'Bride@Example.com', name: 'Maria', termsAccepted: true, turnstileToken: 'good-token', ...extra });
const stillDraft = (id = 1) => { assert.equal(row(id).status, 'draft'); assert.equal(count('orders'), 0); };

test('the order comes from the stored draft: its price, a fresh slug, the purchase day; body fields are ignored', async () => {
  const token = await draft({ photos: [PNG] });
  sql("UPDATE invitations SET created_at = '2020-01-01 00:00:00', slug = 'draft-abc123', designer_notes = 'left over' WHERE id = 1");
  const res = await checkout(token, { amountCentavos: 1, packageKey: 'custom', designSlug: 'noel', details: { partner1: 'Eve' }, photos: [] });
  assert.equal(res.status, 200, await res.clone().text());
  const { reference, trackingToken } = await res.json();
  const [o] = q('SELECT * FROM orders');
  assert.deepEqual([o.reference, o.product_id, o.amount_centavos, o.package_key, o.package_kind, o.designer_notes, o.tracking_token_hash],
    [reference, 1, 99900, 'standard', 'template', null, hash(trackingToken)]);
  assert.equal(count('order_events'), 1);
  const i = row();
  assert.deepEqual([i.status, i.tier, i.event_date, i.manage_token_hash], ['pending', 'standard', '2027-06-12', hash(token)]);
  assert.equal(JSON.parse(i.details).partner1, 'Maria');
  assert.equal(JSON.parse(i.photos).length, 1);
  assert.match(i.slug, /^maria-and-juan-[a-z0-9]{6}$/);
  assert.equal(i.created_at.slice(0, 10), new Date().toISOString().slice(0, 10));
});

test('custom package: notes are required, then stored on the order', async () => {
  const token = await draft({}, { packageKey: 'custom' });
  const res = await checkout(token);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).tab, 'details');
  stillDraft();
  sql("UPDATE invitations SET designer_notes = 'Gold foil' WHERE id = 1");
  assert.equal((await checkout(token)).status, 200);
  const [o] = q('SELECT * FROM orders');
  assert.deepEqual([o.package_kind, o.designer_notes, o.amount_centavos], ['custom', 'Gold foil', 499900]);
});

test('a downgrade to Standard with Premium content is refused with the tab to fix', async () => {
  const token = await draft({ photos: Array(12).fill(PNG), style: { intro: true }, extras: { booth: { enabled: true } } }, { packageKey: 'premium' });
  const res = await post('/api/invitations/manage', { packageKey: 'standard' }, { 'X-Manage-Token': token });
  assert.equal(res.status, 200, await res.clone().text());
  const refusal = async () => { const r = await checkout(token); assert.equal(r.status, 400); stillDraft(); return r.json(); };
  assert.deepEqual(await refusal(), { error: 'Too many photos (max 6).', tab: 'photos' });
  sql("UPDATE invitations SET photos = '[]' WHERE id = 1");
  assert.deepEqual(await refusal(), { error: 'Photo booth is a Premium feature.', tab: 'booth' });
  sql("UPDATE invitations SET extras = '{}' WHERE id = 1");
  assert.deepEqual(await refusal(), { error: 'Opening animation and music are Premium features.', tab: 'design' });
  sql("UPDATE invitations SET style = '{\"music\":\"custom\"}', music_key = 'inv/1/music.mp3' WHERE id = 1");
  assert.equal((await refusal()).tab, 'design');
});

test('a refused extra names its own editor tab', async () => {
  const token = await draft();
  for (const [extras, tab] of [
    [{ booth: { enabled: true } }, 'booth'],
    [{ checkin: { enabled: true } }, 'checkin'],
    [{ guestPhotos: { enabled: true } }, 'photos'],
    [{ attire: { palette: ['nope'] } }, 'attire'],
    [{ gifts: { methods: 'nope' } }, 'gifts'],
    [{ events: 'nope' }, 'events'],
    [{ livestream: { url: 'nope' } }, 'events'],
    [{ gallery: { layout: 'nope' } }, 'photos'],
  ]) {
    sql('UPDATE invitations SET extras = ?', JSON.stringify(extras));
    const res = await checkout(token);
    assert.equal(res.status, 400, tab);
    assert.equal((await res.json()).tab, tab, JSON.stringify(extras));
    stillDraft();
  }
});

test('a Premium toggle that is switched off is not Premium content: dropped, not refused', async () => {
  const token = await draft();
  sql(`UPDATE invitations SET extras = '{"booth":{"enabled":false},"attire":{"motif":"Garden"}}' WHERE id = 1`);
  assert.equal((await checkout(token)).status, 200);
  assert.deepEqual(JSON.parse(row().extras), { attire: { motif: 'Garden' } });
});

test('every other problem names its tab and leaves the draft alone', async () => {
  const token = await draft();
  const cases = [
    ["UPDATE invitations SET details = '{}'", 'details'],
    [`UPDATE invitations SET details = '${JSON.stringify({ ...details, eventDate: '2020-01-01' })}'`, 'details'],
    ["UPDATE invitations SET color_scheme = '{\"name\":\"Neon\"}'", 'design'],
    ["UPDATE invitations SET package_key = 'gone'", 'design'],
    ['UPDATE products_designs SET active = 0', 'design'],
  ];
  const good = row();
  for (const [change, tab] of cases) {
    sql(change);
    const res = await checkout(token);
    assert.equal(res.status, 400, change);
    assert.equal((await res.json()).tab, tab, change);
    stillDraft();
    sql('UPDATE invitations SET details = ?, color_scheme = ?, package_key = ?', good.details, good.color_scheme, good.package_key);
    sql('UPDATE products_designs SET active = 1');
  }
});

test('a promo end date past the window is refused on the details tab', async () => {
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const token = await draft({ details: { businessName: 'Kape', headline: 'Sale', eventDate: day(46), cta: 'inquire', fulfilment: ['pickup'] } }, { designSlug: 'noel' });
  const res = await checkout(token);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.tab, 'details');
  assert.match(body.error, /at most 45 days/);
});

test('unknown token → 404; a second checkout → 409; after a cancelled order it can be ordered again', async () => {
  const token = await draft();
  assert.equal((await checkout('nope')).status, 404);
  assert.equal((await checkout(undefined)).status, 404);
  assert.equal((await checkout(token)).status, 200);
  assert.equal((await checkout(token)).status, 409);
  assert.equal(count('orders'), 1);
  sql("UPDATE orders SET status = 'cancelled'");
  sql("UPDATE invitations SET status = 'draft'");
  assert.equal((await checkout(token)).status, 200);
  assert.equal(count('orders'), 2);
});

test('the same draft checked out twice at once makes one order', async () => {
  const token = await draft();
  const results = await Promise.all([checkout(token), checkout(token)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual([count('orders'), count('order_events')], [1, 1]);
});

test('a used-up promo code leaves the draft, both at the check and at the insert', async () => {
  sql("INSERT INTO promo_codes (code, discount_type, discount_value, max_uses, active) VALUES ('ONE', 'percent', 10, 1, 1)");
  const [a, b] = [await draft(), await draft()];
  const results = await Promise.all([checkout(a, { promoCode: 'ONE' }), checkout(b, { promoCode: 'ONE' })]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const loser = results[0].status === 409 ? 1 : 2;
  assert.equal(row(loser).status, 'draft');
  const res = await checkout(loser === 1 ? a : b, { promoCode: 'ONE' });
  assert.equal(res.status, 400);
  assert.equal(row(loser).status, 'draft');
  assert.equal(count('orders'), 1);
});

test('a once-per-customer code is refused on the same email (any case), at the check and at checkout', async () => {
  sql("INSERT INTO promo_codes (code, discount_type, discount_value, max_uses, max_uses_per_customer, active) VALUES ('ONCE', 'percent', 10, 5, 1, 1)");
  assert.equal((await checkout(await draft(), { promoCode: 'ONCE' })).status, 200);
  const res = await checkout(await draft(), { promoCode: 'ONCE', email: 'bride@example.COM' });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /already used this promo code/);
  const check = await post('/api/invitations/promo', { code: 'ONCE', designSlug: 'classic', email: 'BRIDE@example.com' });
  assert.equal(check.status, 400);
  assert.equal((await checkout(await draft(), { promoCode: 'ONCE', email: 'other@example.com' })).status, 200);
  assert.equal(count('orders'), 2);
});

test('two checkouts at once by one customer on a once-per-customer code make one order', async () => {
  sql("INSERT INTO promo_codes (code, discount_type, discount_value, max_uses_per_customer, active) VALUES ('ONCE', 'percent', 10, 1, 1)");
  const [a, b] = [await draft(), await draft()];
  const results = await Promise.all([checkout(a, { promoCode: 'ONCE' }), checkout(b, { promoCode: 'ONCE' })]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.match((await results.find((r) => r.status === 409).json()).error, /already used this promo code/);
  assert.equal(count('orders'), 1);
});

test('a save landing between validation and the order → 409, nothing ordered', async () => {
  const token = await draft();
  const batch = db.batch;
  db.batch = (stmts) => { sql("UPDATE invitations SET updated_at = 'later'"); return batch(stmts); };
  assert.equal((await checkout(token)).status, 409);
  stillDraft();
});

test('if the payment provider fails, the draft is restored', async () => {
  const token = await draft({ photos: [PNG] });
  sql("UPDATE payment_settings SET provider = 'paymongo'");
  const before = row();
  const orig = console.error; console.error = () => {};
  let res;
  try { res = await checkout(token); } finally { console.error = orig; }
  assert.equal(res.status, 502);
  stillDraft();
  assert.equal(count('order_events'), 0);
  assert.deepEqual([row().slug, row().created_at], [before.slug, before.created_at]);
  assert.equal(r2.map.size, 1, 'the draft keeps its photos');
});

test('a promo page downgraded to Standard with Premium products is refused on the products tab', async () => {
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const token = await draft({ details: { businessName: 'Kape', headline: 'Sale', eventDate: day(10), cta: 'inquire', fulfilment: ['pickup'] } }, { designSlug: 'noel', packageKey: 'premium' });
  const add = db.exec.prepare("INSERT INTO campaign_items (invitation_id, name, price_centavos) VALUES (1, 'Latte', 100)");
  for (let n = 0; n < 13; n++) add.run();
  sql("UPDATE invitations SET package_key = 'standard', tier = 'standard' WHERE id = 1");
  const refusal = async () => { const r = await checkout(token); assert.equal(r.status, 400); stillDraft(); return r.json(); };
  assert.deepEqual(await refusal(), { error: 'Too many products (max 12).', tab: 'products' });
  sql('DELETE FROM campaign_items WHERE id = 13');
  sql("INSERT INTO campaign_item_photos (item_id, sort, key) VALUES (1, 1, 'inv/1/item-x.jpg')");
  assert.deepEqual(await refusal(), { error: 'Extra product photos are a Premium feature.', tab: 'products' });
  sql('DELETE FROM campaign_item_photos');
  assert.equal((await checkout(token)).status, 200);
});
