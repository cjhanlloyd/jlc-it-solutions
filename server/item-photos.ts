/// <reference types="@cloudflare/workers-types" />
// Extra product photos (slots 2-4) live in campaign_item_photos (migration 0021). Until the owner runs it, every read
// here answers "no extra photos" instead of failing, so the code can ship before or after the migration.
export const EXTRA_SLOTS = 3;

/** Runs a query on campaign_item_photos; a missing table (migration not yet run) gives `fallback`. */
export async function ifTable<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  try { return await run(); } catch (e) {
    if (/no such table/i.test(e instanceof Error ? e.message : String(e))) return fallback;
    throw e;
  }
}

export const extrasOf = (db: D1Database, itemId: number) => ifTable(async () =>
  ((await db.prepare('SELECT sort, key FROM campaign_item_photos WHERE item_id = ? ORDER BY sort').bind(itemId).all<{ sort: number; key: string }>()).results || []), []);

/** Each item with `photos` (photo 1 first, then the extras by slot) and `extraPhotos` (the extras alone, as the write input expects). */
export async function withPhotos<T extends { id: number; photo: string | null }>(db: D1Database, invId: number, items: T[]): Promise<(T & { photos: string[]; extraPhotos: string[] })[]> {
  const rows = await ifTable(async () => (await db.prepare(
    'SELECT p.item_id, p.key FROM campaign_item_photos p JOIN campaign_items c ON c.id = p.item_id WHERE c.invitation_id = ? ORDER BY p.item_id, p.sort',
  ).bind(invId).all<{ item_id: number; key: string }>()).results || [], []);
  return items.map((i) => {
    const extraPhotos = rows.filter((r) => r.item_id === i.id).map((r) => `/photos/${r.key}`);
    return { ...i, photos: [...(i.photo ? [i.photo] : []), ...extraPhotos], extraPhotos };
  });
}

/**
 * Write contract for `photos` (extras only, slots 2-4, in display order). The list sent IS the new list of extras:
 * a data URL = a new photo, a `/photos/...` URL of an existing extra of THIS item = keep it, anything left out is removed.
 * Omit the field to leave the extras alone. Reads return the same list gap-free (`extraPhotos`), and every write
 * renumbers it 1..n, so sending the read list back never shifts or duplicates a photo.
 */
export function photosInput(raw: unknown, premium: boolean, check: (p: string) => string | null, existing: string[]): { error: string } | { list: string[] | null } {
  if (raw === undefined) return { list: null };
  if (!Array.isArray(raw) || raw.some((p) => typeof p !== 'string')) return { error: 'The product photos are invalid.' };
  if (raw.length > EXTRA_SLOTS) return { error: `A product can have up to ${EXTRA_SLOTS + 1} photos.` };
  const kept = raw.filter((p: string) => p.startsWith('/photos/'));
  if (kept.some((p: string, n) => !existing.includes(p.slice('/photos/'.length)) || kept.indexOf(p) !== n)) return { error: 'The product photos are invalid.' };
  if (kept.length < raw.length && !premium) return { error: 'Extra product photos come with the Premium package.' };
  for (const p of raw as string[]) { const err = p.startsWith('/photos/') ? null : check(p); if (err) return { error: err }; }
  return { list: raw };
}
