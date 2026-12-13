// Task 3 consolidations: homepage social-proof merge, Manila admin dates, overview order id, sale percent floor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { socialProof } = await import('../src/site/social-proof.ts');
const { fmtDate, fmtManila } = await bundle('src/admin/api.ts');
const { saleOf, fromList } = await import('../shared/packages.ts');
const { onRequest } = await bundle('functions/api/admin/invitations/[[path]].ts');
const { signAdminToken } = await bundle('server/crypto.ts');

test('socialProof: reviews first, then testimonials, capped at 6; empty when both empty', () => {
  const r = (n) => ({ displayName: `R${n}`, rating: 5, body: 'b', date: '2026-01-01' });
  const t = (n) => ({ quote: 'q', name: `T${n}`, occasion: 'o', photoUrl: null });
  assert.deepEqual(socialProof([], []), []);
  const out = socialProof([r(1), r(2)], [t(1), t(2), t(3), t(4), t(5)]);
  assert.equal(out.length, 6);
  assert.deepEqual(out.map((x) => x.kind), ['review', 'review', 'testimonial', 'testimonial', 'testimonial', 'testimonial']);
  assert.equal(socialProof([], [t(1)])[0].kind, 'testimonial');
});

test('socialProof: testimonials keep their place once there are many reviews', () => {
  const r = (n) => ({ displayName: `R${n}`, rating: 5, body: 'b', date: '2026-01-01' });
  const t = (n) => ({ quote: 'q', name: `T${n}`, occasion: 'o', photoUrl: null });
  const many = Array.from({ length: 10 }, (_, i) => r(i));
  const kinds = (out) => out.map((x) => x.kind).join(',');
  assert.equal(kinds(socialProof(many, [t(1), t(2), t(3), t(4)])), 'review,review,review,testimonial,testimonial,testimonial');
  assert.equal(kinds(socialProof(many, [t(1)])), 'review,review,review,review,review,testimonial');
  assert.equal(kinds(socialProof(many, [])), 'review,review,review,review,review,review');
});

test('fmtDate and fmtManila show a UTC instant in Manila time (UTC+8), and a dash when empty', () => {
  const iso = '2026-03-01T20:30:00Z'; // 1 Mar 20:30 UTC is 2 Mar 04:30 in Manila
  for (const f of [fmtDate, fmtManila]) {
    const s = f(iso);
    assert.match(s, /Mar 2, 2026/);
    assert.match(s, /4:30/);
  }
  assert.equal(fmtDate(null), '—');
});

test('saleOf hides a sale under 1% off (the badge and the admin struck price agree)', () => {
  assert.equal(saleOf({ priceCentavos: 100000, listPriceCentavos: 100100 }), null);
  assert.equal(fromList([{ key: 'a', name: 'a', kind: 'template', priceCentavos: 100000, listPriceCentavos: 100100, inclusions: [] }]), null);
});

test('admin invitations overview returns each invitation\'s order id (null when none)', async () => {
  const db = makeD1();
  db.exec.prepare("INSERT INTO admins (email, fullName, role, status, verified, createdAt) VALUES ('adm@jlc.test', 'adm', 'Administrator', 'Active', 1, 't')").run();
  const d = db.exec.prepare("INSERT INTO products_designs (product_type, slug, name, layout_key, price_centavos, color_schemes, preview_images, sample_details, active, sort_order) VALUES ('wedding_invitation', 'g', 'G', 'garden', 1, '[]', '[]', '{}', 1, 1)").run();
  const inv = (slug) => Number(db.exec.prepare("INSERT INTO invitations (design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash) VALUES (?, ?, '{}', '{}', '[]', 'live', '2099-06-01', ?)").run(Number(d.lastInsertRowid), slug, slug).lastInsertRowid);
  const a = inv('a'); const b = inv('b');
  const o = db.exec.prepare("INSERT INTO orders (product_id, customer_email, amount_centavos, status) VALUES (?, 'c@x.com', 100, 'paid')").run(a);
  const token = await signAdminToken('adm@jlc.test', 's');
  const res = await onRequest({ request: new Request('https://shop.test/api/admin/invitations/overview', { headers: { Authorization: 'Bearer ' + token } }), env: { DB: db, PHOTOS: { list: async () => ({ objects: [] }), delete: async () => {} }, JWT_SECRET: 's' }, waitUntil() {} });
  assert.equal(res.status, 200);
  const { invitations } = await res.json();
  assert.equal(invitations.find((i) => i.id === a).orderId, Number(o.lastInsertRowid));
  assert.equal(invitations.find((i) => i.id === b).orderId, null);
});

test('shared peso: whole pesos have no decimals, any centavos show two', async () => {
  const { peso } = await import('../src/invitations/event-view.ts');
  assert.deepEqual([49900, 49950, 1250, 4990].map(peso), ['₱499', '₱499.50', '₱12.50', '₱49.90']);
});
