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

/** Each item with `photos`: photo 1 first, then the extras by slot. */
export async function withPhotos<T extends { id: number; photo: string | null }>(db: D1Database, invId: number, items: T[]): Promise<(T & { photos: string[] })[]> {
  const rows = await ifTable(async () => (await db.prepare(
    'SELECT p.item_id, p.key FROM campaign_item_photos p JOIN campaign_items c ON c.id = p.item_id WHERE c.invitation_id = ? ORDER BY p.item_id, p.sort',
  ).bind(invId).all<{ item_id: number; key: string }>()).results || [], []);
  return items.map((i) => ({ ...i, photos: [...(i.photo ? [i.photo] : []), ...rows.filter((r) => r.item_id === i.id).map((r) => `/photos/${r.key}`)] }));
}

/** The `photos` input for slots 2-4: a data URL sets the slot, null clears it, a /photos/ URL (as the manage list returns it) keeps it. */
export function photosInput(raw: unknown, premium: boolean, check: (p: string) => string | null): { error: string } | { slots: (string | null | undefined)[] } {
  if (raw === undefined) return { slots: [] };
  if (!Array.isArray(raw) || raw.some((p) => p !== null && typeof p !== 'string')) return { error: 'The product photos are invalid.' };
  if (raw.length > EXTRA_SLOTS) return { error: `A product can have up to ${EXTRA_SLOTS + 1} photos.` };
  const slots: (string | null | undefined)[] = raw.map((p) => (typeof p === 'string' && p.startsWith('/photos/') ? undefined : p));
  if (slots.some((p) => typeof p === 'string') && !premium) return { error: 'Extra product photos come with the Premium package.' };
  for (const p of slots) { const err = typeof p === 'string' ? check(p) : null; if (err) return { error: err }; }
  return { slots }; // undefined = keep the slot
}
