// Admin orders API, role permissions and payment settings, on the real-SQL harness.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequest: orders } = await bundle('functions/api/admin/orders/[[path]].ts');
const { onRequest: paymentSettings } = await bundle('functions/api/admin/payment-settings.ts');
const { signAdminToken } = await bundle('server/crypto.ts');
const { can } = await bundle('server/permissions.ts');

const SECRET = 'jwt-secret';
const ADMINS = { boss: 'Super Admin', adm: 'Administrator', ed: 'Editor' };
let db, r2, background;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  background = [];
  for (const [name, role] of Object.entries(ADMINS)) {
    db.exec.prepare("INSERT INTO admins (email, fullName, role, status, verified, createdAt) VALUES (?, ?, ?, 'Active', 1, 't')").run(`${name}@jlc.test`, name, role);
  }
  db.exec.exec(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, product_type)
    VALUES (1, 'classic-elegance', 'Classic Elegance', 'classic', 99900, '[{"name":"Blush"}]', 'wedding_invitation')`);
});

const q = (sql) => db.exec.prepare(sql).all();
let n = 0;
// Order <status> with its pending invitation and customer; returns the order id
const addOrder = (status, { email = `c${n + 1}@example.com`, name = 'Maria Cruz', partner1 = 'Maria' } = {}) => {
  n++;
  const i = db.exec.prepare(`INSERT INTO invitations (design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash)
    VALUES (1, ?, '{"name":"Blush"}', ?, '["inv/x/0.png"]', 'pending', '2027-06-12', ?)`)
    .run(`s-${n}-${Math.random()}`, JSON.stringify({ partner1, partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } }), `h${Math.random()}`);
  const c = db.exec.prepare('INSERT INTO customers (email, name, phone) VALUES (?, ?, ?)').run(email, name, '0917');
  const o = db.exec.prepare(`INSERT INTO orders (product_id, customer_email, amount_centavos, status, reference, customer_id, provider, payment_deadline)
    VALUES (?, ?, 99900, ?, ?, ?, 'manual_gcash', '2099-01-01T00:00:00.000Z')`)
    .run(Number(i.lastInsertRowid), email, status, `JLC-${String(n).padStart(6, 'A')}`, Number(c.lastInsertRowid));
  return Number(o.lastInsertRowid);
};
// Submitted receipt for order <id>; returns the payment id
const addPayment = (orderId) => {
  const key = `receipts/${orderId}/1.png`;
  r2.map.set(key, { body: 'png-bytes', bytes: new Uint8Array([1, 2]), httpMetadata: { contentType: 'image/png' } });
  return Number(db.exec.prepare(`INSERT INTO payments (order_id, provider, amount_centavos, status, receipt_key, submitted_at)
    VALUES (?, 'manual_gcash', 99900, 'submitted', ?, 't')`).run(orderId, key).lastInsertRowid);
};

const call = async (fn, path, { as, body } = {}) => {
  const headers = as ? { Authorization: 'Bearer ' + await signAdminToken(`${as}@jlc.test`, SECRET) } : {};
  return fn({ request: new Request('https://shop.test' + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers }),
    env: { DB: db, PHOTOS: r2, JWT_SECRET: SECRET }, waitUntil(p) { background.push(p); } });
};
const api = (path, opts) => call(orders, '/api/admin/orders' + path, opts);
const act = (id, as, body) => api(`/${id}`, { as, body });

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('rest-of-png')]);
const dataUrl = (type, buf) => `data:image/${type};base64,${buf.toString('base64')}`;

test('can(): role matrix', () => {
  assert.equal(can('Super Admin', 'settings.payment'), true);
  assert.equal(can('Administrator', 'settings.payment'), false);
  assert.equal(can('Administrator', 'orders.refund'), true);
  assert.equal(can('Editor', 'orders.work'), true);
  assert.equal(can('Editor', 'orders.contact'), false);
  assert.equal(can('constructor', 'orders.view'), false);
});

test('no token → 401; unknown order → 404', async () => {
  assert.equal((await api('')).status, 401);
  assert.equal((await call(paymentSettings, '/api/admin/payment-settings')).status, 401);
  assert.equal((await api('/999', { as: 'adm' })).status, 404);
  assert.equal((await act(999, 'adm', { action: 'note', body: 'x' })).status, 404);
});

test('list: counts by status, filters, search, contact only with orders.contact', async () => {
  addOrder('pending_payment', { email: 'ana@example.com' });
  addOrder('payment_verification');
  addOrder('payment_verification', { name: 'Zed Lopez', partner1: 'Zelda' });
  const res = await api('', { as: 'adm' });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.counts.payment_verification, 2);
  assert.equal(data.counts.pending_payment, 1);
  assert.equal(data.counts.delivered, 0);
  assert.deepEqual([data.page, data.pages, data.orders.length], [1, 1, 3]);
  const first = data.orders.find((o) => o.status === 'pending_payment');
  assert.equal(first.email, 'ana@example.com');
  assert.equal(first.title, 'Maria & Juan');
  assert.equal(first.designName, 'Classic Elegance');
  assert.equal(first.statusLabel, 'Pending Payment');
  assert.equal(first.awaitingReceipt, true);

  assert.equal((await (await api('?status=payment_verification', { as: 'adm' })).json()).orders.length, 2);
  assert.equal((await (await api('?q=zelda', { as: 'adm' })).json()).orders.length, 1);
  assert.equal((await (await api('?q=ana@example', { as: 'adm' })).json()).orders.length, 1);
  assert.equal((await (await api('?assigned=none', { as: 'adm' })).json()).orders.length, 3);
  assert.equal((await (await api('?assigned=me', { as: 'adm' })).json()).orders.length, 0);

});

test('Editor scope (R7d): own orders plus unassigned paid work; others look unknown', async () => {
  const unpaid = addOrder('payment_verification');
  const theirs = addOrder('for_review');
  db.exec.exec(`UPDATE orders SET assigned_to = 'adm@jlc.test' WHERE id = ${theirs}`);
  const mine = addOrder('pending_payment');
  db.exec.exec(`UPDATE orders SET assigned_to = 'ed@jlc.test' WHERE id = ${mine}`);
  const open = addOrder('for_review', { email: 'ana@example.com' });
  const ed = await (await api('', { as: 'ed' })).json();
  assert.deepEqual(ed.orders.map((o) => o.id).sort(), [mine, open].sort());
  assert.deepEqual([ed.counts.pending_payment, ed.counts.for_review, ed.counts.payment_verification], [1, 1, 0]);
  assert.ok(ed.orders.every((o) => !('email' in o)));
  assert.equal((await (await api('?q=ana@example', { as: 'ed' })).json()).orders.length, 0, 'Editors cannot search by email');
  for (const id of [unpaid, theirs]) {
    assert.equal((await api(`/${id}`, { as: 'ed' })).status, 404);
    assert.equal((await act(id, 'ed', { action: 'note', body: 'x' })).status, 404);
  }
  assert.equal((await api(`/${mine}`, { as: 'ed' })).status, 200);
  assert.equal((await (await api('', { as: 'adm' })).json()).orders.length, 4, 'Administrators see all');
});

test('detail: the invitation preview gets the stored style next to its scheme', async () => {
  const id = addOrder('for_review');
  const style = { v: 1, font: 'modern', colors: { primary: '#336699', accent: '#d4af37' }, cover: { photo: 'inv/x/0.png', x: 30, y: 70, zoom: 2, tone: 'scheme', strength: 0.5, fade: true } };
  db.exec.prepare(`UPDATE invitations SET style = ?, color_scheme = '{"name":"Custom"}' WHERE id = (SELECT product_id FROM orders WHERE id = ?)`).run(JSON.stringify(style), id);
  const { invitation } = await (await api(`/${id}`, { as: 'ed' })).json();
  assert.deepEqual(invitation.style, style);
  assert.equal(invitation.colorScheme.name, 'Custom');
});

test('detail: the preview gets the gift QR and the event sections guests see, without reserver names', async () => {
  const id = addOrder('for_review');
  const inv = db.exec.prepare('SELECT product_id AS id FROM orders WHERE id = ?').get(id).id;
  db.exec.prepare('UPDATE invitations SET gift_qr = ?, extras = ? WHERE id = ?').run('inv/x/gift-1.png', JSON.stringify({ attire: { motif: 'Garden' }, gallery: { layout: 'masonry' }, booth: { enabled: true } }), inv);
  db.exec.prepare("INSERT INTO gift_items (invitation_id, name, reserved_name, reserved_at, sort_order) VALUES (?, 'Mixer', 'Ana', 't', 0)").run(inv);
  const { invitation } = await (await api(`/${id}`, { as: 'ed' })).json();
  assert.equal(invitation.giftQr, 'inv/x/gift-1.png');
  assert.deepEqual(invitation.extras, { attire: { motif: 'Garden' }, gallery: { layout: 'masonry' } }, 'Premium keys stay off a Standard invitation');
  assert.equal(invitation.giftItems[0].reserved, true);
  assert.ok(!JSON.stringify(invitation).includes('Ana'));
});

test('detail: Editor gets no contact fields or receipt URLs; Administrator does', async () => {
  const work = addOrder('for_review', { email: 'ana@example.com' });
  addPayment(work);
  const ed = await (await api(`/${work}`, { as: 'ed' })).json();
  assert.ok(!JSON.stringify(ed).includes('ana@example.com'));
  assert.ok(!JSON.stringify(ed).includes('0917'));
  assert.deepEqual(ed.payments, []); // no payment rows at all, so no receipt URLs
  assert.deepEqual(ed.allowedNext, ['delivered'], 'a ready-made order in review only goes live; designer steps do not apply');
  assert.equal(ed.invitation.layoutKey, 'classic');
  assert.deepEqual(ed.invitation.photos, ['inv/x/0.png']);
  assert.deepEqual(ed.invitation.style, {}, 'an invitation without a style reads as {}');

  const id = addOrder('payment_verification', { email: 'ana2@example.com' });
  addPayment(id);

  const adm = await (await api(`/${id}`, { as: 'adm' })).json();
  assert.equal(adm.customer.email, 'ana2@example.com');
  assert.equal(adm.customer.phone, '0917');
  assert.equal(typeof adm.customerId, 'number');
  assert.equal(adm.payments[0].receiptUrl, `/api/admin/orders/${id}/receipts/${adm.payments[0].id}`);
  assert.deepEqual(adm.allowedNext, ['pending_payment', 'payment_confirmed', 'cancelled']);
});

test('Editor → 403 on receipt, approve, reject, refund, assign, cancel, resend, payment-settings', async () => {
  const id = addOrder('for_review');
  const pid = addPayment(id);
  assert.equal((await api(`/${id}/receipts/${pid}`, { as: 'ed' })).status, 403);
  for (const body of [{ action: 'approve', paymentId: pid }, { action: 'reject', paymentId: pid, reason: 'blurry' }, { action: 'refund', note: 'x' },
    { action: 'assign', email: 'ed@jlc.test' }, { action: 'status', to: 'cancelled' }, { action: 'resend' }]) {
    assert.equal((await act(id, 'ed', body)).status, 403, body.action);
  }
  assert.equal((await call(paymentSettings, '/api/admin/payment-settings', { as: 'ed' })).status, 403);
  assert.equal((await call(paymentSettings, '/api/admin/payment-settings', { as: 'adm' })).status, 403);
  assert.equal(q("SELECT status FROM orders")[0].status, 'for_review');
});

test('receipt: streams the image privately; a payment of another order → 404', async () => {
  const id = addOrder('payment_verification');
  const pid = addPayment(id);
  const other = addOrder('payment_verification');
  const res = await api(`/${id}/receipts/${pid}`, { as: 'adm' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'image/png');
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(await res.text(), 'png-bytes');
  assert.equal((await api(`/${other}/receipts/${pid}`, { as: 'adm' })).status, 404);
});

test('approve → delivered (ready-made), audit row, one email queued', async () => {
  const id = addOrder('payment_verification');
  const pid = addPayment(id);
  const other = addOrder('payment_verification');
  assert.equal((await act(other, 'adm', { action: 'approve', paymentId: pid })).status, 404, 'payment of another order');
  const res = await act(id, 'adm', { action: 'approve', paymentId: pid, adminReference: 'GC123' });
  assert.equal(res.status, 200);
  assert.equal(q(`SELECT status FROM orders WHERE id = ${id}`)[0].status, 'delivered');
  assert.equal(q(`SELECT admin_reference FROM payments WHERE id = ${pid}`)[0].admin_reference, 'GC123');
  const [log] = q("SELECT * FROM audit_logs WHERE log_type = 'order'");
  assert.match(log.message, /adm@jlc\.test.*approve.*JLC-/);
  assert.equal(background.length, 1);
  assert.equal((await act(id, 'adm', { action: 'approve', paymentId: pid })).status, 409, 'already reviewed');
});

test('reject: reason required; with reason → pending_payment', async () => {
  const id = addOrder('payment_verification');
  const pid = addPayment(id);
  assert.equal((await act(id, 'adm', { action: 'reject', paymentId: pid })).status, 400);
  assert.equal((await act(id, 'adm', { action: 'reject', paymentId: pid, reason: '  ' })).status, 400);
  assert.equal((await act(id, 'adm', { action: 'reject', paymentId: pid, reason: 'Amount does not match' })).status, 200);
  assert.equal(q(`SELECT status FROM orders WHERE id = ${id}`)[0].status, 'pending_payment');
  assert.equal(q("SELECT * FROM audit_logs WHERE log_type = 'order'").length, 1);
});

test('status: work moves allowed, non-allowed next → 400, unknown target → 400', async () => {
  const id = addOrder('in_production');
  assert.equal((await act(id, 'ed', { action: 'status', to: 'payment_confirmed' })).status, 400);
  assert.equal((await act(id, 'ed', { action: 'status', to: 'pending_payment' })).status, 400);
  assert.equal((await act(id, 'ed', { action: 'status', to: 'bogus' })).status, 400);
  assert.equal((await act(id, 'ed', { action: 'status', to: 'for_review' })).status, 200, 'a stuck ready-made order can be put back on its way to going live');
  assert.equal(q(`SELECT status FROM orders WHERE id = ${id}`)[0].status, 'for_review');
  for (const to of ['revision_requested', 'completed', 'in_production']) {
    assert.equal((await act(id, 'ed', { action: 'status', to })).status, 400, `a ready-made order has no ${to} step`);
  }
  const p = addOrder('pending_payment');
  assert.equal((await act(p, 'adm', { action: 'status', to: 'cancelled' })).status, 200);
  assert.equal(q(`SELECT status FROM orders WHERE id = ${p}`)[0].status, 'cancelled');
});

test('deliver → invitation live, delivered, emailed reflects SMTP', async () => {
  const id = addOrder('for_review');
  const res = await act(id, 'ed', { action: 'deliver' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, emailed: false });
  assert.equal(q(`SELECT status FROM orders WHERE id = ${id}`)[0].status, 'delivered');
  assert.equal(q(`SELECT i.status FROM invitations i JOIN orders o ON o.product_id = i.id WHERE o.id = ${id}`)[0].status, 'live');
  assert.equal((await act(id, 'ed', { action: 'deliver' })).status, 409);
});

test('detail: lists the active admins an order can be assigned to, only for roles that can assign', async () => {
  const id = addOrder('for_review');
  const asAdmin = await (await api(`/${id}`, { as: 'adm' })).json();
  assert.ok(asAdmin.assignees.some((a) => a.email === 'ed@jlc.test' && a.name === 'ed'));
  assert.ok(asAdmin.assignees.every((a) => typeof a.email === 'string' && typeof a.name === 'string' && Object.keys(a).length === 2), 'email and name only');
  const asEditor = await (await api(`/${id}`, { as: 'ed' })).json();
  assert.deepEqual(asEditor.assignees, []);
});

test('order photo: the preview gets the invitation\'s own photos before it is live, never other files', async () => {
  const id = addOrder('payment_verification');
  const inv = q(`SELECT product_id FROM orders WHERE id = ${id}`)[0].product_id;
  db.exec.exec(`UPDATE invitations SET photos = '["inv/${inv}/0.jpg"]', logo_key = 'inv/${inv}/logo-1.png' WHERE id = ${inv}`);
  r2.map.set(`inv/${inv}/0.jpg`, { body: 'jpg', bytes: Buffer.from('jpg'), httpMetadata: { contentType: 'image/jpeg' } });
  r2.map.set('inv/999/0.jpg', { body: 'other', bytes: Buffer.from('other'), httpMetadata: { contentType: 'image/jpeg' } });
  const photo = (key, as = 'adm') => api(`/${id}/photo?key=${encodeURIComponent(key)}`, { as });
  const ok = await photo(`inv/${inv}/0.jpg`);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Content-Type'), 'image/jpeg');
  assert.equal(ok.headers.get('Cache-Control'), 'private, no-store');
  assert.equal((await photo('inv/999/0.jpg')).status, 404, 'another invitation\'s file');
  assert.equal((await photo(`receipts/${id}/1.png`)).status, 404, 'not an invitation photo');
  assert.equal((await photo(`inv/${inv}/missing.jpg`)).status, 404);
  assert.equal((await api(`/${id}/photo?key=${encodeURIComponent(`inv/${inv}/0.jpg`)}`)).status, 401, 'signed in only');
  const detail = await (await api(`/${id}`, { as: 'adm' })).json();
  assert.equal(detail.invitation.logo, `inv/${inv}/logo-1.png`);
});

test('refund, assign, note', async () => {
  const id = addOrder('delivered');
  assert.equal((await act(id, 'adm', { action: 'refund', note: 'Customer asked' })).status, 200);
  assert.equal(q(`SELECT status FROM orders WHERE id = ${id}`)[0].status, 'refunded');

  const w = addOrder('for_review');
  assert.equal((await act(w, 'adm', { action: 'assign', email: 'nobody@jlc.test' })).status, 400);
  assert.equal((await act(w, 'adm', { action: 'assign', email: 'ed@jlc.test' })).status, 200);
  assert.equal(q(`SELECT assigned_to FROM orders WHERE id = ${w}`)[0].assigned_to, 'ed@jlc.test');
  assert.equal((await (await api('?assigned=me', { as: 'ed' })).json()).orders.length, 1);
  assert.equal((await act(w, 'adm', { action: 'assign', email: null })).status, 200);
  assert.equal(q(`SELECT assigned_to FROM orders WHERE id = ${w}`)[0].assigned_to, null);

  assert.equal((await act(w, 'ed', { action: 'note', body: 'x'.repeat(1001) })).status, 400);
  assert.equal((await act(w, 'ed', { action: 'note', body: 'Started layout' })).status, 200);
  const notes = q(`SELECT kind, note, visible FROM order_events WHERE order_id = ${w} AND kind = 'note'`);
  assert.deepEqual(notes.map((e) => ({ ...e })), [{ kind: 'note', note: 'Started layout', visible: 0 }]);
  assert.equal(q("SELECT * FROM audit_logs WHERE log_type = 'order'").length, 4, 'refund, assign, unassign, note');
  assert.equal((await act(w, 'adm', { action: 'bogus' })).status, 400);
});

test('payment-settings: save creates the settings row when it is missing (production had none)', async () => {
  db.exec.exec('DELETE FROM payment_settings');
  const res = await call(paymentSettings, '/api/admin/payment-settings', { as: 'boss', body: { gcashAccountName: 'JLC Solutions', gcashNumber: '09171234567', qrImage: dataUrl('png', PNG) } });
  assert.equal(res.status, 200);
  const rows = q('SELECT * FROM payment_settings');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'default');
  assert.equal(rows[0].gcash_account_name, 'JLC Solutions');
  assert.match(rows[0].qr_key, /^settings\/gcash-qr-\d+\.png$/);
  assert.equal(rows[0].deadline_hours, 48);
});

test('payment-settings: GET, save fields, SVG-as-PNG → 400, PNG → qr_key set and old object deleted', async () => {
  db.exec.exec("UPDATE payment_settings SET qr_key = 'settings/old.png'");
  r2.map.set('settings/old.png', { body: 'old', bytes: new Uint8Array([1]), httpMetadata: { contentType: 'image/png' } });
  const ps = (body) => call(paymentSettings, '/api/admin/payment-settings', { as: 'boss', body });

  const got = await (await call(paymentSettings, '/api/admin/payment-settings', { as: 'boss' })).json();
  assert.equal(got.deadlineHours, 48);

  const svg = dataUrl('png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
  assert.equal((await ps({ qrImage: svg })).status, 400);
  assert.equal(q('SELECT qr_key FROM payment_settings')[0].qr_key, 'settings/old.png');
  assert.equal((await ps({ deadlineHours: 0 })).status, 400);

  const res = await ps({ gcashAccountName: 'JLC Solutions', gcashNumber: '09171234567', instructions: 'Send exact amount.', deadlineHours: 24, qrImage: dataUrl('png', PNG) });
  assert.equal(res.status, 200);
  const [row] = q('SELECT * FROM payment_settings');
  assert.match(row.qr_key, /^settings\/gcash-qr-\d+\.png$/);
  assert.deepEqual([row.gcash_account_name, row.gcash_number, row.instructions, row.deadline_hours], ['JLC Solutions', '09171234567', 'Send exact amount.', 24]);
  assert.ok(r2.map.has(row.qr_key));
  assert.equal(r2.map.get(row.qr_key).httpMetadata.contentType, 'image/png');
  assert.equal(r2.map.has('settings/old.png'), false);

  // Text-only save keeps the QR
  assert.equal((await ps({ instructions: 'New text' })).status, 200);
  assert.equal(q('SELECT qr_key FROM payment_settings')[0].qr_key, row.qr_key);
});

test('createdAt from SQLite CURRENT_TIMESTAMP comes back as ISO UTC (ends in Z) in list and detail', async () => {
  const id = addOrder('payment_verification');
  assert.match(q(`SELECT created_at FROM orders WHERE id = ${id}`)[0].created_at, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/); // stored format unchanged
  const list = await (await api('?status=payment_verification', { as: 'boss' })).json();
  assert.match(list.orders.find((o) => o.id === id).createdAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const detail = await (await api(`/${id}`, { as: 'boss' })).json();
  assert.match(detail.order.createdAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
});

test('a JSON null body is a 400, not a 500', async () => {
  const id = addOrder('in_production');
  const headers = { Authorization: 'Bearer ' + await signAdminToken('adm@jlc.test', SECRET) };
  const res = await orders({ request: new Request(`https://shop.test/api/admin/orders/${id}`, { method: 'POST', body: 'null', headers }),
    env: { DB: db, PHOTOS: r2, JWT_SECRET: SECRET }, waitUntil(p) { background.push(p); } });
  assert.equal(res.status, 400);
});

