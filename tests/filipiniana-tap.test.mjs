// Filipiniana's tap detail: a labelled button, and blossoms only after a tap.
// Run: node --test tests/filipiniana-tap.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

// Written inside node_modules so the external react import resolves to the project's copy.
const outfile = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/filipiniana-tap/f.mjs', import.meta.url));
await build({ entryPoints: [fileURLToPath(new URL('../src/invitations/layouts/Filipiniana.tsx', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outfile, logLevel: 'warning' });
const { default: Filipiniana, Blossoms } = await import(pathToFileURL(outfile).href);

test('the sampaguita is a labelled button and blossoms fall only once tapped', () => {
  const details = { partner1: 'Maria', partner2: 'Juan', eventDate: '2099-02-14', eventTime: '15:30', schedule: [] };
  const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
  const html = renderToStaticMarkup(createElement(Filipiniana, { details, scheme, photos: [], style: {} }));
  assert.match(html, /<button type="button" class="fp-tap" aria-label="Scatter sampaguita blossoms">/);
  assert.doesNotMatch(html, /fp-shower/);
  assert.equal(renderToStaticMarkup(createElement(Blossoms, { taps: 1 })).match(/<i /g).length, 10);
});
