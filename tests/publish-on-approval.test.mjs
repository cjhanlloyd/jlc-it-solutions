// Approving a ready-made design's payment publishes it: once, whichever path confirms it. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequest: invitations } = await bundle('functions/api/invitations/[[path]].ts');
const { onRequest: adminOrders } = await bundle('functions/api/admin/orders/[[path]].ts');
const { onRequestPost: webhook } = await bundle('functions/api/payments/paymongo/webhook.ts');
const { signAdminToken } = await bundle('server/crypto.ts');

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) return Response.json({ success: new URLSearchParams(init.body).get('response') === 'good-token' });
  throw new Error('Unexpected fetch ' + url);
};

let db, r2, background;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  background = [];
  globalThis.SMTP_SENT = [];
  const pkg = (key, priceCentavos, kind) => ({ key, name: key, priceCentavos, inclusions: [], kind });
  db.exec.prepare(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, product_type, packages)
    VALUES (1, 'classic', 'Classic', 'classic', 99900, '[{"name":"Blush"}]', 'wedding_invitation', ?)`)
    .run(JSON.stringify([pkg('standard', 99900, 'template'), pkg('bespoke', 500000, 'custom')]));
  db.exec.exec("UPDATE payment_settings SET gcash_account_name = 'JLC', gcash_number = '0917', qr_key = 'settings/qr.png'");
  db.exec.exec("INSERT INTO admins (email, fullName, role, status, verified, createdAt) VALUES ('boss@jlc.test', 'boss', 'Super Admin', 'Active', 1, 't')");
  db.exec.exec("INSERT INTO smtp_settings (id, host, port, username, password, senderName, senderEmail, enabled) VALUES ('default', 'h', 587, '', '', 'JLC', 'co@x.com', 1)");
});

const env = () => ({ DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 'x', JWT_SECRET: 's', PAYMONGO_WEBHOOK_SECRET: 'whsk' });
const ctx = (request) => ({ request, env: env(), waitUntil(p) { background.push(p); } });
const settle = () => Promise.all(background.splice(0));
const q = (sql) => db.exec.prepare(sql).all();
const post = (path, body) => invitations(ctx(new Request('https://shop.test' + path, { method: 'POST', body: JSON.stringify(body) })));
const manage = (headers) => invitations(ctx(new Request('https://shop.test/api/invitations/manage', { headers })));
const mails = (subject) => globalThis.SMTP_SENT.filter((t) => t.startsWith('Message-ID') && t.includes(`Subject: ${subject}`)).length;
const order = () => q('SELECT * FROM orders')[0];
const invitation = () => q('SELECT * FROM invitations')[0];

// A checked-out order waiting for its receipt to be verified
const placed = async (packageKey = 'standard') => {
  const { token: draftToken } = await (await post('/api/invitations/draft', { designSlug: 'classic', packageKey, turnstileToken: 'good-token',
    seed: { details: { partner1: 'Maria', partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } }, ...(packageKey === 'bespoke' ? { designerNotes: 'Gold' } : {}) } })).json();
  const res = await post('/api/invitations/checkout', { draftToken, email: 'bride@example.com', name: 'Maria', termsAccepted: true, turnstileToken: 'good-token' });
  assert.equal(res.status, 200, await res.clone().text());
  await settle();
  const { reference, trackingToken } = await res.json();
  db.exec.exec("UPDATE orders SET status = 'payment_verification', paymongo_checkout_id = 'cs_1'");
  const paymentId = Number(db.exec.prepare("INSERT INTO payments (order_id, provider, amount_centavos, status, submitted_at) VALUES (?, 'manual_gcash', 1, 'submitted', 't')").run(order().id).lastInsertRowid);
  return { draftToken, paymentId, link: { 'X-Order-Reference': reference, 'X-Order-Token': trackingToken } };
};
const approve = async (paymentId) => {
  const res = await adminOrders(ctx(new Request(`https://shop.test/api/admin/orders/${order().id}`, {
    method: 'POST', body: JSON.stringify({ action: 'approve', paymentId }), headers: { Authorization: 'Bearer ' + await signAdminToken('boss@jlc.test', 's') } })));
  await settle();
  return res;
};
const paid = async (event = 'evt_1') => {
  const body = JSON.stringify({ data: { id: event, attributes: { type: 'checkout_session.payment.paid', livemode: false, data: { id: 'cs_1' } } } });
  const t = Math.floor(Date.now() / 1000);
  const res = await webhook(ctx(new Request('https://shop.test/api/payments/paymongo/webhook', { method: 'POST', body,
    headers: { 'Paymongo-Signature': `t=${t},te=${createHmac('sha256', 'whsk').update(`${t}.${body}`).digest('hex')},li=` } })));
  await settle();
  assert.equal(res.status, 200, await res.clone().text());
};
const published = () => {
  assert.deepEqual([order().status, invitation().status], ['delivered', 'live']);
  assert.deepEqual([mails('Your invitation is live'), mails('Your payment is confirmed')], [1, 0]);
};

test('approving a template payment publishes it, once; the draft token and order link stop opening it', async () => {
  const { draftToken, paymentId, link } = await placed();
  assert.equal((await approve(paymentId)).status, 200);
  published();
  assert.equal((await manage({ 'X-Manage-Token': draftToken })).status, 404);

  const hash = invitation().manage_token_hash;
  assert.equal((await approve(paymentId)).status, 409);
  await paid();
  published();
  assert.equal(invitation().manage_token_hash, hash);

  const res = await manage(link);
  assert.equal(res.status, 410);
  assert.equal((await res.json()).live, true);
  assert.equal((await manage({ ...link, 'X-Order-Token': 'wrong' })).status, 404);
});

test('a custom payment does not publish: the designer takes it', async () => {
  const { paymentId, link } = await placed('bespoke');
  assert.equal((await approve(paymentId)).status, 200);
  await paid();
  assert.deepEqual([order().status, invitation().status], ['in_production', 'pending']);
  assert.deepEqual([mails('Your invitation is live'), mails('Your payment is confirmed')], [0, 1]);
  assert.equal((await manage(link)).status, 200);
});

test('the PayMongo webhook publishes the same way; a repeat and a later approve change nothing', async () => {
  const { draftToken, paymentId } = await placed();
  db.exec.exec('DELETE FROM payments');
  await paid();
  published();
  await paid();
  await paid('evt_2');
  assert.equal((await approve(paymentId)).status, 404);
  published();
  assert.equal((await manage({ 'X-Manage-Token': draftToken })).status, 404);
});

test('a webhook retry publishes a template order left confirmed or in review', async () => {
  for (const status of ['payment_confirmed', 'for_review']) {
    await placed();
    db.exec.exec(`UPDATE orders SET status = '${status}'`);
    await paid();
    published();
    db.exec.exec('DELETE FROM payments; DELETE FROM order_events; DELETE FROM orders; DELETE FROM invitations; DELETE FROM customers; DELETE FROM payment_events');
    globalThis.SMTP_SENT = [];
  }
});
