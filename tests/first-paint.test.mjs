// The loading screen waits for the first page's data, but never longer than the cap, and a failed request does not hold it.
import test from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
globalThis.fetch = (url) => { calls.push(String(url)); return url.includes('reviews') ? Promise.reject(new Error('down')) : new Promise(() => {}); };
const { firstPaintReady } = await import('../src/site/first-paint.ts');
const { siteNow } = await import('../src/site/site-api.ts');

test('first paint: asks for the banner, designs and reviews on the homepage, and stops waiting at the cap', async () => {
  const t0 = Date.now();
  await firstPaintReady('home', 120);
  assert.ok(Date.now() - t0 >= 100, 'waited for the slow requests');
  assert.ok(Date.now() - t0 < 1000, 'gave up at the cap');
  assert.deepEqual(calls.map((u) => u.split('?')[0]).sort(), ['/api/invitations/designs', '/api/reviews', '/api/site']);
  assert.equal(siteNow(), null, 'nothing cached until a request succeeds');
});

test('first paint: a design page waits for designs, a page without designs only for the banner', async () => {
  calls.length = 0;
  await firstPaintReady('design', 20);
  await firstPaintReady('contact', 20);
  assert.deepEqual(calls, []); // the site and designs requests from the first test are shared, not repeated
});

test('first paint: a failed request is retried on the next page load', async () => {
  calls.length = 0;
  await firstPaintReady('home', 20);
  assert.deepEqual(calls.map((u) => u.split('?')[0]), ['/api/reviews']);
});

test('first paint: also waits for extra work such as the page code, under the same cap', async () => {
  let done = false;
  const slow = new Promise((r) => setTimeout(() => { done = true; r(); }, 40));
  await firstPaintReady('contact', 1000, [slow]);
  assert.equal(done, true);
});
