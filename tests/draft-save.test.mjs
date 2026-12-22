// Autosaving a draft or pending invitation: POST /api/invitations/manage. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequest } = await bundle('functions/api/invitations/[[path]].ts');
const { onRequest: promo } = await bundle('functions/api/promo/[[path]].ts');
const { onRequest: admin } = await bundle('functions/api/admin/invitations/[[path]].ts');
const { signAdminToken } = await bundle('server/crypto.ts');

const hash = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'draft-token';
const scheme = (name) => ({ name, primary: '#b76e79', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' });
const PACKAGES = [
  { key: 'standard', name: 'Standard', priceCentavos: 99900, inclusions: [], kind: 'template' },
  { key: 'premium', name: 'Premium', priceCentavos: 199900, inclusions: [], kind: 'template', tier: 'premium' },
  { key: 'custom', name: 'Custom', priceCentavos: 499900, inclusions: [], kind: 'custom' },
];
const PNG = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
const details = { partner1: 'Maria', partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } };
const LOCKED = 'Your designer is working on this invitation. Request changes from your order page.';

let db, r2;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  const add = db.exec.prepare(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, packages, color_schemes, active, sort_order, product_type)
    VALUES (?, ?, 'X', 'classic', 99900, ?, ?, ?, 0, ?)`);
  add.run(1, 'classic', JSON.stringify(PACKAGES), JSON.stringify([scheme('Blush')]), 1, 'wedding_invitation');
  add.run(2, 'garden', JSON.stringify(PACKAGES.slice(1)), JSON.stringify([scheme('Sage')]), 1, 'wedding_invitation');
  add.run(3, 'hidden', JSON.stringify(PACKAGES), '[]', 0, 'wedding_invitation');
  add.run(4, 'party', JSON.stringify(PACKAGES), '[]', 1, 'birthday_invitation');
  sql(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, package_key, updated_at)
    VALUES (1, 1, 'draft-abc', ?, '{}', '[]', 'draft', '', ?, 'standard', 'standard', '2000-01-01T00:00:00.000Z')`, JSON.stringify(scheme('Blush')), hash(TOKEN));
});

const sql = (s, ...a) => db.exec.prepare(s).run(...a);
const row = () => db.exec.prepare('SELECT * FROM invitations WHERE id = 1').get();
const call = (fn, path, body) => fn({ request: new Request('https://shop.test' + path, { method: 'POST', body: JSON.stringify(body), headers: { 'X-Manage-Token': TOKEN } }), env: { DB: db, PHOTOS: r2 }, waitUntil() {} });
const save = (body) => call(onRequest, '/api/invitations/manage', body);
const ok = async (body) => { const res = await save(body); assert.equal(res.status, 200, await res.clone().text()); return res.json(); };
const refused = async (body, status = 400) => { const before = row(); const res = await save(body); assert.equal(res.status, status, JSON.stringify(body).slice(0, 60)); assert.deepEqual(row(), before); return (await res.json()).error; };
const order = (status, kind) => sql("INSERT INTO orders (product_id, customer_email, amount_centavos, status, package_kind) VALUES (1, 'a@b.test', 100, ?, ?)", status, kind);
const pending = () => sql("UPDATE invitations SET status = 'pending', details = ?, event_date = '2027-06-12'", JSON.stringify(details));

test('draftForm is stored as is and every save stamps updated_at', async () => {
  await ok({ draftForm: { step: 2, partner1: 'Ma' } });
  assert.deepEqual(JSON.parse(row().draft_form), { step: 2, partner1: 'Ma' });
  assert.ok(row().updated_at > '2000-01-01T00:00:00.000Z');
  await ok({});
  assert.deepEqual(JSON.parse(row().draft_form), { step: 2, partner1: 'Ma' });
  for (const draftForm of [[1], null, { a: 'x'.repeat(33000) }]) await refused({ draftForm });
});

