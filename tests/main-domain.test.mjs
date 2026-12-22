// functions/_middleware.ts: the old pages.dev address moves to jlcitsolutions.com for page visits; API calls and other hosts pass through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from './helpers/bundle.mjs';

const { onRequest } = await bundle('functions/_middleware.ts');
const run = (url, method = 'GET') => onRequest({ request: new Request(url, { method }), next: async () => new Response('next') });

test('a page on the old address redirects permanently, keeping path and query', async () => {
  const res = await run('https://jlc-it-solutions.pages.dev/designs/garden-vows?utm_source=fb');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('Location'), 'https://jlcitsolutions.com/designs/garden-vows?utm_source=fb');
  assert.equal((await run('https://jlc-it-solutions.pages.dev/c/abc123', 'HEAD')).status, 301);
});

test('API calls, non-GET requests, preview deployments and the main address pass through', async () => {
  for (const [url, method] of [
    ['https://jlc-it-solutions.pages.dev/api/payments/paymongo', 'POST'],
    ['https://jlc-it-solutions.pages.dev/api/public-data', 'GET'],
    ['https://jlc-it-solutions.pages.dev/contact', 'POST'],
    ['https://d055b663.jlc-it-solutions.pages.dev/designs', 'GET'],
    ['https://jlcitsolutions.com/designs', 'GET'],
  ]) assert.equal(await (await run(url, method)).text(), 'next', `${method} ${url}`);
});
