// Promo Page designs: per-design samples, and every layout against awkward content.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { PROMO_SAMPLES, SAMPLE_ITEMS, sampleItemsFor } from '../shared/promo-samples.ts';
import { PROMO_CTAS } from '../shared/occasions/promo.ts';
import { sampleStyle } from '../shared/invitation-style.ts';

globalThis.window = { location: { hostname: 'localhost' } }; // turnstile.ts reads it when loaded
const LAYOUTS = { noel: 'Noel', newyear: 'NewYear', launch: 'Launch', spotlight: 'Spotlight', flashsale: 'FlashSale', menudrop: 'MenuDrop', bookslot: 'BookSlot', reveal: 'Reveal' };
const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/promo-layouts', import.meta.url));
const src = (p) => fileURLToPath(new URL(`../src/${p}`, import.meta.url));
await build({
  entryPoints: [...Object.values(LAYOUTS).map((n) => src(`invitations/layouts/${n}.tsx`)), src('promo/Shop.tsx'), src('site/DesignCard.tsx')],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir, outbase: src(''), outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const load = (p) => import(pathToFileURL(`${outdir}/${p}.mjs`).href);
const ShopModule = await load('promo/Shop');
const Shop = ShopModule.default, { SHOP_VIEW } = ShopModule;
const { promoSampleView } = await load('site/DesignCard');
const L = Object.fromEntries(await Promise.all(Object.entries(LAYOUTS).map(async ([k, n]) => [k, (await load(`invitations/layouts/${n}`)).default])));

const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
const D = { businessName: 'Casa Bonita', headline: 'Merry Christmas', eventDate: '2099-12-25', cta: 'order', fulfilment: ['delivery', 'pickup'], askDate: false, message: 'Thank you for a wonderful year.' };
const items = (n, over = {}) => Array.from({ length: n }, (_, i) => ({ ...SAMPLE_ITEMS[i % 6], id: i + 1, name: `Product ${i + 1}`, ...over }));
const render = (key, { details = {}, products = items(4), photos = [] } = {}) => {
  const d = { ...D, ...details };
  const rsvpSlot = createElement(Shop, { slug: 'preview', items: products, details: d, orderingOpen: !d.ended, hasPromoCode: false, preview: true, view: SHOP_VIEW[key] });
  return renderToStaticMarkup(createElement(L[key], { details: d, scheme, photos, style: sampleStyle(photos.length), rsvpSlot }));
};

test('every promo layout has a sample with a logo, a cover and 4–6 products with photos, and the files exist', () => {
  for (const key of Object.keys(LAYOUTS)) {
    const s = PROMO_SAMPLES[key];
    assert.ok(s, key);
    assert.ok(s.items.length >= 4 && s.items.length <= 6, `${key}: ${s.items.length} items`);
    assert.deepEqual(s.items.map((i) => i.id), s.items.map((_, n) => n + 1), key);
    for (const path of [s.logo, s.cover, ...s.items.map((i) => i.photo)]) assert.ok(path && existsSync('public' + path), `${key}: ${path}`);
  }
  assert.ok(PROMO_SAMPLES.flashsale.items.some((i) => i.tag === 'limited'));
  assert.ok(PROMO_SAMPLES.bookslot.items.every((i) => i.mode === 'reserve'));
});

test('sampleItemsFor falls back to the generic samples for other layouts', () => {
  assert.equal(sampleItemsFor('classic'), SAMPLE_ITEMS);
  assert.equal(sampleItemsFor('noel'), PROMO_SAMPLES.noel.items);
});

test('Shop preview shows the products it is given', () => {
  const html = renderToStaticMarkup(createElement(Shop, { slug: 'preview', items: PROMO_SAMPLES.noel.items, details: D, orderingOpen: true, hasPromoCode: false, preview: true }));
  assert.ok(html.includes(PROMO_SAMPLES.noel.items[0].name));
  assert.ok(!html.includes('Signature gift box'));
});

test('a promo design page gets the sample logo, cover and products; other designs are unchanged', () => {
  const design = { productType: 'promo_page', layoutKey: 'noel', sampleDetails: D, samplePhotos: [] };
  const view = promoSampleView(design);
  assert.equal(view.details.logo, PROMO_SAMPLES.noel.logo);
  assert.deepEqual(view.photos, [PROMO_SAMPLES.noel.cover]);
  assert.equal(view.style.cover.photo, 0);
  assert.ok(renderToStaticMarkup(view.rsvpSlot).includes(PROMO_SAMPLES.noel.items[0].name));
  assert.deepEqual(promoSampleView({ ...design, samplePhotos: ['/a.jpg'] }).photos, ['/a.jpg']);
  const other = promoSampleView({ productType: 'wedding_invitation', layoutKey: 'classic', sampleDetails: {} });
  assert.deepEqual([other.photos, other.style, other.rsvpSlot, other.details.logo], [[], {}, undefined, undefined]);
});

test("the editor's design thumbnails leave out the sample logo and cover", () => {
  const view = promoSampleView({ productType: 'promo_page', layoutKey: 'noel', sampleDetails: D, samplePhotos: [] }, false);
  assert.deepEqual([view.details.logo, view.photos, view.style], [undefined, [], {}]);
  assert.match(readFileSync(src('invitations/studio/DesignTab.tsx'), 'utf8'), /<LivePreview design=\{d\} business=\{false\}/);
});

const CASES = {
  bare: { details: { message: undefined } },
  long: { details: { headline: 'A very long promo headline that keeps going '.repeat(3).slice(0, 90), businessName: 'B'.repeat(60) } },
  'one product': { products: items(1) },
  'twelve products': { products: items(12) },
  'sold out': { products: items(4, { availability: 'soldout' }) },
  ended: { details: { ended: true } },
  'ended, contact CTA': { details: { ended: true, cta: 'contact' } },
  ...Object.fromEntries(PROMO_CTAS.map((cta) => [`CTA ${cta}`, { details: { cta } }])),
};
for (const [key, name] of Object.entries(LAYOUTS)) {
  for (const [label, c] of Object.entries(CASES)) {
    test(`${name}: ${label} renders`, () => {
      const html = render(key, c);
      const d = { ...D, ...c.details };
      assert.ok(html.includes(d.headline), 'headline');
      const talk = d.cta === 'inquire' || d.cta === 'contact';
      assert.equal(/<a [^>]*\bpr-cta\b/.test(html), !d.ended || talk, 'CTA link');
      if (d.ended) assert.ok(!/class="[^"]*-ticker\b|data-urgent/.test(html), 'no urgency once ended');
    });
  }
}

for (const [key, name] of Object.entries(LAYOUTS)) {
  test(`${name}: its own sample logo, cover and products render`, () => {
    const s = PROMO_SAMPLES[key];
    const html = render(key, { details: { logo: s.logo }, photos: [s.cover], products: s.items });
    // The Reveal shows the logo only in place of a missing cover; a list view has no product photos.
    const paths = [s.cover, key !== 'reveal' && s.logo, SHOP_VIEW[key] !== 'list' && s.items[0].photo].filter(Boolean);
    for (const path of paths) assert.ok(html.includes(path), path);
  });
}

// A design's own CSS block: from its "/* Name:" comment to the next line-start "/* Name:" (comments inside a block have no colon).
const cssBlock = (name) => {
  const css = readFileSync(src('invitations/invitations.css'), 'utf8');
  const start = css.indexOf(`/* ${name}:`);
  assert.ok(start >= 0, `${name} CSS block`);
  const end = css.slice(start + 1).search(/\n\/\* [A-Z][\w ]*:/);
  return css.slice(start, end < 0 ? undefined : start + 1 + end);
};
// Every selector with an animation is named again in the block's reduced-motion rule.
const assertMotionStops = (block) => {
  const reduce = block.slice(block.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.ok(reduce.length < block.length, 'has a reduced-motion rule');
  const animated = [...block.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^}]*\banimation\s*:/g)].map((m) => m[1].trim()).filter((sel) => !sel.startsWith('@'));
  assert.ok(animated.length > 0, 'has motion');
  for (const sel of animated) for (const one of sel.split(',')) assert.ok(reduce.includes(one.trim()), `${one.trim()} stops under reduced motion`);
};

