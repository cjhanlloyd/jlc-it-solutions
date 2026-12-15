// LinkBox share buttons: Messenger and Viber app links, shown on phones only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/linkbox', import.meta.url));
await build({
  entryPoints: [fileURLToPath(new URL('../src/invitations/LinkBox.tsx', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir, outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const LinkBox = (await import(pathToFileURL(`${outdir}/LinkBox.mjs`).href)).default;

test('LinkBox offers Messenger and Viber links, hidden on larger screens', () => {
  const html = renderToStaticMarkup(createElement(LinkBox, { url: 'https://x/i/a', title: 'Maria & Juan' }));
  const u = encodeURIComponent('https://x/i/a');
  assert.match(html, new RegExp(`href="fb-messenger://share/\\?link=${u}"[^>]*>.*?Share via Messenger`));
  assert.match(html, new RegExp(`href="viber://forward\\?text=${encodeURIComponent('Maria & Juan https://x/i/a')}"[^>]*>.*?Share via Viber`));
  assert.equal((html.match(/sm:hidden/g) || []).length, 2);
});