test('draft details are kept only once valid; names and past dates are free', async () => {
  const none = await ok({ details: { partner1: 'Maria' } });
  assert.deepEqual([row().details, row().event_date, none.details], ['{}', '', {}]);
  await ok({ details: { ...details, eventDate: '2020-01-01' } });
  await ok({ details: { ...details, partner1: 'Ana' } });
  assert.equal(JSON.parse(row().details).partner1, 'Ana');
  await ok({ details: { partner1: '' } });
  assert.deepEqual([JSON.parse(row().details).partner1, row().event_date], ['Ana', '2027-06-12']);
});

test('pending: names are locked, details must be valid, draftForm is stored', async () => {
  pending();
  order('pending_payment', 'template');
  await refused({ details: { ...details, partner1: 'Ana' } });
  await refused({ details: { partner1: 'Maria' } });
  await refused({ details: { ...details, eventDate: '2020-01-01' } });
  await ok({ draftForm: { a: 1 }, details: { ...details, eventDate: '2027-07-01' } });
  assert.deepEqual([row().event_date, JSON.parse(row().draft_form)], ['2027-07-01', { a: 1 }]);
  for (const body of [{ packageKey: 'premium' }, { designSlug: 'garden' }, { designerNotes: 'x' }]) await refused(body, 409);
});

test('the package sets package_key and tier', async () => {
  await ok({ packageKey: 'premium' });
  assert.deepEqual([row().package_key, row().tier], ['premium', 'premium']);
  await refused({ packageKey: 'nope' });
});

test('the design can change within the same occasion, taking its scheme and a package it has', async () => {
  await ok({ designSlug: 'garden' });
  const r = row();
  assert.deepEqual([r.design_id, r.package_key, r.tier, JSON.parse(r.color_scheme).name], [2, 'premium', 'premium', 'Sage']);
  for (const designSlug of ['party', 'hidden', 'nope']) await refused({ designSlug });
});

test('designer notes: custom package only, up to 1,500 characters', async () => {
  await refused({ designerNotes: 'Gold' });
  await ok({ packageKey: 'custom', designerNotes: ' Gold ' });
  assert.equal(row().designer_notes, 'Gold');
  await ok({});
  assert.equal(row().designer_notes, 'Gold');
  await refused({ designerNotes: 'x'.repeat(1501) });
  await ok({ designerNotes: '' });
  assert.equal(row().designer_notes, null);
});

test('two saves with different photo lists leave R2 holding exactly the last list', async () => {
  const first = await ok({ photos: [PNG, PNG] });
  const last = await ok({ photos: [first.photos[1], PNG] });
  assert.deepEqual(JSON.parse(row().photos), last.photos);
  assert.deepEqual([...r2.map.keys()].sort(), [...last.photos].sort());
  await ok({ draftForm: {} }); // a save without photos keeps them
  assert.deepEqual(JSON.parse(row().photos), last.photos);
  assert.equal(r2.map.size, 2);
});

test('a downgrade keeps the extra photos but takes no new ones', async () => {
  await ok({ packageKey: 'premium' });
  const { photos } = await ok({ photos: Array(12).fill(PNG) });
  await ok({ packageKey: 'standard' });
  await ok({ photos });
  await refused({ photos: [...photos.slice(1), PNG] });
  await refused({ photos: [...photos, photos[0]] });
});

test("a custom order with the designer locks every manage write", async () => {
  pending();
  order('in_production', 'custom');
  for (const [fn, path] of [[onRequest, '/api/invitations/manage'], [onRequest, '/api/invitations/manage/extras'], [onRequest, '/api/invitations/manage/music/remove'], [promo, '/api/promo/manage/items']]) {
    const res = await call(fn, path, {});
    assert.equal(res.status, 409, path);
    assert.equal((await res.json()).error, LOCKED);
  }
});

test('the admin overview leaves out drafts', async () => {
  sql("INSERT INTO admins (email, fullName, role, status, verified, createdAt) VALUES ('adm@x.com', 'A', 'Administrator', 'Active', 1, 't')");
  sql("INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash) VALUES (2, 1, 'sold', '{}', '{}', '[]', 'pending', '', 'h2')");
  const env = { DB: db, PHOTOS: r2, JWT_SECRET: 's' };
  const token = await signAdminToken('adm@x.com', 's');
  const res = await admin({ request: new Request('https://shop.test/api/admin/invitations/overview', { headers: { Authorization: `Bearer ${token}` } }), env, waitUntil() {} });
  assert.equal(res.status, 200, await res.clone().text());
  assert.deepEqual((await res.json()).invitations.map((i) => i.slug), ['sold']);
});

