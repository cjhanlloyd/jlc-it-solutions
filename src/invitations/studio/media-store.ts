// Studio photos, cover, gift QR and promo logo kept in IndexedDB (too big for sessionStorage) for at most 7 days,
// so a refresh, Back from the order page or a failed checkout does not lose them. Every call resolves, never throws.
import type { InvitationStyle } from '../../../shared/invitation-style.ts';

export type StudioMedia = { photos: string[]; cover?: InvitationStyle['cover']; giftQr: string | null; logo: string | null; draft?: string; reference?: string; savedAt: number };

const DAY = 86_400_000;
const MAX_AGE = 7 * DAY;
const slugKey = (s: string) => 'slug:' + s;
const refKey = (r: string) => 'ref:' + r;

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open('jlc-studio', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('media');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

// Runs the steps in one transaction; resolves 'ok' with the last read value, 'quota' or 'unavailable'.
async function run(fn: (st: IDBObjectStore) => IDBRequest | void): Promise<{ r: 'ok' | 'quota' | 'unavailable'; value?: any }> {
  const db = await open();
  if (!db) return { r: 'unavailable' };
  return new Promise((resolve) => {
    let value: any;
    const fail = (e: any) => resolve({ r: e?.name === 'QuotaExceededError' ? 'quota' : 'unavailable' });
    try {
      const tx = db.transaction('media', 'readwrite');
      const req = fn(tx.objectStore('media'));
      if (req) req.onsuccess = () => { value = req.result; };
      tx.oncomplete = () => { db.close(); resolve({ r: 'ok', value }); };
      tx.onabort = () => { const e = tx.error; db.close(); fail(e); };
      tx.onerror = () => fail(tx.error);
    } catch (e) { fail(e); }
  });
}

const get = (st: IDBObjectStore, k: string) => st.get(k);

export const saveMedia = async (slug: string, m: Omit<StudioMedia, 'savedAt'>, now = Date.now()) =>
  (await run((st) => st.put({ ...m, savedAt: now }, slugKey(slug)))).r;

export async function loadMedia(slug: string, now = Date.now()): Promise<StudioMedia | null> {
  const { r, value } = await run((st) => get(st, slugKey(slug)));
  if (r !== 'ok' || !value) return null;
  if (now - value.savedAt <= MAX_AGE) return value;
  await run((st) => st.delete(slugKey(slug)));
  return null;
}

// At checkout success: the media and text draft now belong to this order until it is paid.
export async function tagOrder(slug: string, reference: string, draftJson: string): Promise<void> {
  const m = await loadMedia(slug);
  if (!m) return;
  await run((st) => { st.put({ slug }, refKey(reference)); return st.put({ ...m, draft: draftJson, reference }, slugKey(slug)); });
}

export async function clearOrder(reference: string): Promise<void> {
  const { value } = await run((st) => get(st, refKey(reference)));
  if (value?.slug) await run((st) => { st.delete(refKey(reference)); return st.delete(slugKey(value.slug)); });
}

export const clearSlug = async (slug: string): Promise<void> => { await run((st) => st.delete(slugKey(slug))); };