test('Noel: a hanging ornament garland and falling snow, decorative only; gift-tag countdown and ribboned cards', () => {
  const html = render('noel');
  for (const cls of ['nl-ornaments', 'nl-snow']) assert.match(html, new RegExp(`<div class="${cls}" aria-hidden="true"`), cls);
  const flakes = html.split('nl-snow')[1].split('</div>')[0].match(/<i/g) ?? [];
  assert.ok(flakes.length > 0 && flakes.length <= 24, `${flakes.length} flakes`);
  const block = cssBlock('Noel');
  assert.match(block, /\.nl \.cd-unit/);
  assert.match(block, /\.nl \.pr-card::before/);
  assert.match(block, /pointer-events: none/);
  assertMotionStops(block);
});

test('NewYear: fireworks, gold confetti and a midnight clock, decorative only; a flip-clock countdown; motion stops under reduced motion', () => {
  const html = render('newyear');
  for (const cls of ['ny-sky', 'ny-fireworks', 'ny-confetti']) assert.match(html, new RegExp(`<div class="${cls}" aria-hidden="true"`), cls);
  for (const cls of ['ny-fireworks', 'ny-confetti']) {
    const n = (html.split(cls)[1].split('</div>')[0].match(/<i/g) ?? []).length;
    assert.ok(n > 0 && n <= 16, `${cls}: ${n}`);
  }
  assert.match(html, /class="cd-num"/);
  assert.match(render('newyear', { details: { ended: true } }), /<main class="inv pr ny ny-over"/, 'marked once ordering closes');
  const block = cssBlock('NewYear');
  assert.match(block, /\.ny-over \.pr-countdown \{ display: none; \}/, 'no flip clock once ordering closes');
  assert.match(block, /\.ny \.cd-num/);
  assert.match(block, /pointer-events: none/);
  assertMotionStops(block);
  const reduce = block.slice(block.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduce, /\.ny-confetti \{ display: none; \}/);
  // fireworks stay as static blooms; the clock hand and the flip tiles stand still
  assert.match(reduce, /\.ny-fireworks i, \.ny-confetti i, \.ny-confetti i::after, \.ny-sky::after, \.ny \.cd-num \{ animation: none; \}/);
});

