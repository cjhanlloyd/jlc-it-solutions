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
const MODES = { classic: 1900, filipiniana: 1900, starlight: 1900, noel: 1500 };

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
