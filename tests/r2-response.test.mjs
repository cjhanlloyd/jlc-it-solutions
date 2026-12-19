// r2Response: 200 for whole-file requests, 206 only for a real Range, and imageSize on tiny samples. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from './helpers/bundle.mjs';

const { r2Response } = await bundle('server/r2-response.ts');
const { imageSize } = await bundle('server/image-size.ts');

const SIZE = 100;
const bytes = Uint8Array.from({ length: SIZE }, (_, i) => i);
// Like real R2: `range` is reported even when the request had no Range header
const bucket = { async get(_key, { range }) {
  const h = range?.get?.('range') ?? '';
  const sfx = /^bytes=-(\d+)$/.exec(h), r = /^bytes=(\d+)-(\d*)$/.exec(h);
  if (sfx) { const n = Number(sfx[1]); return { size: SIZE, body: bytes.slice(SIZE - n), range: { suffix: n }, httpMetadata: { contentType: 'image/jpeg' } }; }
  const start = r ? Number(r[1]) : 0, end = r && r[2] ? Number(r[2]) : SIZE - 1;
  return { size: SIZE, body: bytes.slice(start, end + 1), range: { offset: start, length: end - start + 1 }, httpMetadata: { contentType: 'image/jpeg' } };
} };
const get = (range) => r2Response(bucket, 'k', new Request('https://x.test/p', { headers: range ? { Range: range } : {} }), {});

test('no Range header: 200 with the whole file', async () => {
  const res = await get();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Range'), null);
  assert.equal(res.headers.get('Content-Length'), String(SIZE));
  assert.equal((await res.arrayBuffer()).byteLength, SIZE);
});

test('a real Range gets 206 with Content-Range, including a suffix range', async () => {
  const a = await get('bytes=0-9');
  assert.equal(a.status, 206);
  assert.equal(a.headers.get('Content-Range'), `bytes 0-9/${SIZE}`);
  const b = await get('bytes=-10');
  assert.equal(b.status, 206);
  assert.equal(b.headers.get('Content-Range'), `bytes 90-99/${SIZE}`);
  assert.deepEqual([...new Uint8Array(await b.arrayBuffer())], [...bytes.slice(90)]);
});

const u8 = (...a) => Uint8Array.from(a);
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const le = (n, len) => Array.from({ length: len }, (_, i) => (n >> (8 * i)) & 0xff);
const pad = (a, n) => u8(...a, ...Array(Math.max(0, n - a.length)).fill(0));

test('imageSize reads JPEG (baseline and progressive), PNG and WebP', () => {
  const jpeg = (m) => u8(0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, m, 0, 17, 8, 0x05, 0x7a, 0x04, 0x62, 3);
  assert.deepEqual(imageSize(jpeg(0xc0)), { width: 1122, height: 1402, type: 'image/jpeg' });
  assert.deepEqual(imageSize(jpeg(0xc2)), { width: 1122, height: 1402, type: 'image/jpeg' });
  const png = u8(0x89, ...ascii('PNG\r\n'), 0x1a, 0x0a, 0, 0, 0, 13, ...ascii('IHDR'), 0, 0, 1, 0, 0, 0, 0, 200, 8, 6);
  assert.deepEqual(imageSize(png), { width: 256, height: 200, type: 'image/png' });
  const riff = (chunk, body) => pad([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii(chunk), 0, 0, 0, 0, ...body], 40);
  assert.deepEqual(imageSize(riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, ...le(640, 2), ...le(480, 2)])), { width: 640, height: 480, type: 'image/webp' });
  const w = 799, h = 599, bits = (w - 1) | ((h - 1) << 14);
  assert.deepEqual(imageSize(riff('VP8L', [0x2f, ...le(bits, 4)])), { width: 799, height: 599, type: 'image/webp' });
  assert.deepEqual(imageSize(riff('VP8X', [0, 0, 0, 0, ...le(1199, 3), ...le(799, 3)])), { width: 1200, height: 800, type: 'image/webp' });
});

test('imageSize returns null for garbage', () => {
  assert.equal(imageSize(u8()), null);
  assert.equal(imageSize(u8(1, 2, 3, 4, 5, 6, 7, 8, 9, 10)), null);
  assert.equal(imageSize(u8(0xff, 0xd8, 0xff, 0xd9)), null);
});
