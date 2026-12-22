// Studio media store over a tiny in-memory IndexedDB shim.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from './helpers/bundle.mjs';

const { legacyDraft, clearLegacy, legacySeed } = await bundle('src/invitations/studio/draft.ts');
const { saveMedia, loadMedia, tagOrder, clearOrder, clearSlug, paidForStudio, withTimeout, lateRestore } = await bundle('src/invitations/studio/media-store.ts');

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
              if (isWrite && failPut) { // as browsers do: request error, bubbled to the transaction, then abort with tx.error set
                r.error = { name: 'QuotaExceededError' }; done = true;
                r.onerror?.({ target: r }); tx.onerror?.({ target: r });
                tx.error = r.error; return tx.onabort?.();
              }
              r.result = fn(); pending--; r.onsuccess?.(); finish();
            });
            return r;
          };
          const st = {
            openCursor: () => {
              const r = {}; pending++;
              const keys = [...data.keys()];
              const step = (i) => later(() => {
                if (i >= keys.length) { r.result = null; pending--; r.onsuccess?.(); return finish(); }
                const k = keys[i];
                r.result = { value: structuredClone(data.get(k)), delete() { data.delete(k); }, continue: () => step(i + 1) };
                r.onsuccess?.();
              });
              step(0);
              return r;
            },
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

test('saving again keeps the draft of the order and reference', async () => {
  await saveMedia('wed', media);
  await tagOrder('wed', 'JLC-1', '{"x":1}');
  await saveMedia('wed', { ...media, photos: ['data:a'] });
  const m = await loadMedia('wed');
  assert.equal(m.draft, '{"x":1}');
  assert.equal(m.reference, 'JLC-1');
  assert.equal(m.photos.length, 1);
});

test('loading sweeps every record older than 7 days, other slugs and order pointers included', async () => {
  const D = 86_400_000;
  await saveMedia('old', media, 0);
  await saveMedia('new', media, 6 * D);
  await tagOrder('old', 'JLC-OLD', '{}'); // pointer stamped with the real clock, so age it by hand
  data.get('ref:JLC-OLD').savedAt = 0;
  await loadMedia('new', 7 * D + 1);
  assert.equal(data.has('slug:old'), false);
  assert.equal(data.has('ref:JLC-OLD'), false);
  assert.equal(data.has('slug:new'), true);
});

test('paidForStudio is true only once payment is confirmed', () => {
  for (const s of ['pending_payment', 'payment_verification', 'cancelled']) assert.equal(paidForStudio(s), false, s);
  for (const s of ['payment_confirmed', 'in_production', 'for_review', 'revision_requested', 'completed', 'delivered', 'refunded']) assert.equal(paidForStudio(s), true, s);
});

test('withTimeout resolves null when the promise never settles, else its value', async () => {
  assert.equal(await withTimeout(new Promise(() => {}), 20), null);
  assert.equal(await withTimeout(Promise.resolve(5), 20), 5);
});

test('lateRestore uses stored media only if the customer has added no photos meanwhile', () => {
  const m = { photos: ['a'], giftQr: null, logo: null, savedAt: 1 };
  assert.equal(lateRestore(m, []), m);
  assert.equal(lateRestore(m, ['mine']), null);
  assert.equal(lateRestore(null, []), null);
});

// Drafts the old customiser left in the browser: text in sessionStorage, photos in IndexedDB.
const session = () => {
  const m = new Map();
  globalThis.sessionStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  return m;
};
const stored = (slug, extra = {}) => JSON.stringify({ slug, draft: { partner1: 'Maria' }, scheme: 'Sage', style: { v: 1, font: 'modern' }, email: '', hadPhotos: true, attire: { motif: 'Garden' }, gallery: 'masonry', ...extra });

test('legacyDraft joins the session text with the photos kept on the device', async () => {
  session().set('jlc_inv_draft:wed', stored('wed'));
  await saveMedia('wed', media);
  assert.deepEqual(await legacyDraft('wed'), {
    draftForm: { partner1: 'Maria' }, scheme: 'Sage', style: { v: 1, font: 'modern' }, attire: { motif: 'Garden' }, gallery: 'masonry',
    unread: false, photos: media.photos, giftQr: 'data:qr', logo: 'data:logo', cover: media.cover,
  });
  assert.equal(await legacyDraft('other'), null);
});

test('legacyDraft reads either half alone, and the order-tagged text when the session is gone', async () => {
  const s = session();
  s.set('jlc_inv_draft:text', stored('text'));
  assert.deepEqual((await legacyDraft('text')).photos, []);
  await saveMedia('wed', media);
  assert.equal((await legacyDraft('wed')).draftForm, undefined);
  await tagOrder('wed', 'JLC-1', stored('wed'));
  assert.equal((await legacyDraft('wed')).draftForm.partner1, 'Maria');
  s.set('jlc_inv_draft:bad', '{not json');
  assert.equal(await legacyDraft('bad'), null);
  delete globalThis.sessionStorage; // private mode: photos still come back
  assert.equal((await legacyDraft('wed')).photos.length, 2);
});

test('clearLegacy removes this work, its copies under other designs, and its photos, nothing else', async () => {
  const s = session();
  s.set('jlc_inv_draft:wed', stored('wed'));
  s.set('jlc_inv_draft:garden', stored('garden')); // the same work, after switching design
  s.set('jlc_inv_draft:debut', stored('debut', { draft: { name: 'Ana' } }));
  await saveMedia('wed', media);
  await clearLegacy('wed');
  assert.deepEqual([...s.keys()], ['jlc_inv_draft:debut']);
  assert.equal(await legacyDraft('wed'), null);
});

const form = { toDraft: (d = {}) => ({ partner1: '', ...d }), check: (d) => ({ ok: true, details: { partner1: d.partner1 } }) };
const old = { draftForm: { partner1: 'Maria' }, scheme: 'Sage', style: { v: 1, font: 'modern' }, attire: { motif: ' Garden ' }, gallery: 'masonry', photos: media.photos, giftQr: 'data:qr', logo: null, cover: media.cover };

test('legacySeed carries everything the tier allows', () => {
  assert.deepEqual(legacySeed(old, form, 'standard', 0), {
    seed: {
      details: { partner1: 'Maria' }, draftForm: { partner1: 'Maria' }, colorScheme: 'Sage', style: { v: 1, font: 'modern', cover: media.cover },
      extras: { attire: { motif: 'Garden' }, gallery: { layout: 'masonry' } }, photos: media.photos, giftQr: 'data:qr',
    },
    dropped: [],
  });
  const many = legacySeed({ ...old, photos: Array(8).fill('data:a'), cover: { ...media.cover, photo: 7 } }, form, 'standard', 0);
  assert.equal(many.seed.photos.length, 6);
  assert.equal(many.seed.style.cover, undefined);
  assert.deepEqual(many.dropped, ['some photos']);
});

test('legacySeed leaves out one more part each time the server refuses it', () => {
  const keys = (level) => Object.keys(legacySeed(old, form, 'standard', level).seed).sort();
  assert.deepEqual(keys(1), ['details', 'draftForm', 'giftQr', 'photos']);
  assert.deepEqual(keys(2), ['colorScheme', 'details', 'draftForm', 'extras', 'style']);
  assert.deepEqual(keys(3), ['details', 'draftForm']);
  assert.deepEqual(keys(4), []);
  assert.deepEqual(legacySeed(old, form, 'standard', 4).dropped, ['your details', 'your design choices', 'your photos']);
});

// A browser whose IndexedDB never answers
const hang = () => { globalThis.indexedDB = { open: () => ({}) }; };

test('photos that could not be read in time are reported, so the copy is kept', async () => {
  session().set('jlc_inv_draft:wed', stored('wed', { style: {} }));
  await saveMedia('wed', media);
  hang();
  const found = await legacyDraft('wed');
  assert.equal(found.unread, true);
  assert.deepEqual(found.photos, []);
  // the editor clears the browser copy only when dropped is empty
  assert.deepEqual(legacySeed(found, form, 'standard', 0).dropped, ['any photos this device did not give us in time']);
  assert.equal(await legacyDraft('other'), null); // nothing to offer, and nothing is deleted
});

test('clearLegacy does not wait for ever on a hung IndexedDB', async () => {
  const s = session();
  s.set('jlc_inv_draft:wed', stored('wed'));
  hang();
  await clearLegacy('wed');
  assert.equal(s.size, 0);
});

test('Premium music and animation choices left behind on Standard are named', () => {
  for (const extra of [{ music: 3 }, { intro: false }]) {
    const premium = { ...old, style: { ...old.style, ...extra } };
    assert.deepEqual(legacySeed(premium, form, 'standard', 0).dropped, ['your music and opening animation (Premium only)']);
    assert.deepEqual(legacySeed(premium, form, 'premium', 0).dropped, []);
  }
});
