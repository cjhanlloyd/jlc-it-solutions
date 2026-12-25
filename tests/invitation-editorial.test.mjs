// Editorial's tap detail: the date tag is a real, labelled button that starts unflipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';

const outfile = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/editorial.mjs', import.meta.url));
await build({
  entryPoints: [fileURLToPath(new URL('../src/invitations/layouts/Editorial.tsx', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', loader: { '.css': 'empty' }, outfile, logLevel: 'warning',
});
const Editorial = (await import(pathToFileURL(outfile).href)).default;

test('the date tag is a labelled button holding both faces', () => {
  const html = renderToStaticMarkup(createElement(Editorial, {
    details: { partner1: 'Maria', partner2: 'Juan', eventDate: '2099-02-14', eventTime: '', schedule: [] },
    scheme: { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' }, photos: [], style: {},
  }));
  assert.match(html, /<button type="button" class="ed-tag" aria-pressed="false" aria-label="February 2099\. Flip the date tag">/);
  assert.ok(html.includes('<span>February 2099</span><span>Saturday the 14</span>'));
});
