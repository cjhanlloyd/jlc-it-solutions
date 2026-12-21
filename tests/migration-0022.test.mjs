// Migration 0022: four new Promo Pages designs. Data only; safe to re-run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, applyMigration } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { validatePackages } = await bundle('shared/packages.ts');
const { promo } = await bundle('shared/occasions/promo.ts');
const M = 'migrations/0022_promo_templates.sql';
const WANT = {
  'flash-sale': { layout: 'flashsale', cta: 'claim', askDate: false },
  'menu-drop': { layout: 'menudrop', cta: 'shop', askDate: false },
  'book-a-slot': { layout: 'bookslot', cta: 'reserve', askDate: true },
  'the-reveal': { layout: 'reveal', cta: 'discover', askDate: false },
};
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('0022 adds four valid promo designs, twice over without duplicates', () => {
  const db = makeD1();
  applyMigration(db.exec, M);
  applyMigration(db.exec, M);
  const rows = db.exec.prepare("SELECT * FROM products_designs WHERE product_type = 'promo_page'").all().filter((r) => r.slug in WANT);
  assert.deepEqual(rows.map((r) => r.slug).sort(), Object.keys(WANT).sort());
  for (const r of rows) {
    const w = WANT[r.slug];
    assert.equal(r.layout_key, w.layout);
    assert.ok(promo.layouts.includes(r.layout_key), r.slug);
    assert.equal(r.active, 1);
    const v = validatePackages(JSON.parse(r.packages));
    assert.ok(v.ok, r.slug);
    assert.deepEqual(v.packages.map((p) => [p.key, p.priceCentavos, p.listPriceCentavos]), [['standard', 49900, undefined], ['premium', 99900, undefined]]);
    assert.equal(r.price_centavos, 49900);
    const d = promo.validateDetails(JSON.parse(r.sample_details));
    assert.ok(d.ok, `${r.slug}: ${d.error}`);
    assert.equal(d.details.cta, w.cta);
    assert.equal(d.details.askDate, w.askDate);
    assert.ok(d.details.eventDate > '2026-12-21', r.slug);
    const schemes = JSON.parse(r.color_schemes);
    assert.equal(schemes.length, 2);
    for (const s of schemes) assert.ok(ratio(s.text, s.background) >= 4.5, `${r.slug} ${s.name}`);
  }
});
