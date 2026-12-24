// The loading screen waits for the first page's data, but never longer than the cap, and a failed request does not hold it.
import test from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
globalThis.fetch = (url) => { calls.push(String(url)); return url.includes('reviews') ? Promise.reject(new Error('down')) : new Promise(() => {}); };
const { firstPaintReady } = await import('../src/site/first-paint.ts');
const { siteNow } = await import('../src/site/site-api.ts');

test('first paint: asks for the banner, designs and reviews on the homepage, and stops waiting at the cap', async () => {
  const t0 = Date.now();
  await firstPaintReady(true, 120);
  assert.ok(Date.now() - t0 >= 100, 'waited for the slow requests');
  assert.ok(Date.now() - t0 < 1000, 'gave up at the cap');
  assert.deepEqual(calls.map((u) => u.split('?')[0]).sort(), ['/api/invitations/designs', '/api/reviews', '/api/site']);
  assert.equal(siteNow(), null, 'nothing cached until a request succeeds');
});

test('first paint: a page other than home asks only for the banner', async () => {
  calls.length = 0;
  await firstPaintReady(false, 20);
  assert.deepEqual(calls, []); // the site request from the first test is shared, not repeated
});
