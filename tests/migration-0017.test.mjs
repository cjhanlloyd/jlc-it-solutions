// Migration 0017: new prices and longer time online on every template package. Data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, makeR2, applyMigration } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';
import { draftCheckout } from './helpers/checkout.mjs';

const { onRequest: pub } = await bundle('functions/api/invitations/[[path]].ts');
globalThis.fetch = async (url) => {
  if (String(url).includes('/turnstile/v0/siteverify')) return Response.json({ success: true });
  throw new Error('Unexpected fetch ' + url);
};
const M = 'migrations/0017_phase1_prices.sql';
const pk = (key, tier, price, online, extra = {}) => ({ key, name: key, priceCentavos: price, inclusions: ['RSVP', online], kind: 'template', tier, ...extra });

function setup() {
  const db = makeD1();
  for (const m of ['0009_new_designs', '0012_tier_prices', '0016_weddings_list_prices']) applyMigration(db.exec, `migrations/${m}.sql`);
  const put = (slug, packages) => db.exec.prepare(`INSERT INTO products_designs (product_type, slug, name, layout_key, price_centavos, color_schemes, preview_images, sample_details, active, sort_order, description, featured, packages)
    VALUES ('birthday_invitation', ?, ?, 'confetti', 1, '[{"name":"A"}]', '[]', '{}', 1, 99, '', 0, ?)`).run(slug, slug, JSON.stringify(packages));
  put('both', [pk('standard', 'standard', 49900, 'Online until 60 days after the event', { listPriceCentavos: 99900 }), pk('premium', 'premium', 99900, 'Online until 6 months after the event', { listPriceCentavos: 199900 })]);
  put('custom-mix', [pk('standard', 'standard', 49900, 'Online until 60 days after the event'), { key: 'custom', name: 'Custom', priceCentavos: 250000, inclusions: ['Online until 60 days after the event'], kind: 'custom' }]);
  put('no-tier', [{ key: 'old', name: 'Old', priceCentavos: 77700, inclusions: ['Online until 60 days after the event'], kind: 'template' }]);
  return db;
}
const pkgs = (db, slug) => JSON.parse(db.exec.prepare('SELECT packages FROM products_designs WHERE slug = ?').get(slug).packages);

test('0017 sets the new prices and time online, leaving custom and tierless packages alone, twice over', () => {
  const db = setup();
  const before = { custom: pkgs(db, 'custom-mix')[1], noTier: pkgs(db, 'no-tier') };
  applyMigration(db.exec, M);
  const snap = () => JSON.stringify(db.exec.prepare('SELECT * FROM products_designs ORDER BY id').all());
  const once = snap();
  applyMigration(db.exec, M);
  assert.equal(snap(), once);
  for (const r of db.exec.prepare('SELECT slug, packages, price_centavos FROM products_designs').all()) {
    const list = JSON.parse(r.packages);
    for (const p of list) {
      if (p.kind !== 'template' || !p.tier) continue;
      const premium = p.tier === 'premium';
      assert.deepEqual([p.priceCentavos, p.listPriceCentavos], premium ? [69900, 99900] : [29900, 49900], r.slug);
      assert.equal(p.inclusions.at(-1), premium ? 'Online until 12 months after the event' : 'Online until 6 months after the event', r.slug);
      assert.ok(!p.inclusions.some((s) => s.includes('60 days')));
    }
    const tpl = list.filter((p) => p.kind === 'template' && p.tier).map((p) => p.priceCentavos);
    if (tpl.length) assert.equal(r.price_centavos, Math.min(...tpl), r.slug);
  }
  assert.deepEqual(pkgs(db, 'custom-mix')[1], before.custom);
  assert.deepEqual(pkgs(db, 'no-tier'), before.noTier);
  assert.equal(db.exec.prepare("SELECT price_centavos FROM products_designs WHERE slug = 'no-tier'").get().price_centavos, 77700);
});

test('checkout of a Standard design charges 29900', async () => {
  const db = setup();
  applyMigration(db.exec, M);
  db.exec.exec("UPDATE payment_settings SET gcash_account_name = 'JLC', gcash_number = '09171234567', qr_key = 'settings/qr.png'");
  const r2 = makeR2();
  r2.map.set('settings/qr.png', { body: 'qr', bytes: new Uint8Array([1]), httpMetadata: { contentType: 'image/png' } });
  const body = { designSlug: 'garden-wedding', packageKey: 'standard', colorScheme: 'Sage Garden', email: 'a@example.com', name: 'Maria Cruz', phone: '0917', termsAccepted: true,
    turnstileToken: 'good-token', details: { partner1: 'Maria', partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } } };
  const res = await draftCheckout((path, b) => pub({ request: new Request('https://shop.test' + path, { method: 'POST', body: JSON.stringify(b) }),
    env: { DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 's', JWT_SECRET: 'j' }, waitUntil() {} }), body);
  assert.equal(res.status, 200);
  assert.equal(db.exec.prepare('SELECT amount_centavos FROM orders').get().amount_centavos, 29900);
});

test('0017 updates the FAQ answer only while it is the exact old text, and is a no-op on re-run', () => {
  const NEW = 'Standard invitations stay online until 6 months after your event, and Premium invitations until 12 months after.';
  const ans = (db) => db.exec.prepare("SELECT answer FROM faqs WHERE id = 'inv-5'").get().answer;
  const seed = (db, a) => db.exec.prepare("INSERT OR REPLACE INTO faqs (id, question, answer, category, sort_order) VALUES ('inv-5', 'How long does my invitation stay online?', ?, 'invitations', 5)").run(a);
  const db = setup();
  seed(db, 'Until 60 days after your event.');
  applyMigration(db.exec, M);
  assert.equal(ans(db), NEW);
  applyMigration(db.exec, M);
  assert.equal(ans(db), NEW);
  const db2 = setup();
  seed(db2, 'Until 90 days, said the owner.');
  applyMigration(db2.exec, M);
  assert.equal(ans(db2), 'Until 90 days, said the owner.');
});
