// Editor access before the invitation is live: draft token, pending invitation, order tracking link. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { findManagedInvitation } = await bundle('server/customer-session.ts');
const { onRequest: invitations } = await bundle('functions/api/invitations/[[path]].ts');
const { onRequest: promo } = await bundle('functions/api/promo/[[path]].ts');
const { onRequestGet: photo } = await bundle('functions/photos/[[key]].ts');

const hash = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'draft-token';
const ORDER = { 'X-Order-Reference': 'JLC-ABCDEF', 'X-Order-Token': 'track-token' };

let db, r2;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  db.exec.exec(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type) VALUES
    (1, 'classic', 'Classic', 'classic', 99900, '[]', 1, 0, 'wedding_invitation'), (2, 'noel', 'Noel', 'noel', 49900, '[]', 1, 0, 'promo_page')`);
  const inv = db.exec.prepare(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier)
    VALUES (?, ?, ?, '{}', '{}', ?, 'draft', '2027-06-12', ?, 'premium')`);
  inv.run(1, 1, 'maria-abc', '["inv/1/0.jpg"]', hash(TOKEN));
  inv.run(2, 2, 'kape-abc', '[]', hash('promo-draft'));
  r2.map.set('inv/1/0.jpg', { body: 'x', bytes: Buffer.from('x'), httpMetadata: { contentType: 'image/jpeg' } });
});

const sql = (s, ...a) => db.exec.prepare(s).run(...a);
const setStatus = (s) => sql('UPDATE invitations SET status = ?', s);
const order = (status = 'pending_payment', kind = 'template', ref = 'JLC-ABCDEF', token = 'track-token') => sql(
  "INSERT INTO orders (product_id, customer_email, amount_centavos, status, reference, package_kind, tracking_token_hash) VALUES (1, 'a@b.test', 100, ?, ?, ?, ?)",
  status, ref, kind, hash(token));
const find = (headers = { 'X-Manage-Token': TOKEN }) => findManagedInvitation(db, new Request('https://shop.test/', { headers }));
const call = (fn, method, path, token = TOKEN) => fn({ request: new Request('https://shop.test' + path, { method, body: method === 'POST' ? '{}' : undefined, headers: { 'X-Manage-Token': token } }), env: { DB: db, PHOTOS: r2 }, waitUntil() {} });

test('a draft token reaches its draft, unlocked', async () => {
  const inv = await find();
  assert.deepEqual([inv.id, inv.stage, inv.lock, inv.design_slug], [1, 'draft', 'none', 'classic']);
});

test('once ordered, names lock; a custom order being worked on locks everything', async () => {
  setStatus('pending');
  order();
  const inv = await find();
  assert.deepEqual([inv.stage, inv.lock], ['pending', 'names']);
  for (const s of ['payment_confirmed', 'in_production', 'for_review', 'revision_requested', 'completed']) {
    sql("UPDATE orders SET status = ?, package_kind = 'custom'", s);
    assert.equal((await find()).lock, 'all', s);
  }
  sql("UPDATE orders SET status = 'pending_payment'");
  assert.equal((await find()).lock, 'names');
});

test('the latest order decides the lock', async () => {
  setStatus('pending');
  order('in_production', 'custom', 'JLC-OLDONE', 'old-token');
  order('pending_payment', 'template');
  assert.equal((await find()).lock, 'names');
});

test('the order link opens the editor until delivered, cancelled or refunded', async () => {
  setStatus('pending');
  order();
  const inv = await find(ORDER);
  assert.deepEqual([inv.id, inv.stage, inv.lock], [1, 'pending', 'names']);
  assert.equal(await find({ ...ORDER, 'X-Order-Token': 'wrong' }), null);
  assert.equal(await find({ ...ORDER, 'X-Order-Reference': 'JLC-ZZZZZZ' }), null);
  for (const s of ['delivered', 'cancelled', 'refunded']) {
    sql('UPDATE orders SET status = ?', s);
    assert.equal(await find(ORDER), null, s);
  }
});

test('no token reaches an expired or refunded invitation', async () => {
  order();
  for (const s of ['expired', 'refunded']) {
    setStatus(s);
    assert.equal(await find(), null, s);
    assert.equal(await find(ORDER), null, s);
  }
});

test('guests reach neither a draft nor a pending invitation', async () => {
  for (const s of ['draft', 'pending']) {
    setStatus(s);
    assert.equal((await call(invitations, 'GET', '/api/invitations/i/maria-abc')).status, 404, s);
    const res = await call(photo, 'GET', '/photos/inv/1/0.jpg');
    assert.equal(res.status, 404, s);
    // never cached: once the invitation goes live, the same address must show the photo at once
    assert.equal(res.headers.get('Cache-Control'), 'no-store', s);
  }
});

const LIVE_ONLY = [
  ['GET', 'guests'], ['POST', 'guests'], ['GET', 'rsvps.csv'], ['POST', 'checkin/key'], ['POST', 'checkin/key/revoke'], ['POST', 'checkin/mark'],
  ['GET', 'guest-photos'], ['POST', 'guest-photos'],
];
const LIVE_ONLY_PROMO = [['GET', 'orders'], ['GET', 'orders.csv'], ['GET', 'insights'], ['POST', 'orders/1/status']];

test('guest-facing owner tools answer 409 until the invitation is live', async () => {
  for (const s of ['draft', 'pending']) {
    setStatus(s);
    for (const [fn, base, list, token] of [[invitations, 'invitations', LIVE_ONLY, TOKEN], [promo, 'promo', LIVE_ONLY_PROMO, 'promo-draft']]) {
      for (const [m, p] of list) {
        const res = await call(fn, m, `/api/${base}/manage/${p}`, token);
        assert.equal(res.status, 409, `${s} ${m} ${p}`);
        assert.equal((await res.json()).error, 'Available once your invitation is live.');
      }
    }
  }
  setStatus('live');
  assert.equal((await call(invitations, 'GET', '/api/invitations/manage/guests')).status, 200);
  assert.equal((await call(promo, 'GET', '/api/promo/manage/orders', 'promo-draft')).status, 200);
});

test('the editor itself and the product list work on a draft', async () => {
  assert.equal((await call(invitations, 'GET', '/api/invitations/manage')).status, 200);
  assert.equal((await call(promo, 'GET', '/api/promo/manage/items', 'promo-draft')).status, 200);
});