test('money and payments only for payments.review: Editor list/detail have none, Administrator keeps them', async () => {
  const id = addOrder('in_production');
  db.exec.prepare("UPDATE payments SET status = 'confirmed', customer_reference = 'CUST-REF-9', admin_reference = 'ADM-REF-7', verified_by = 'adm@jlc.test' WHERE id = ?").run(addPayment(id));
  const edList = await (await api('', { as: 'ed' })).json();
  assert.equal(edList.orders.length, 1);
  assert.ok(!('amountCentavos' in edList.orders[0]));
  const edRes = await api(`/${id}`, { as: 'ed' });
  assert.equal(edRes.status, 200);
  const edText = await edRes.clone().text();
  const ed = await edRes.json();
  assert.ok(!('amountCentavos' in ed.order));
  assert.deepEqual(ed.payments, []);
  for (const leak of ['CUST-REF-9', 'ADM-REF-7', '99900']) assert.ok(!edText.includes(leak), leak);

  const admList = await (await api('', { as: 'adm' })).json();
  assert.equal(admList.orders[0].amountCentavos, 99900);
  const adm = await (await api(`/${id}`, { as: 'adm' })).json();
  assert.equal(adm.order.amountCentavos, 99900);
  assert.equal(adm.payments.length, 1);
  assert.deepEqual([adm.payments[0].amountCentavos, adm.payments[0].customerReference, adm.payments[0].adminReference, adm.payments[0].verifiedBy], [99900, 'CUST-REF-9', 'ADM-REF-7', 'adm@jlc.test']);
});