const touched = () => row().updated_at > '2000-01-01T00:00:00.000Z';
const stale = () => sql("UPDATE invitations SET updated_at = '2000-01-01T00:00:00.000Z'");

test('any successful manage write keeps a draft or pending invitation fresh', async () => {
  for (const status of ['draft', 'pending']) {
    sql('UPDATE invitations SET status = ?', status);
    stale();
    assert.equal((await call(onRequest, '/api/invitations/manage/extras', { extras: {} })).status, 200);
    assert.ok(touched(), status);
  }
  stale();
  assert.equal((await call(onRequest, '/api/invitations/manage/extras', { extras: { booth: {} } })).status, 400);
  assert.ok(!touched(), 'a refused write');
  sql("UPDATE invitations SET status = 'live'");
  await call(onRequest, '/api/invitations/manage/extras', { extras: {} });
  assert.ok(!touched(), 'live');
});

test('a promo product write keeps its draft fresh', async () => {
  sql("UPDATE products_designs SET product_type = 'promo_page' WHERE id = 1");
  const res = await call(promo, '/api/promo/manage/items', { name: 'Coffee', priceCentavos: 100, availability: 'available', mode: 'order' });
  assert.equal(res.status, 200, await res.clone().text());
  assert.ok(touched());
});

test('a draft downgraded to Standard still saves its Premium style; pending does not', async () => {
  await ok({ packageKey: 'premium', style: { intro: false } });
  await ok({ packageKey: 'standard' });
  await ok({ style: { intro: false } });
  assert.equal(JSON.parse(row().style).intro, false);
  pending();
  await refused({ style: { intro: false } });
});

test('a save without photos cannot write stale ones back over another tab', async () => {
  await ok({ photos: [PNG], giftQr: PNG });
  let other;
  // The photo replacement commits after the text save has read the row and before it writes
  const wrap = (sql, s) => ({ ...s, bind: (...a) => wrap(sql, s.bind(...a)), run: async () => {
    if (!other && sql.startsWith('UPDATE invitations')) other = await ok({ photos: [PNG], giftQr: null, colorScheme: 'Blush', details });
    return s.run();
  } });
  const res = await onRequest({ request: new Request('https://shop.test/api/invitations/manage', { method: 'POST', body: JSON.stringify({ draftForm: { a: 1 } }), headers: { 'X-Manage-Token': TOKEN } }),
    env: { DB: { ...db, prepare: (sql) => wrap(sql, db.prepare(sql)) }, PHOTOS: r2 }, waitUntil() {} });
  assert.equal(res.status, 200);
  const r = row();
  assert.deepEqual([JSON.parse(r.photos), r.gift_qr, r.event_date, JSON.parse(r.draft_form)], [other.photos, null, '2027-06-12', { a: 1 }]);
  assert.deepEqual([...r2.map.keys()], other.photos);
});

test('once live the editor gets no draft form, so live edits are never overwritten by it', async () => {
  pending();
  order('pending_payment', 'template');
  await ok({ draftForm: { partner1: 'Old' } });
  sql("UPDATE invitations SET status = 'live'");
  sql("UPDATE orders SET status = 'delivered'");
  await ok({ details: { ...details, ceremony: { name: 'San Agustin' } }, photos: [] });
  const res = await onRequest({ request: new Request('https://shop.test/api/invitations/manage', { headers: { 'X-Manage-Token': TOKEN } }), env: { DB: db, PHOTOS: r2 }, waitUntil() {} });
  const got = await res.json();
  assert.equal(got.stage, 'live');
  assert.equal(got.draftForm, null);
  assert.equal(got.details.ceremony.name, 'San Agustin');
});
