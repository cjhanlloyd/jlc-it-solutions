// Starlight and Golden tap details: real labelled buttons, and no sparks before a tap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/taps', import.meta.url));
await build({
  entryPoints: ['Starlight', 'Golden'].map((n) => fileURLToPath(new URL(`../src/invitations/layouts/${n}.tsx`, import.meta.url))),
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir, outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const [Starlight, Golden] = await Promise.all(['Starlight', 'Golden'].map(async (n) => (await import(pathToFileURL(`${outdir}/${n}.mjs`).href)).default));
const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
const base = { eventDate: '2099-05-01', eventTime: '18:00', venue: { name: 'Ballroom' }, schedule: [] };
const render = (L, details) => renderToStaticMarkup(createElement(L, { details: { ...base, ...details }, scheme, photos: [], style: {} }));

test('Starlight has three tappable stars', () => {
  const html = render(Starlight, { debutante: 'Sofia' });
  assert.equal(html.match(/<button type="button" class="st-star"[^>]*aria-label="Sparkle star \d"/g).length, 3);
  assert.doesNotMatch(html, /tapburst/);
});

test('Golden: the age, or a star without one, is a button and the heading keeps its plain name', () => {
  const html = render(Golden, { celebrant: 'Mia', age: 50 });
  assert.ok(html.includes('aria-label="Champagne sparkles for the 50th"'));
  assert.ok(html.includes('aria-label="Mia&#x27;s 50th Birthday"'));
  const none = render(Golden, { celebrant: 'Mia' });
  assert.ok(none.includes('aria-label="Champagne sparkles"') && none.includes('\u2605'));
  assert.doesNotMatch(html + none, /tapburst/);
});
