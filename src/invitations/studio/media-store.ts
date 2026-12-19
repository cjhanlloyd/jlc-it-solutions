// Studio photos, cover, gift QR and promo logo kept in IndexedDB (too big for sessionStorage) for at most 7 days,
// so a refresh, Back from the order page or a failed checkout does not lose them. Every call resolves, never throws.
import type { InvitationStyle } from '../../../shared/invitation-style.ts';

export type StudioMedia = { photos: string[]; cover?: InvitationStyle['cover']; giftQr: string | null; logo: string | null; draft?: string; reference?: string; savedAt: number };

const DAY = 86_400_000;
const MAX_AGE = 7 * DAY;
const slugKey = (s: string) => 'slug:' + s;
const refKey = (r: string) => 'ref:' + r;

// Photos stay on the device until the order is actually paid: a rejected receipt returns it to pending_payment.
export const paidForStudio = (status: string) => !['pending_payment', 'payment_verification', 'cancelled'].includes(status);

// Resolves null if p has not settled in ms (some browsers never answer indexedDB.open).
export const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

// Media that arrived after the studio was already showing: restored only if the customer has added no photos meanwhile.
export const lateRestore = (m: StudioMedia | null, photosNow: string[]) => (m && !photosNow.length ? m : null);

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
    let quota = false;
    const fail = (e: any) => resolve({ r: quota || e?.name === 'QuotaExceededError' ? 'quota' : 'unavailable' });
    try {
      const tx = db.transaction('media', 'readwrite');
      const req = fn(tx.objectStore('media'));
      if (req) req.onsuccess = () => { value = req.result; };
      tx.oncomplete = () => { db.close(); resolve({ r: 'ok', value }); };
      tx.onabort = () => { const e = tx.error; db.close(); fail(e); };
      // Browsers report the quota error on the failing request (bubbled here) before the abort, when tx.error is still null.
      tx.onerror = (ev) => { if ((ev?.target as IDBRequest | null)?.error?.name === 'QuotaExceededError') quota = true; };
    } catch (e) { fail(e); }
  });
}

const get = (st: IDBObjectStore, k: string) => st.get(k);

// An existing record's draft and reference survive, so autosaving after a restore does not lose the tagged order's details.
export async function saveMedia(slug: string, m: Omit<StudioMedia, 'savedAt'>, now = Date.now()) {
  const old = (await run((st) => get(st, slugKey(slug)))).value;
  return (await run((st) => st.put({ ...(old?.draft ? { draft: old.draft, reference: old.reference } : {}), ...m, savedAt: now }, slugKey(slug)))).r;
}

// Every record (any design, any order pointer) older than 7 days goes first.
export async function loadMedia(slug: string, now = Date.now()): Promise<StudioMedia | null> {
  await run((st) => {
    const c = st.openCursor();
    c.onsuccess = () => {
      const cur = c.result;
      if (!cur) return;
      if (!(now - cur.value.savedAt <= MAX_AGE)) cur.delete();
      cur.continue();
    };
  });
  const { r, value } = await run((st) => get(st, slugKey(slug)));
  return r === 'ok' && value ? value : null;
}

// At checkout success: the media and text draft now belong to this order until it is paid.
export async function tagOrder(slug: string, reference: string, draftJson: string): Promise<void> {
  const m = (await run((st) => get(st, slugKey(slug)))).value;
  if (!m) return;
  await run((st) => { st.put({ slug, savedAt: Date.now() }, refKey(reference)); return st.put({ ...m, draft: draftJson, reference }, slugKey(slug)); });
}

export async function clearOrder(reference: string): Promise<void> {
  const { value } = await run((st) => get(st, refKey(reference)));
  if (value?.slug) await run((st) => { st.delete(refKey(reference)); return st.delete(slugKey(value.slug)); });
}

export const clearSlug = async (slug: string): Promise<void> => { await run((st) => st.delete(slugKey(slug))); };
