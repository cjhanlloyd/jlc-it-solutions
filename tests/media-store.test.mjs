// Studio media store over a tiny in-memory IndexedDB shim.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from './helpers/bundle.mjs';

const { saveMedia, loadMedia, tagOrder, clearOrder, clearSlug } = await bundle('src/invitations/studio/media-store.ts');

let data, failPut;
const later = (f) => queueMicrotask(f);
function makeIdb() {
  return { open() {
    const req = {};
    later(() => {
      const db = {
        close() {},
        createObjectStore() {},
        transaction() {
          const tx = { error: null };
          let pending = 0, done = false;
          const finish = () => later(() => { if (!pending && !tx.error && !done) { done = true; tx.oncomplete?.(); } });
          const op = (fn, isWrite) => {
            const r = {}; pending++;
            later(() => {
              if (isWrite && failPut) { tx.error = { name: 'QuotaExceededError' }; done = true; return tx.onabort?.(); }
              r.result = fn(); pending--; r.onsuccess?.(); finish();
            });
            return r;
          };
          const st = {
            get: (k) => op(() => data.get(k), false),
            put: (v, k) => op(() => { data.set(k, structuredClone(v)); return k; }, true),
            delete: (k) => op(() => { data.delete(k); }, true),
          };
          tx.objectStore = () => st;
          return tx;
        },
      };
      req.result = db;
      req.onupgradeneeded?.(); req.onsuccess?.();
    });
    return req;
  } };
}
beforeEach(() => { data = new Map(); failPut = false; globalThis.indexedDB = makeIdb(); });

const media = { photos: ['data:a', 'data:b'], cover: { photo: 1, x: 50, y: 40, zoom: 1, tone: 'dark', strength: 0.35, fade: false }, giftQr: 'data:qr', logo: 'data:logo' };

test('save then load returns photos, cover, gift QR and logo; another slug is empty', async () => {
  assert.equal(await saveMedia('wed', media, 1000), 'ok');
  const m = await loadMedia('wed', 2000);
  assert.deepEqual({ ...m, savedAt: undefined }, { ...media, savedAt: undefined });
  assert.equal(await loadMedia('other', 2000), null);
});

test('a record older than 7 days is gone on load', async () => {
  await saveMedia('wed', media, 0);
  assert.ok(await loadMedia('wed', 7 * 86_400_000));
  assert.equal(await loadMedia('wed', 7 * 86_400_000 + 1), null);
  assert.equal(data.has('slug:wed'), false);
});

test('tagOrder keeps media and draft; clearOrder removes it', async () => {
  await saveMedia('wed', media);
  await tagOrder('wed', 'JLC-1', '{"x":1}');
  const m = await loadMedia('wed');
  assert.equal(m.draft, '{"x":1}');
  assert.equal(m.reference, 'JLC-1');
  assert.equal(m.photos.length, 2);
  await clearOrder('JLC-1');
  assert.equal(await loadMedia('wed'), null);
  await clearOrder('JLC-unknown'); // no throw
});

test('clearSlug removes the record', async () => {
  await saveMedia('wed', media);
  await clearSlug('wed');
  assert.equal(await loadMedia('wed'), null);
});

test('without indexedDB every call resolves without throwing', async () => {
  delete globalThis.indexedDB;
  assert.equal(await saveMedia('wed', media), 'unavailable');
  assert.equal(await loadMedia('wed'), null);
  await tagOrder('wed', 'R', '{}'); await clearOrder('R'); await clearSlug('wed');
});

test('a write rejected with QuotaExceededError returns quota', async () => {
  failPut = true;
  assert.equal(await saveMedia('wed', media), 'quota');
});
