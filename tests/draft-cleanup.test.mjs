// Cancelled orders give the draft back; drafts idle for 14 days are deleted. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { runCleanup } = await bundle('server/cleanup.ts');
const O = await bundle('server/orders.ts');
const { onRequest } = await bundle('functions/api/invitations/[[path]].ts');

globalThis.fetch = async () => Response.json({ success: true });

const NOW = new Date();
const DAY = 86_400_000;
const ago = (days) => new Date(NOW.getTime() - days * DAY).toISOString();

function seed() {
  const db = makeD1();
  const r2 = makeR2({ pageSize: 2 });
  db.exec.exec("INSERT INTO products_designs (id, slug, name, layout_key, price_centavos) VALUES (1, 'rose', 'Rose', 'classic', 150000)");
  return { db, r2 };
}
const inv = (db, id, status, updated) => db.exec.prepare("INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, updated_at) VALUES (?, 1, ?, '{}', '{}', ?, ?, '2099-01-01', ?, ?)")
  .run(id, `s-${id}`, JSON.stringify([`inv/${id}/0.jpg`]), status, `h${id}`, updated);
const order = (db, invId, status, deadline = null) => db.exec.prepare("INSERT INTO orders (product_id, customer_email, amount_centavos, status, reference, payment_deadline) VALUES (?, 'a@x.com', 1, ?, ?, ?)")
  .run(invId, status, `R${Math.random()}`, deadline);
const row = (db, id) => db.exec.prepare('SELECT * FROM invitations WHERE id = ?').get(id);

test('an overdue order is cancelled and its invitation returns to draft, photos kept, with a fresh clock', async () => {
  const { db, r2 } = seed();
  inv(db, 1, 'pending', ago(30));
  order(db, 1, 'pending_payment', ago(1));
  await r2.put('inv/1/0.jpg', 'x');
  const res = await runCleanup(db, r2, NOW);
  assert.deepEqual([res.expiredOrders, res.purgedDrafts], [1, 0]);
  assert.deepEqual([row(db, 1).status, row(db, 1).updated_at], ['draft', NOW.toISOString()]);
  assert.ok(r2.map.has('inv/1/0.jpg'));
});

test('only the latest order decides: an older cancelled one leaves a re-ordered invitation pending', async () => {
  const { db, r2 } = seed();
  inv(db, 1, 'pending', ago(30));
  order(db, 1, 'cancelled');
  order(db, 1, 'payment_verification');
  await runCleanup(db, r2, NOW);
  assert.equal(row(db, 1).status, 'pending');
});

test('an admin cancelling an order returns the invitation to draft at once', async () => {
  const { db } = seed();
  inv(db, 1, 'pending', ago(30));
  order(db, 1, 'pending_payment');
  assert.equal((await O.transition(db, 1, 'cancelled', { actor: 'admin' }, NOW)).ok, true);
  assert.deepEqual([row(db, 1).status, row(db, 1).updated_at], ['draft', NOW.toISOString()]);
});

test('a draft idle for 15 days goes with all its objects and child rows; 13 days, ordered and non-draft rows stay', async () => {
  const { db, r2 } = seed();
  inv(db, 1, 'draft', ago(15));
  inv(db, 2, 'draft', ago(13));
  inv(db, 3, 'draft', ago(15));
  order(db, 3, 'refunded');
  inv(db, 4, 'pending', ago(30));
  inv(db, 5, 'live', ago(30));
  inv(db, 6, 'draft', ago(15));
  order(db, 6, 'cancelled');
  // Objects no column points at (replaced photos, music, guest uploads) go too
  for (const k of ['0.jpg', 'gift.png', 'logo.png', 'music-1.mp3', 'attire-1.jpg']) await r2.put(`inv/1/${k}`, 'x');
  for (const id of [2, 3, 4, 5, 10]) await r2.put(`inv/${id}/0.jpg`, 'x');
  db.exec.exec("INSERT INTO rsvps (invitation_id, guest_name, attending) VALUES (1, 'G', 1)");
  db.exec.exec("INSERT INTO invitation_media (invitation_id, kind, r2_key, status) VALUES (1, 'attire', 'inv/1/attire-1.jpg', 'approved')");
  db.exec.exec("INSERT INTO gift_items (invitation_id, name) VALUES (1, 'Blender')");
  db.exec.exec("INSERT INTO campaign_items (id, invitation_id, name, price_centavos) VALUES (7, 1, 'Ham', 100)");
  db.exec.exec("INSERT INTO campaign_item_photos (item_id, sort, key) VALUES (7, 1, 'inv/1/item.jpg')");

  assert.equal((await runCleanup(db, r2, NOW)).purgedDrafts, 2);
  assert.deepEqual(db.exec.prepare('SELECT id FROM invitations ORDER BY id').all().map((r) => r.id), [2, 3, 4, 5]);
  assert.deepEqual([...r2.map.keys()].sort(), ['inv/10/0.jpg', 'inv/2/0.jpg', 'inv/3/0.jpg', 'inv/4/0.jpg', 'inv/5/0.jpg']);
  for (const t of ['rsvps', 'invitation_media', 'gift_items', 'campaign_items', 'campaign_item_photos']) {
    assert.equal(db.exec.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0, t);
  }
  assert.equal((await runCleanup(db, r2, NOW)).purgedDrafts, 0, 'idempotent');
});

