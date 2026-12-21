// Each design's opening scene: registered, within its time limit, renders real card text, and stays inside its size budget.
// Run: node --test tests/opening-scenes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const src = (f) => fileURLToPath(new URL(`../src/invitations/openings/${f}`, import.meta.url));
const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/opening-scenes', import.meta.url));
await build({
  entryPoints: [src('index.ts')], bundle: true, splitting: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external',
  outdir, outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const { SCENES, monogram } = await import(pathToFileURL(`${outdir}/index.mjs`).href);

const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
const card = { kicker: 'Together with their families', headline: 'Maria & Juan', subline: '', dateLine: 'Saturday, June 12, 2027', venueLine: '' };
// Spec cap is the total incl. the stage's 300 ms fade: 2200 on tap, 1800 on auto
const MODES = { classic: 1900, filipiniana: 1900, starlight: 1900, noel: 1500,
  garden: 1900, modern: 1900, portrait: 1900, editorial: 1900, minimal: 1900,
  monogram: 1900, artdeco: 1900, blush: 1900, confetti: 1900,
  pastel: 1900, golden: 1900, newyear: 1500, launch: 1500, spotlight: 1500, flashsale: 1500, menudrop: 1500, bookslot: 1500, reveal: 1500 };

for (const [key, cap] of Object.entries(MODES)) {
  test(`${key}: registered, within ${cap} ms, card text in the closed frame, under 6 KB gzipped`, async () => {
    assert.equal(typeof SCENES[key], 'function');
    const mod = await SCENES[key]();
    assert.equal(typeof mod.default, 'function');
    assert.ok(mod.ms > 0 && mod.ms <= cap, `ms ${mod.ms}`);
    const html = renderToStaticMarkup(createElement(mod.default, { card, scheme, style: {}, initials: monogram(card.headline), greeting: 'Tita Lorna', phase: 'closed' }));
    assert.ok(html.includes('Maria &amp; Juan'), 'headline');
    assert.ok(html.includes('Saturday, June 12, 2027'), 'date');
    assert.ok(!/<img(?![^>]*\balt=)/.test(html), 'img without alt');
    assert.ok(html.includes('data-phase="closed"'));
    const opening = renderToStaticMarkup(createElement(mod.default, { card, scheme, style: {}, initials: '', phase: 'opening' }));
    assert.ok(opening.includes('data-phase="opening"'));
    const size = gzipSync(Buffer.concat([readFileSync(src(`${key}.tsx`)), readFileSync(src(`${key}.css`))])).length;
    assert.ok(size < 6144, `${size} bytes gzipped`);
  });
}

test('classic seal: initials, or an ornament when there are none', async () => {
  const { default: Classic } = await SCENES.classic();
  const seal = (initials) => renderToStaticMarkup(createElement(Classic, { card, scheme, style: {}, initials, phase: 'closed' })).match(/op-cl-seal[^>]*>([^<]*)</)[1];
  assert.equal(seal('M&J'), 'M&amp;J');
  assert.equal(seal(''), '❦');
});

test('starlight always forms "18" and noel shows the business and greeting', async () => {
  const { default: Starlight } = await SCENES.starlight();
  const st = renderToStaticMarkup(createElement(Starlight, { card: { ...card, headline: 'Bea' }, scheme, style: {}, initials: 'B', phase: 'closed' }));
  assert.match(st, /<svg[^>]*op-st-18[^>]*>/);
  assert.ok(/<svg[^>]*op-st-18[^>]*>/.exec(st)[0].includes('aria-hidden="true"'), 'the 18 is decorative');
  assert.equal((st.match(/<line /g) ?? []).length, 14, 'every segment of the 1 and the 8');
  const { default: Noel } = await SCENES.noel();
  const nl = renderToStaticMarkup(createElement(Noel, { card: { ...card, kicker: "Aling Nena's Bakery", headline: 'Merry Christmas!' }, scheme, style: {}, initials: '', phase: 'closed' }));
  assert.ok(nl.includes('Aling Nena&#x27;s Bakery') && nl.includes('Merry Christmas!'));
});

test('short screens tighten the text and every scene shrinks its centrepiece; scene layers stay under Skip (z-index 3)', () => {
  assert.match(readFileSync(src('stage.css'), 'utf8'), /@media \(max-height: 640px\) \{\s*\.op-words \{/);
  for (const key of Object.keys(MODES)) {
    const css = readFileSync(src(`${key}.css`), 'utf8');
    assert.match(css, /@media \(max-height: 640px\)/, key);
    // Top-level scene layers only: classic's and noel's high z-indexes live inside their own stacking contexts
    for (const [, sel, z] of css.matchAll(/^\.([\w-]+(?: \.[\w-]+)?) \{[^}]*z-index: (\d+)/gm))
      if (!/^op-(cl|nl)-(body|rise|front|flap|seal|lid|rib|v|h|bow)$/.test(sel)) assert.ok(Number(z) < 3, `${key} .${sel} z-index ${z}`);
  }
  assert.match(readFileSync(src('noel.css'), 'utf8'), /\.op-nl-snow \{[^}]*pointer-events: none/);
});

const NEW = ['garden', 'modern', 'portrait', 'editorial', 'minimal', 'monogram', 'artdeco', 'blush', 'confetti', 'pastel', 'golden', 'newyear', 'launch', 'spotlight', 'flashsale', 'menudrop', 'bookslot', 'reveal'];
const html = async (key, props) => renderToStaticMarkup(createElement((await SCENES[key]()).default, { card, scheme, style: {}, initials: 'M&J', phase: 'closed', ...props }));

test('portrait: the cover photo, or a primary-colour block when there is none; minimal: initials, or an ornament', async () => {
  const withCover = await html('portrait', { cover: '/photo.jpg' });
  assert.match(withCover, /<img[^>]*src="\/photo.jpg"[^>]*alt=""/);
  const without = await html('portrait', {});
  assert.ok(!without.includes('<img') && without.includes('op-pt-block'), 'primary block');
  const ink = (initials) => html('minimal', { initials }).then((h) => h.match(/op-mn-mark[^>]*>([^<]*)</)[1]);
  assert.equal(await ink('M&J'), 'M&amp;J');
  assert.equal(await ink(''), '❦');
});

test('new scenes animate only transform and opacity', () => {
  for (const key of NEW) {
    const css = readFileSync(src(`${key}.css`), 'utf8');
    const props = [...css.matchAll(/transition: ([^;}]*)/g)].flatMap((m) => m[1].replace(/\([^)]*\)/g, '').split(',').map((t) => t.trim().split(/\s+/)[0]))
      .concat([...css.matchAll(/@keyframes[^{]*\{((?:[^{}]*\{[^}]*\})*)\s*\}/g)].flatMap((m) => [...m[1].matchAll(/([\w-]+)\s*:/g)].map((x) => x[1])));
    for (const p of props) assert.ok(['transform', 'opacity', 'none'].includes(p), `${key} animates ${p}`);
  }
});

test('new centrepieces end 16 px above the Open button (50% + 60px), tall and short', () => {
  const ART = { garden: 'op-gd-gate', modern: 'op-md-band', portrait: 'op-pt-card', editorial: 'op-ed-mag', minimal: 'op-mn-art',
    monogram: 'op-mo-art', artdeco: 'op-ad-art', blush: 'op-bl-art', confetti: 'op-cf-art',
    pastel: 'op-ps-art', golden: 'op-gd-art', newyear: 'op-ny-art', launch: 'op-ln-art', spotlight: 'op-sp-art', flashsale: 'op-fs-art', menudrop: 'op-mdp-art', bookslot: 'op-bk-art', reveal: 'op-rv-art' };
  const rule = (css, sel) => css.match(new RegExp(`\\.${sel} \\{([^}]*)\\}`, 'g')).map((r) => r.replace(/^[^{]*\{|\}$/g, ''));
  for (const [key, sel] of Object.entries(ART)) {
    const css = readFileSync(src(`${key}.css`), 'utf8');
    const [tall, short] = [css.split('@media (max-height: 640px)')[0], css.split('@media (max-height: 640px)')[1]];
    const bottom = (decl, base) => {
      const top = Number(decl.match(/top: calc\(50% - (\d+)px\)/)?.[1] ?? base.top);
      const h = Number(decl.match(/[^-]height: (\d+)px/)?.[1] ?? base.h);
      const k = Number(decl.match(/scale\(([\d.]+)\)/)?.[1] ?? 1);
      return { top, h, end: -top + h * k };
    };
    const t = bottom(rule(tall, sel)[0], {});
    assert.ok(t.end <= 44, `${key} tall ends ${t.end}px below centre`);
    const s = bottom(rule(short, sel)[0], t);
    assert.ok(s.end <= 44, `${key} short ends ${s.end}px below centre`);
  }
});

test('monogram: stamp letters unlace from the initials, or an ornament when there are none; the page is a folded sheet', async () => {
  const letters = (initials) => html('monogram', { initials }).then((h) => [...h.matchAll(/op-mo-l[ "][^>]*>([^<]*)</g)].map((m) => m[1]));
  assert.deepEqual(await letters('M&J'), ['M', '&amp;', 'J']);
  assert.deepEqual(await letters(''), ['❦']);
  const h = await html('monogram', {});
  assert.ok(h.includes('op-mo-stamp') && h.includes('op-mo-pt') && h.includes('op-mo-pb'), 'stamp and two page folds');
  assert.match(readFileSync(src('monogram.css'), 'utf8'), /@keyframes op-mo-press/);
});

test('artdeco: two doors and a sunburst fan', async () => {
  const h = await html('artdeco', {});
  assert.equal((h.match(/op-ad-door/g) ?? []).length, 2);
  assert.ok(h.includes('op-ad-fan'));
  const css = readFileSync(src('artdeco.css'), 'utf8');
  assert.match(css, /\.op-ad-art \{[^}]*perspective:/, 'the container gives the doors depth');
  assert.match(css, /\.op-ad-l \{[^}]*transform-origin: left/);
  assert.match(css, /\.op-ad-r \{[^}]*transform-origin: right/);
  assert.match(css, /op-ad-l \{[^}]*rotateY\(/, "doors swing on a hinge, unlike garden's sliding gate");
});

test('blush: eight petals, and the name copy is decorative and hidden until the rose opens (the original text fades then)', async () => {
  const h = await html('blush', {});
  assert.equal((h.match(/<i class="op-bl-petal"/g) ?? []).length, 8);
  assert.match(h, /<p class="op-bl-name" aria-hidden="true">Maria &amp; Juan<\/p>/);
  assert.match(h, /op-words op-fade/);
  const css = readFileSync(src('blush.css'), 'utf8');
  assert.match(css, /\.op-bl-name \{[^}]*opacity: 0/);
  assert.match(css, /prefers-reduced-motion: no-preference\) \{[^@]*\[data-phase="opening"\] \.op-bl-name \{ opacity: 1/);
});

test('confetti: a popper and enough pieces to settle round the headline', async () => {
  const h = await html('confetti', {});
  assert.ok(h.includes('op-cf-popper'));
  assert.ok((h.match(/op-cf-pc"/g) ?? []).length >= 14);
});

test('pastel: three balloons carry the cover photo, or a primary-colour block when there is none', async () => {
  const h = await html('pastel', { cover: '/photo.jpg' });
  assert.match(h, /<img[^>]*src="\/photo.jpg"[^>]*alt=""/);
  assert.equal((h.match(/<i class="op-ps-b"/g) ?? []).length, 3);
  const without = await html('pastel', {});
  assert.ok(!without.includes('<img') && without.includes('op-ps-block'), 'primary block');
});

test('golden: the medallion shows the age when given, a star when not', async () => {
  const med = (age) => html('golden', { age }).then((h) => h.match(/op-gd-mark[^>]*>([^<]*)</)[1]);
  assert.equal(await med(18), '18');
  assert.equal(await med(undefined), '★');
  assert.equal(await med(0), '0');
});

test('promo scenes: a 3-2-1 countdown, a ribbon cut in two, and a spotlight that lands on the name', async () => {
  const ny = await html('newyear', {});
  assert.deepEqual([...ny.matchAll(/op-ny-n"[^>]*>([^<]*)</g)].map((m) => m[1]), ['3', '2', '1']);
  assert.ok((ny.match(/op-ny-sp"/g) ?? []).length >= 12, 'sparks');
  const ln = await html('launch', {});
  assert.ok(ln.includes('op-ln-l') && ln.includes('op-ln-r'), 'two ribbon halves');
  const sp = await html('spotlight', {});
  assert.ok(sp.includes('op-sp-beam') && sp.includes('op-sp-art'));
});

test('an animation that fills backwards starts from a hidden frame (no sparks showing during their delay)', () => {
  for (const key of NEW) {
    const css = readFileSync(src(`${key}.css`), 'utf8');
    for (const [, name] of css.matchAll(/animation: ([\w-]+) [^;}]*\b(?:both|backwards)\b/g)) {
      const first = css.match(new RegExp(`@keyframes ${name} \\{\\s*(?:0%|from) \\{([^}]*)\\}`))[1];
      assert.match(first, /opacity: 0\b/, `${key} ${name} starts visible`);
    }
  }
  assert.doesNotMatch(readFileSync(src('newyear.css'), 'utf8'), /op-ny-burst[^;}]*\b(?:both|backwards)\b/);
});