// Complimentary packages: Standard and Premium ready-made plus a custom package on the design
const PKGS = [
  { key: 'standard', name: 'Standard', priceCentavos: 99900, inclusions: [], kind: 'template' },
  { key: 'premium', name: 'Premium', priceCentavos: 149900, inclusions: [], kind: 'template', tier: 'premium' },
  { key: 'bespoke', name: 'Bespoke', priceCentavos: 500000, inclusions: [], kind: 'custom' },
];
const compOrder = (status) => {
  db.exec.prepare('UPDATE products_designs SET packages = ? WHERE id = 1').run(JSON.stringify(PKGS));
  const id = addOrder(status);
  db.exec.exec(`UPDATE orders SET package_key = 'standard', package_name = 'Standard', package_kind = 'template' WHERE id = ${id}`);
  return id;
};
const orderRow = (id) => q(`SELECT o.status, o.amount_centavos, o.package_key, o.package_name, i.tier, i.status AS inv FROM orders o JOIN invitations i ON i.id = o.product_id WHERE o.id = ${id}`)[0];

test('comp: Standard → Premium sets tier and package, keeps the amount, writes events and audit', async () => {
  const id = compOrder('in_production');
  const res = await act(id, 'adm', { action: 'comp', packageKey: 'premium', waive: false, reason: '  Loyal customer  ' });
  assert.equal(res.status, 200);
  assert.deepEqual({ ...orderRow(id) }, { status: 'in_production', amount_centavos: 99900, package_key: 'premium', package_name: 'Premium', tier: 'premium', inv: 'pending' });
  const ev = q(`SELECT actor, kind, note, visible FROM order_events WHERE order_id = ${id} AND kind = 'package' ORDER BY id`).map((e) => ({ ...e }));
  assert.equal(ev.length, 2);
  assert.deepEqual(ev[0], { actor: 'adm@jlc.test', kind: 'package', note: 'Complimentary package change: Standard → Premium. Reason: Loyal customer', visible: 0 });
  assert.equal(ev[1].visible, 1);
  assert.ok(!ev[1].note.includes('Loyal'), 'the customer line has no reason');
  const [log] = q("SELECT message FROM audit_logs WHERE log_type = 'order'");
  assert.match(log.message, /^adm@jlc\.test comp package premium on order JLC-.*: Loyal customer$/);
  const detail = await (await api(`/${id}`, { as: 'adm' })).json();
  assert.deepEqual(detail.compPackages.map((p) => [p.key, p.tier, p.kind]), [['standard', 'standard', 'template'], ['premium', 'premium', 'template'], ['bespoke', 'standard', 'custom']]);
  assert.equal(detail.order.packageKey, 'premium');
  assert.deepEqual((await (await api(`/${id}`, { as: 'ed' })).json()).compPackages, []);
});

