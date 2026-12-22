// Migration 0016: original prices on every template package, and five new active wedding designs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, makeR2, applyMigration } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';
import { draftCheckout } from './helpers/checkout.mjs';

const { validateDesign } = await bundle('server/designs.ts');
const { onRequest: pub } = await bundle('functions/api/invitations/[[path]].ts');
globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) return Response.json({ success: true });
  throw new Error('Unexpected fetch ' + url);
};
const NEW = { 'garden-wedding': ['garden', 'standard', 49900], 'modern-wedding': ['modern', 'standard', 49900], 'monogram-wedding': ['monogram', 'standard', 49900],
  'art-deco-wedding': ['artdeco', 'premium', 99900], 'filipiniana-wedding': ['filipiniana', 'premium', 99900] };
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const pk = (key, price, extra = {}) => ({ key, name: key, priceCentavos: price, inclusions: ['x'], kind: 'template', tier: 'standard', ...extra });

function setup() {
  const db = makeD1();
  applyMigration(db.exec, 'migrations/0009_new_designs.sql');
  applyMigration(db.exec, 'migrations/0012_tier_prices.sql');
  const put = (slug, packages) => db.exec.prepare(`INSERT INTO products_designs (product_type, slug, name, layout_key, price_centavos, color_schemes, preview_images, sample_details, active, sort_order, description, featured, packages)
    VALUES ('birthday_invitation', ?, ?, 'confetti', 49900, '[{"name":"A"}]', '[]', '{}', 1, 99, '', 0, ?)`).run(slug, slug, JSON.stringify(packages));
  put('has-list', [pk('standard', 49900, { listPriceCentavos: 79900 })]);
  put('mixed', [pk('standard', 49900), { key: 'custom', name: 'Custom', priceCentavos: 250000, inclusions: ['y'], kind: 'custom' }]);
  return db;
}
const pkgs = (db, slug) => JSON.parse(db.exec.prepare('SELECT packages FROM products_designs WHERE slug = ?').get(slug).packages);

test('0016 doubles template prices into list prices, leaving existing and custom ones alone, idempotently', () => {
  const db = setup();
  applyMigration(db.exec, 'migrations/0016_weddings_list_prices.sql');
  const rows = db.exec.prepare('SELECT slug, packages FROM products_designs').all();
  for (const r of rows) for (const p of JSON.parse(r.packages)) {
    if (p.kind === 'template' && r.slug !== 'has-list') assert.equal(p.listPriceCentavos, p.priceCentavos * 2 + 100, r.slug);
  }
  assert.ok(rows.filter((r) => r.slug === 'wedding' || r.slug === 'portrait-wedding').length >= 1);
  assert.equal(pkgs(db, 'has-list')[0].listPriceCentavos, 79900);
  const mixed = pkgs(db, 'mixed');
  assert.equal(mixed[0].listPriceCentavos, 99900);
  assert.deepEqual(mixed[1], { key: 'custom', name: 'Custom', priceCentavos: 250000, inclusions: ['y'], kind: 'custom' });
  const snap = JSON.stringify(db.exec.prepare('SELECT * FROM products_designs ORDER BY id').all());
  applyMigration(db.exec, 'migrations/0016_weddings_list_prices.sql');
  assert.equal(JSON.stringify(db.exec.prepare('SELECT * FROM products_designs ORDER BY id').all()), snap);
});

test('0016 adds five valid, active wedding designs with the right tier and prices', async () => {
  const db = setup();
  const maxBefore = db.exec.prepare('SELECT MAX(sort_order) m FROM products_designs WHERE product_type = ?').get('wedding_invitation').m;
  applyMigration(db.exec, 'migrations/0016_weddings_list_prices.sql');
  for (const [slug, [layout, tier, price]] of Object.entries(NEW)) {
    const r = db.exec.prepare('SELECT * FROM products_designs WHERE slug = ?').get(slug);
    assert.equal(r.active, 1);
    assert.equal(r.featured, 0);
    assert.equal(r.product_type, 'wedding_invitation');
    assert.equal(r.layout_key, layout);
    assert.ok(r.sort_order > maxBefore);
    assert.ok(r.description.length > 0 && r.description.length < 300);
    const schemes = JSON.parse(r.color_schemes);
    assert.ok(schemes.length >= 2 && schemes.length <= 3);
    for (const s of schemes) assert.ok(ratio(s.text, s.background) >= 4.5, `${slug} ${s.name}`);
    const packages = JSON.parse(r.packages);
    assert.equal(packages.length, 1);
    assert.deepEqual([packages[0].kind, packages[0].tier, packages[0].key, packages[0].priceCentavos, packages[0].listPriceCentavos], ['template', tier, tier, price, price * 2 + 100]);
    assert.equal(r.price_centavos, price);
    const v = validateDesign({ slug, name: r.name, productType: r.product_type, layoutKey: r.layout_key, colorSchemes: schemes, previewImages: [], description: r.description,
      sampleDetails: JSON.parse(r.sample_details), packages, active: true });
    assert.equal(v.ok, true, `${slug}: ${v.error}`);
  }
  const before = db.exec.prepare('SELECT COUNT(*) c FROM products_designs').get().c;
  applyMigration(db.exec, 'migrations/0016_weddings_list_prices.sql');
  assert.equal(db.exec.prepare('SELECT COUNT(*) c FROM products_designs').get().c, before);

  const res = await pub({ request: new Request('https://shop.test/api/invitations/designs'), env: { DB: db }, waitUntil() {} });
  const designs = (await res.json()).designs;
  for (const [slug, [, , price]] of Object.entries(NEW)) {
    const d = designs.find((x) => x.slug === slug);
    assert.ok(d, slug);
    assert.equal(d.packages[0].priceCentavos, price);
    assert.equal(d.packages[0].listPriceCentavos, price * 2 + 100);
  }
});

test('checkout of a new design charges the price, not the original price', async () => {
  const db = setup();
  applyMigration(db.exec, 'migrations/0016_weddings_list_prices.sql');
  db.exec.exec("UPDATE payment_settings SET gcash_account_name = 'JLC', gcash_number = '09171234567', qr_key = 'settings/qr.png'");
  const r2 = makeR2();
  r2.map.set('settings/qr.png', { body: 'qr', bytes: new Uint8Array([1]), httpMetadata: { contentType: 'image/png' } });
  const name = db.exec.prepare("SELECT color_schemes FROM products_designs WHERE slug = 'art-deco-wedding'").get().color_schemes;
  const body = { designSlug: 'art-deco-wedding', packageKey: 'premium', colorScheme: JSON.parse(name)[0].name, email: 'a@example.com', name: 'Maria Cruz', phone: '0917', termsAccepted: true,
    turnstileToken: 'good-token', details: { partner1: 'Maria', partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } } };
  const res = await draftCheckout((path, b) => pub({ request: new Request('https://shop.test' + path, { method: 'POST', body: JSON.stringify(b) }),
    env: { DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 's', JWT_SECRET: 'j' }, waitUntil() {} }), body);
  assert.equal(res.status, 200);
  assert.equal(db.exec.prepare('SELECT amount_centavos FROM orders').get().amount_centavos, 99900);
});