test('FlashSale: a moving ticker (gone once ended), a giant "Flash sale" that keeps the deal a surprise, an urgency countdown, and "almost gone" only on Limited products', () => {
  const html = render('flashsale', { details: { bestDeal: { name: 'Hoodie', percentOff: 35 } }, products: [...items(1, { tag: 'limited' }), ...items(2).slice(1)] });
  assert.match(html, /<div class="fs-ticker" aria-hidden="true"/);
  const runs = (html.split('fs-ticker-run')[1].split('</div>')[0].match(/<span/g) ?? []).length;
  assert.ok(runs > 0 && runs <= 16, `${runs} ticker items`);
  assert.match(html, /<p class="fs-big" aria-hidden="true">Flash sale<\/p>/);
  assert.equal(html.split('35%').length - 1, 1, 'the deal shows only inside the scratch card');
  assert.equal((html.match(/\bfs-low\b/g) ?? []).length, 1, 'only the Limited product');
  const ended = render('flashsale', { details: { ended: true, bestDeal: { name: 'Hoodie', percentOff: 35 } } });
  assert.match(ended, /<main class="inv pr fs fs-over"/);
  assert.match(ended, /<p class="fs-big" aria-hidden="true">Sale ended<\/p>/);
  const view = promoSampleView({ productType: 'promo_page', layoutKey: 'flashsale', sampleDetails: D, samplePhotos: [] });
  assert.ok(view.details.bestDeal?.percentOff > 0, 'the design page sample has a deal to show');
  const block = cssBlock('Flash Sale');
  for (const sel of ['.fs .fs-low', '.fs .pr-countdown .cd-num', '.fs-over .pr-countdown', '.fs .pr-cta:hover', '.fs :focus-visible']) assert.ok(block.includes(sel), sel);
  assert.match(block, /pointer-events: none/);
  assertMotionStops(block);
  const reduce = block.slice(block.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduce, /\{ animation: none; \}/);
  for (const sel of ['.fs-ticker-run', '.fs .fs-low::after']) assert.ok(reduce.includes(sel), `${sel} stops`);
});