test('comp: reason required, Editor 403, other-kind package, unknown package, refunded order, waive on a paid order', async () => {
  const id = compOrder('for_review');
  assert.equal((await act(id, 'adm', { action: 'comp', packageKey: 'premium' })).status, 400);
  assert.equal((await act(id, 'adm', { action: 'comp', packageKey: 'premium', reason: '   ' })).status, 400);
  assert.equal((await act(id, 'adm', { action: 'comp', packageKey: 'premium', reason: 'x'.repeat(301) })).status, 400);
  assert.equal((await act(id, 'ed', { action: 'comp', packageKey: 'premium', reason: 'gift' })).status, 403);
  assert.equal((await act(id, 'adm', { action: 'comp', packageKey: 'bespoke', reason: 'gift' })).status, 400, 'template → custom');
  assert.equal((await act(id, 'adm', { action: 'comp', packageKey: 'nope', reason: 'gift' })).status, 400);
  assert.equal((await act(id, 'adm', { action: 'comp', packageKey: 'premium', waive: true, reason: 'gift' })).status, 409, 'already paid');
  assert.equal(orderRow(id).package_key, 'standard');
  const r = compOrder('refunded');
  assert.equal((await act(r, 'adm', { action: 'comp', packageKey: 'premium', reason: 'gift' })).status, 409);
  assert.equal(orderRow(r).tier, 'standard');
  assert.equal(q("SELECT * FROM order_events WHERE kind = 'package'").length, 0);
  assert.equal(q("SELECT * FROM audit_logs WHERE log_type = 'order'").length, 0);
});

