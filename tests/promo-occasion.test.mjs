// Promo Pages foundation: occasion rules, expiry, end-date window, logo in checkout/manage, clean-up. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';
import { draftCheckout } from './helpers/checkout.mjs';
import { promo } from '../shared/occasions/promo.ts';
import { occasionForDetails } from '../shared/occasions/index.ts';
import { endDateError, validateItem } from '../shared/promo-pages.ts';

const { onRequest: invitations } = await bundle('functions/api/invitations/[[path]].ts');
const { isPastExpiry } = await bundle('server/guest-invitation.ts');
const { runCleanup } = await bundle('server/cleanup.ts');

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) {
    const form = new URLSearchParams(init.body);
    return Response.json({ success: form.get('secret') === 'turnstile-secret' && form.get('response') === 'good-token' });
  }
  throw new Error('Unexpected fetch ' + url);
};

const DAY = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const hash = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'manage-token-1';
const SCHEMES = JSON.stringify([{ name: 'Red', primary: '#b91c1c', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' }]);
const PNG = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
const PACKAGES = JSON.stringify([
  { key: 'standard', name: 'Standard', priceCentavos: 49900, kind: 'template', tier: 'standard' },
  { key: 'premium', name: 'Premium', priceCentavos: 99900, kind: 'template', tier: 'premium' },
]);
const full = (extra = {}) => ({
  businessName: 'Kape Ni Juan', headline: 'Merry Christmas!', message: 'Order now.\nFree delivery.', eventDate: inDays(10), eventTime: '17:00',
  phone: '09171234567', messengerUrl: 'https://m.me/kapenijuan', address: 'Rizal St', mapUrl: 'https://maps.example.com/x',
  socials: { facebook: 'https://facebook.com/kape', website: 'https://kape.example.com' }, cta: 'order', fulfilment: ['delivery', 'pickup'], askDate: true,
  promoCode: { code: 'xmas10', percentOff: 10 }, pay: [{ label: 'GCash', accountName: 'Juan', accountNumber: '0917' }], ...extra,
});

test('promo validateDetails accepts a full promo and upper-cases the code', () => {
  const r = promo.validateDetails(full());
  assert.equal(r.ok, true, r.error);
  assert.equal(r.details.promoCode.code, 'XMAS10');
  assert.deepEqual(r.details.fulfilment, ['delivery', 'pickup']);
  assert.equal(promo.title(r.details), 'Kape Ni Juan – Merry Christmas!');
  assert.equal(promo.card(r.details).subline, 'Order now.');
});

test('promo validateDetails rejects bad discounts, empty fulfilment and foreign messenger hosts', () => {
  for (const p of [0, 91, 1.5]) assert.equal(promo.validateDetails(full({ promoCode: { code: 'ABC', percentOff: p } })).ok, false);
  assert.equal(promo.validateDetails(full({ promoCode: { code: 'a b', percentOff: 5 } })).ok, false);
  assert.equal(promo.validateDetails(full({ fulfilment: [] })).ok, false);
  assert.equal(promo.validateDetails(full({ cta: 'inquire', fulfilment: [] })).ok, false); // normal products still need delivery or pick-up
  assert.equal(promo.validateDetails(full({ messengerUrl: 'https://evil.com/x' })).ok, false);
  assert.equal(promo.validateDetails(full({ messengerUrl: 'http://m.me/x' })).ok, false);
  assert.equal(promo.validateDetails(full({ socials: { facebook: 'javascript:alert(1)' } })).ok, false);
  assert.equal(promo.validateDetails(full({ businessName: '' })).ok, false);
  assert.equal(promo.validateDetails(full({ pay: [1, 2, 3, 4, 5].map((n) => ({ label: 'M' + n, accountNumber: '1' })) })).ok, false);
});

test('promo business name is locked after payment', () => {
  const a = promo.validateDetails(full()).details;
  assert.equal(promo.lockedFieldsChanged(a, { ...a, businessName: 'Other' }), true);
  assert.equal(promo.lockedFieldsChanged(a, { ...a, headline: 'Happy New Year' }), false);
});

test('occasionForDetails picks promo only for businessName; others unchanged', () => {
  assert.equal(occasionForDetails({ businessName: 'X' }).productType, 'promo_page');
  assert.equal(occasionForDetails({ partner1: 'A' }).productType, 'wedding_invitation');
  assert.equal(occasionForDetails({ celebrant: 'A' }).productType, 'birthday_invitation');
  assert.equal(occasionForDetails({ debutante: 'A' }).productType, 'debut_invitation');
});

test('isPastExpiry: promo pages go 30 days after the end date, weddings keep their retention', () => {
  const at = new Date('2027-01-31T00:00:00Z');
  assert.equal(isPastExpiry('2027-01-01', at, 'standard', 'promo_page'), false);
  assert.equal(isPastExpiry('2027-01-01', new Date('2027-02-01T00:00:00Z'), 'standard', 'promo_page'), true);
  assert.equal(isPastExpiry('2027-01-01', new Date('2027-02-01T00:00:00Z'), 'premium', 'promo_page'), true);
  assert.equal(isPastExpiry('2027-01-01', new Date('2027-02-01T00:00:00Z'), 'standard', 'wedding_invitation'), false);
  assert.equal(isPastExpiry('2027-01-01', new Date('2027-02-01T00:00:00Z'), 'standard'), false);
});

test('endDateError: day 45 / 75 allowed, one more refused, before purchase refused', () => {
  const buy = '2027-03-01';
  const plus = (n) => new Date(Date.parse(buy + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  assert.equal(endDateError(buy, buy, 'standard'), null);
  assert.equal(endDateError(plus(45), buy, 'standard'), null);
  assert.ok(endDateError(plus(46), buy, 'standard'));
  assert.equal(endDateError(plus(75), buy, 'premium'), null);
  assert.ok(endDateError(plus(76), buy, 'premium'));
  assert.ok(endDateError(plus(-1), buy, 'standard'));
});

test('validateItem checks name, price, sale price and enums', () => {
  assert.equal(validateItem({ name: 'Latte', priceCentavos: 15000 }).ok, true);
  assert.equal(validateItem({ name: '', priceCentavos: 1 }).ok, false);
  assert.equal(validateItem({ name: 'x'.repeat(61), priceCentavos: 1 }).ok, false);
  assert.equal(validateItem({ name: 'A', priceCentavos: 10_000_001 }).ok, false);
  assert.equal(validateItem({ name: 'A', priceCentavos: 10.5 }).ok, false);
  assert.equal(validateItem({ name: 'A', priceCentavos: 100, salePriceCentavos: 100 }).ok, false);
  assert.equal(validateItem({ name: 'A', priceCentavos: 100, salePriceCentavos: 99, tag: 'new' }).ok, true);
  assert.equal(validateItem({ name: 'A', priceCentavos: 100, tag: 'hot' }).ok, false);
  assert.equal(validateItem({ name: 'A', priceCentavos: 100, availability: 'gone' }).ok, false);
  assert.equal(validateItem({ availability: 'soldout' }, true).ok, true);
  assert.equal(validateItem({ mode: 'buy' }, true).ok, false);
});

// --- API and clean-up on the real-SQL harness ---
let db, r2, background;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  background = [];
  globalThis.SMTP_SENT = [];
  db.exec.exec(`
    INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, packages, color_schemes, active, sort_order, product_type) VALUES
      (1, 'noel', 'Noel', 'noel', 49900, '${PACKAGES}', '${SCHEMES}', 1, 0, 'promo_page'),
      (2, 'classic', 'Classic', 'classic', 99900, '[]', '${SCHEMES}', 1, 0, 'wedding_invitation');
    INSERT INTO smtp_settings (id, host, port, senderName, senderEmail, enabled) VALUES ('default', 'h', 587, 'JLC', 'co@x.com', 1);
    UPDATE payment_settings SET gcash_account_name = 'JLC', gcash_number = '0917', qr_key = 'settings/qr.png';`);
});
const ctx = (request) => ({ request, env: { DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 'turnstile-secret' }, waitUntil(p) { background.push(p); } });
const call = (method, path, body, token) => invitations(ctx(new Request('https://shop.test' + path, {
  method, body: body === undefined ? undefined : JSON.stringify(body), headers: token === undefined ? {} : { 'X-Manage-Token': token } })));
const checkout = (extra = {}) => draftCheckout((path, body) => call('POST', path, body), {
  designSlug: 'noel', colorScheme: 'Red', email: 'biz@example.com', name: 'Juan', termsAccepted: true, turnstileToken: 'good-token',
  details: full(), photos: [], ...extra });
const q = (s, ...a) => db.exec.prepare(s).all(...a);
const sql = (s, ...a) => db.exec.prepare(s).run(...a);
const inv = () => q('SELECT * FROM invitations WHERE id = 1')[0];

test('checkout stores the logo under the invitation and returns it to guests', async () => {
  const res = await checkout({ logo: PNG });
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  const key = inv().logo_key;
  assert.match(key, /^inv\/1\//);
  assert.ok(r2.map.has(key));
  sql("UPDATE invitations SET status = 'live' WHERE id = 1");
  const g = await (await call('GET', `/api/invitations/i/${inv().slug}`)).json();
  assert.equal(g.logo, `/photos/${key}`);
  assert.equal(g.productType, 'promo_page');
});

test('checkout refuses a bad logo, a logo on an invitation, and an end date past the window', async () => {
  assert.equal((await checkout({ logo: 'data:text/html;base64,AAAA' })).status, 400);
  assert.equal((await checkout({ designSlug: 'classic', logo: PNG, details: { partner1: 'A', partner2: 'B', eventDate: inDays(100), ceremony: { name: 'X' } } })).status, 400);
  const late = await checkout({ details: full({ eventDate: inDays(46) }) });
  assert.equal(late.status, 400);
  assert.match((await late.json()).error, /at most 45 days/);
  assert.equal((await checkout({ details: full({ eventDate: inDays(45) }) })).status, 200);
  assert.equal(q("SELECT COUNT(*) AS n FROM invitations WHERE status != 'draft'")[0].n, 1);
});

test('premium package allows 75 days', async () => {
  assert.equal((await checkout({ packageKey: 'premium', details: full({ eventDate: inDays(75) }) })).status, 200);
  sql('DELETE FROM invitations');
  assert.equal((await checkout({ packageKey: 'premium', details: full({ eventDate: inDays(76) }) })).status, 400);
});

function seedLive(extra = {}) {
  const details = full(extra.details);
  sql(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, logo_key, created_at)
    VALUES (1, 1, 'kape-promo-abc', ?, ?, '[]', 'live', ?, ?, ?, 'inv/1/logo.png', ?)`,
    JSON.stringify(JSON.parse(SCHEMES)[0]), JSON.stringify(details), details.eventDate, hash(TOKEN), extra.tier ?? 'standard', extra.created ?? `${today()} 08:00:00`);
  r2.map.set('inv/1/logo.png', { body: 'x', bytes: Buffer.from('x'), httpMetadata: {} });
}
const edit = (body) => call('POST', '/api/invitations/manage', { details: JSON.parse(inv().details), ...body }, TOKEN);

test('manage edit: logo absent keeps, stored key keeps, null removes, data URL replaces', async () => {
  seedLive();
  assert.equal((await edit({})).status, 200);
  assert.equal(inv().logo_key, 'inv/1/logo.png');
  assert.equal((await edit({ logo: 'inv/1/logo.png' })).status, 200);
  assert.equal(inv().logo_key, 'inv/1/logo.png');
  const rep = await edit({ logo: PNG });
  assert.equal(rep.status, 200);
  const next = inv().logo_key;
  assert.notEqual(next, 'inv/1/logo.png');
  assert.equal(r2.map.has('inv/1/logo.png'), false);
  assert.equal((await edit({ logo: null })).status, 200);
  assert.equal(inv().logo_key, null);
  assert.equal(r2.map.has(next), false);
});

test('manage edit: end date window counts from the purchase day', async () => {
  seedLive({ created: `${inDays(-40)} 08:00:00`, details: { eventDate: inDays(5) } });
  const d = (n) => ({ ...JSON.parse(inv().details), eventDate: inDays(n) });
  assert.equal((await edit({ details: d(5) })).status, 200); // unchanged
  const r = await edit({ details: d(6) }); // day 46 from purchase
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /at most 45 days/);
  assert.equal(inv().event_date, inDays(5));
  sql("UPDATE invitations SET created_at = ? WHERE id = 1", `${inDays(-39)} 08:00:00`);
  assert.equal((await edit({ details: d(6) })).status, 200); // day 45
});

test('photo route serves the logo while the page is live', async () => {
  seedLive();
  const { onRequestGet } = await bundle('functions/photos/[[key]].ts');
  const res = await onRequestGet({ request: new Request('https://shop.test/photos/inv/1/logo.png'), env: { DB: db, PHOTOS: r2 } });
  assert.equal(res.status, 200);
});

test('clean-up purges a promo 31 days after its end date, with items, orders, stats and logo; a same-dated wedding stays', async () => {
  const end = '2027-01-01';
  sql(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, logo_key)
    VALUES (1, 1, 'p', ?, ?, '[]', 'live', ?, 'h1', 'standard', 'inv/1/logo.png'), (2, 2, 'w', ?, ?, '[]', 'live', ?, 'h2', 'standard', NULL)`,
    JSON.stringify(JSON.parse(SCHEMES)[0]), JSON.stringify(full({ eventDate: end })), end, JSON.stringify(JSON.parse(SCHEMES)[0]),
    JSON.stringify({ partner1: 'A', partner2: 'B', eventDate: end, ceremony: { name: 'X' } }), end);
  sql("INSERT INTO campaign_items (id, invitation_id, name, price_centavos, photo_key) VALUES (1, 1, 'Latte', 100, 'inv/1/item-1.png')");
  sql("INSERT INTO campaign_orders (invitation_id, reference, customer_name, phone, fulfilment) VALUES (1, 'R1', 'Ana', '0917', 'pickup')");
  sql("INSERT INTO campaign_stats (invitation_id, day, item_id, views) VALUES (1, '2026-12-30', 0, 5)");
  r2.map.set('inv/1/logo.png', { bytes: Buffer.from('x') });
  r2.map.set('inv/1/item-1.png', { bytes: Buffer.from('x') });

  await runCleanup(db, r2, new Date('2027-01-31T12:00:00Z')); // day 30: still live
  assert.equal(q('SELECT status FROM invitations WHERE id = 1')[0].status, 'live');
  assert.equal(q('SELECT COUNT(*) AS n FROM campaign_orders')[0].n, 1);

  const res = await runCleanup(db, r2, new Date('2027-02-01T12:00:00Z')); // day 31
  assert.equal(res.purgedInvitations, 1);
  const p = q('SELECT status, logo_key, details FROM invitations WHERE id = 1')[0];
  assert.equal(p.status, 'expired');
  assert.equal(p.logo_key, null);
  assert.deepEqual(JSON.parse(p.details), { businessName: 'Kape Ni Juan', headline: 'Merry Christmas!', _purged: true });
  for (const t of ['campaign_items', 'campaign_orders', 'campaign_stats']) assert.equal(q(`SELECT COUNT(*) AS n FROM ${t}`)[0].n, 0, t);
  assert.equal(r2.map.size, 0);
  assert.equal(q('SELECT status FROM invitations WHERE id = 2')[0].status, 'live');
});

test('maxUses is optional and a whole number from 1 to 1000', () => {
  const v = (maxUses) => promo.validateDetails(full({ promoCode: { code: 'ABC', percentOff: 5, maxUses } }));
  for (const n of [1, 1000]) assert.equal(v(n).details.promoCode.maxUses, n);
  assert.equal('maxUses' in v(undefined).details.promoCode, false);
  for (const n of [0, 1001, 1.5, '5']) assert.equal(v(n).error, 'Uses must be a whole number from 1 to 1000, or unlimited', String(n));
});
