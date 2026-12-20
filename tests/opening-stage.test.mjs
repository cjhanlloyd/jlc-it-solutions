// The opening stage: timing plan, scene fallback, static render and who fires onOpen/onDone. Run: node --test tests/opening-stage.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/opening-stage', import.meta.url));
await build({
  entryPoints: [fileURLToPath(new URL('../src/invitations/openings/Stage.tsx', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir, outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const { default: OpeningStage, Fallback, openingPlan, loadScene, openingControl } = await import(pathToFileURL(`${outdir}/Stage.mjs`).href);

const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
const card = { kicker: 'Together with their families', headline: 'Maria & Juan', subline: '', dateLine: 'Saturday, June 12, 2027', venueLine: '' };

test('openingPlan: tap waits, auto does not; reduced motion rests; scene length clamped per mode', () => {
  assert.deepEqual(openingPlan({ mode: 'tap', reducedMotion: false, sceneMs: 900 }), { waitForTap: true, playMs: 900, capMs: 4000, fadeMs: 300 });
  assert.deepEqual(openingPlan({ mode: 'auto', reducedMotion: false, sceneMs: 900 }), { waitForTap: false, playMs: 900, capMs: 4000, fadeMs: 300 });
  assert.deepEqual(openingPlan({ mode: 'tap', reducedMotion: true, sceneMs: 900 }), { waitForTap: true, playMs: 0, capMs: 4000, fadeMs: 200 });
  assert.equal(openingPlan({ mode: 'tap', reducedMotion: false, sceneMs: 5000 }).playMs, 2200);
  assert.equal(openingPlan({ mode: 'auto', reducedMotion: false, sceneMs: 5000 }).playMs, 1800);
});

test('a layout with no scene, a rejected import or a module without a component resolves to the still text fallback, never the old opening', async () => {
  assert.equal((await loadScene('classic', {})).default, Fallback);
  assert.equal((await loadScene('classic', { classic: () => Promise.reject(new Error('chunk failed')) })).default, Fallback);
  assert.equal((await loadScene('classic', { classic: () => { throw new Error('sync'); } })).default, Fallback);
  assert.equal((await loadScene('classic', { classic: async () => ({}) })).default, Fallback);
  const Scene = () => null;
  assert.equal((await loadScene('classic', { classic: async () => ({ default: Scene, ms: 1200 }) })).default, Scene);
  const html = renderToStaticMarkup(createElement(Fallback, { card, scheme, style: {}, initials: 'M&J', greeting: 'Tita Lorna', phase: 'closed' }));
  assert.ok(html.includes('op-words') && html.includes('Maria &amp; Juan') && html.includes('Dear Tita Lorna,'));
  assert.doesNotMatch(html, /intro-cover|intro-panel|intro-seal/);
});

const stage = (over = {}) => createElement(OpeningStage, { layoutKey: 'classic', card, scheme, style: {}, greeting: 'Tita Lorna', mode: 'tap', onOpen() {}, onDone() {}, ...over });

test('while the design\'s scene loads the stage is a plain backdrop with Skip: no old opening, no Open button yet', () => {
  const html = renderToStaticMarkup(stage());
  for (const s of ['role="dialog"', 'aria-modal="true"', 'aria-label="Maria &amp; Juan"', '>Skip</button>']) assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /intro-cover|intro-panel|intro-seal|Open invitation/);
  const auto = renderToStaticMarkup(stage({ mode: 'auto', greeting: undefined }));
  assert.ok(auto.includes('>Skip</button>') && !auto.includes('Open invitation'));
});

test('the old opening is gone: no Default scene file and none of its styles; the stage paints the design background', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  assert.equal(existsSync(new URL('../src/invitations/openings/Default.tsx', import.meta.url)), false);
  const css = readFileSync(new URL('../src/invitations/openings/stage.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.intro-cover|\.intro-panel|\.intro-top|\.intro-bottom|\.intro-seal|\.is-opening/);
  assert.match(css, /\.inv\.opening-stage \{[^}]*background: var\(--bg\)/);
});

test('onOpen (music) fires once on the opening tap in tap mode, never in auto; Skip ends at once and onDone fires once', () => {
  const calls = [];
  const c = openingControl('tap', () => calls.push('open'), () => calls.push('done'), () => calls.push('play'));
  c.open(); c.open();
  assert.deepEqual(calls, ['open', 'play']);
  c.skip(); c.finish(); c.skip();
  assert.deepEqual(calls, ['open', 'play', 'done']);

  const a = [];
  const auto = openingControl('auto', () => a.push('open'), () => a.push('done'), () => a.push('play'));
  auto.open(); auto.skip(); auto.finish();
  assert.deepEqual(a, ['done']);

  // Skipping before opening is still the tap that gets the guest in, so it starts the music once
  const s = [];
  const early = openingControl('tap', () => s.push('open'), () => s.push('done'), () => s.push('play'));
  early.skip(); early.open();
  assert.deepEqual(s, ['open', 'done']);
});

const outP = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/preview-opening', import.meta.url));
await build({
  entryPoints: [fileURLToPath(new URL('../src/invitations/studio/PreviewOpening.tsx', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir: outP, outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const PreviewOpening = (await import(pathToFileURL(`${outP}/PreviewOpening.mjs`).href)).default;
const preview = (enabled, promo = false) => renderToStaticMarkup(createElement(PreviewOpening, {
  enabled, promo, productType: promo ? 'promo_page' : 'wedding_invitation', layoutKey: 'classic', scheme, style: {}, photos: [], details: {} }));

test('Preview opening: enabled for Premium and promo, disabled with a Premium note for Standard', () => {
  assert.match(preview(true), /<button[^>]*>Preview opening<\/button>/);
  assert.doesNotMatch(preview(true), /disabled=|>Premium</);
  assert.match(preview(true, true), /<button(?![^>]*disabled=)[^>]*>Preview opening/);
  const std = preview(false);
  assert.match(std, /<button[^>]*disabled=""[^>]*>Preview opening<\/button>/);
  assert.ok(std.includes('>Premium</span>'));
  assert.ok(preview(true).includes('min-h-11'));
});