test('comp waive: an unpaid ready-made order becomes free and goes live with its tier; a waiting receipt is closed', async () => {
  const id = compOrder('pending_payment');
  q(`UPDATE orders SET promo_code = 'X', discount_centavos = 5000 WHERE id = ${id}`);
  const res = await act(id, 'adm', { action: 'comp', packageKey: 'premium', waive: true, reason: 'Promo winner' });
  assert.equal(q(`SELECT discount_centavos FROM orders WHERE id = ${id}`)[0].discount_centavos, 0, 'a free order shows no discount');
  assert.equal(res.status, 200);
  assert.deepEqual({ ...orderRow(id) }, { status: 'delivered', amount_centavos: 0, package_key: 'premium', package_name: 'Premium', tier: 'premium', inv: 'live' });
  assert.ok(q(`SELECT note FROM order_events WHERE order_id = ${id} AND kind = 'package'`).some((e) => /payment waived/.test(e.note)));
  assert.match(q("SELECT message FROM audit_logs WHERE log_type = 'order'")[0].message, /comp package premium \(waived\) on order JLC-.*: Promo winner/);
  assert.equal(background.length, 1, 'the delivered email');

  const v = compOrder('payment_verification');
  const pid = addPayment(v);
  assert.equal((await act(v, 'adm', { action: 'comp', packageKey: 'standard', waive: true, reason: 'Sorry for the wait' })).status, 200);
  assert.equal(orderRow(v).status, 'delivered');
  const p = q(`SELECT status, note, verified_by FROM payments WHERE id = ${pid}`)[0];
  assert.deepEqual([p.status, p.verified_by], ['rejected', 'adm@jlc.test']);
  assert.match(p.note, /waived/);
  assert.equal((await act(v, 'adm', { action: 'approve', paymentId: pid })).status, 409, 'a later approve does nothing');
});