test('an R2 failure still deletes the idle draft and logs the orphaned folder', async () => {
  const { db, r2 } = seed();
  inv(db, 1, 'draft', ago(15));
  await r2.put('inv/1/0.jpg', 'x');
  const err = console.error, logged = [];
  r2.delete = async () => { throw new Error('R2 down'); };
  console.error = (...a) => logged.push(a.join(' '));
  try { assert.equal((await runCleanup(db, r2, NOW)).purgedDrafts, 1); } finally { console.error = err; }
  assert.equal(row(db, 1), undefined);
  assert.match(logged.join('\n'), /draft 1 \(orphaned folder\)/);
});

test('after a cancelled order, re-checkout with a used-up promo code is refused and the draft stays', async () => {
  const { db, r2 } = seed();
  globalThis.SMTP_SENT = [];
  db.exec.exec(`UPDATE products_designs SET packages = '[{"key":"standard","name":"Standard","priceCentavos":99900,"inclusions":[],"kind":"template"}]', color_schemes = '[{"name":"Blush","primary":"#b76e79","accent":"#d4af37","background":"#fff8f6","text":"#3b2a2e"}]'`);
  db.exec.exec("UPDATE payment_settings SET gcash_account_name = 'JLC', gcash_number = '0917', qr_key = 'settings/qr.png'");
  db.exec.exec("INSERT INTO promo_codes (code, discount_type, discount_value, max_uses, active) VALUES ('ONE', 'percent', 10, 1, 1)");
  const post = (path, body) => onRequest({ request: new Request('https://shop.test' + path, { method: 'POST', body: JSON.stringify(body) }), env: { DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 's' }, waitUntil() {} });
  const made = await post('/api/invitations/draft', { designSlug: 'rose', turnstileToken: 't', seed: { details: { partner1: 'Maria', partner2: 'Juan', eventDate: '2099-06-12', ceremony: { name: 'St. Joseph' } } } });
  assert.equal(made.status, 201, await made.clone().text());
  const draftToken = (await made.json()).token;
  const checkout = () => post('/api/invitations/checkout', { draftToken, email: 'a@x.com', name: 'Maria', promoCode: 'ONE', termsAccepted: true, turnstileToken: 't' });
  assert.equal((await checkout()).status, 200);
  await O.transition(db, 1, 'cancelled', { actor: 'admin' });
  // Someone else takes the freed use
  inv(db, 9, 'pending', ago(0));
  order(db, 9, 'pending_payment');
  db.exec.exec("UPDATE orders SET promo_code = 'ONE' WHERE product_id = 9");
  const res = await checkout();
  assert.equal(res.status, 400, await res.clone().text());
  assert.equal(row(db, 1).status, 'draft');
  assert.equal(db.exec.prepare('SELECT COUNT(*) AS n FROM orders WHERE product_id = 1').get().n, 1);
});

test('a draft ordered or saved between the select and the delete keeps its child rows and files', async () => {
  for (const change of ["UPDATE invitations SET status = 'pending'", `UPDATE invitations SET updated_at = '${NOW.toISOString()}'`]) {
    const { db, r2 } = seed();
    inv(db, 1, 'draft', ago(15));
    await r2.put('inv/1/0.jpg', 'x');
    db.exec.exec("INSERT INTO gift_items (invitation_id, name) VALUES (1, 'Blender')");
    const prepare = db.prepare.bind(db);
    db.prepare = (s) => {
      const st = prepare(s);
      if (!s.startsWith("SELECT id FROM invitations i WHERE status = 'draft'")) return st;
      return { ...st, bind: (...a) => { const b = st.bind(...a); return { ...b, all: async () => { const r = await b.all(); db.exec.exec(change); return r; } }; } };
    };
    assert.equal((await runCleanup(db, r2, NOW)).purgedDrafts, 0, change);
    assert.ok(row(db, 1), change);
    assert.equal(db.exec.prepare('SELECT COUNT(*) AS n FROM gift_items').get().n, 1, change);
    assert.deepEqual([...r2.map.keys()], ['inv/1/0.jpg'], change);
  }
});
