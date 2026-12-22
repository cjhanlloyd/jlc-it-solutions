/// <reference types="@cloudflare/workers-types" />
// Expires unpaid orders, deletes idle drafts and purges guest data after the event (privacy notice: 183 days Standard, 365 Premium).
// Safe to run repeatedly or concurrently: every write is conditional, and R2 deletes of missing keys are no-ops.
import { occasionOf } from '../shared/occasions';
import { isPastExpiry } from './guest-invitation';
import { ifTable } from './item-photos';
import { expireIfOverdue, redraft } from './orders';

export const keysOf = (photos: string) => { try { const k = JSON.parse(photos); return Array.isArray(k) ? k as string[] : []; } catch { return []; } };

// Photos go first: if R2 fails the row is left for the next run instead of losing track of its keys.
export async function deletePhotos(photos: R2Bucket, keys: string[], what: string): Promise<boolean> {
  try {
    if (keys.length) await photos.delete(keys);
    return true;
  } catch (e) {
    console.error(`cleanup: R2 delete failed for ${what}:`, e instanceof Error ? e.message : e);
    return false;
  }
}

// Everything under one invitation's folder, including files no column points at any more.
async function deletePrefix(photos: R2Bucket, prefix: string, what: string): Promise<boolean> {
  try {
    let cursor: string | undefined;
    do {
      const page = await photos.list({ prefix, cursor });
      if (page.objects.length) await photos.delete(page.objects.map((x) => x.key));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    return true;
  } catch (e) {
    console.error(`cleanup: R2 delete failed for ${what}:`, e instanceof Error ? e.message : e);
    return false;
  }
}

// An invitation's child rows, deleted in one batch with `last` (if any), the write to the invitation itself.
async function deleteChildren(db: D1Database, id: number, last?: D1PreparedStatement) {
  // Before the batch: a database without migration 0021 has no such table, and that must not stop the purge
  await ifTable(() => db.prepare('DELETE FROM campaign_item_photos WHERE item_id IN (SELECT id FROM campaign_items WHERE invitation_id = ?)').bind(id).run(), null);
  await db.batch([
    ...(last ? [last] : []),
    ...['invitation_media', 'gift_items', 'rsvps', 'invitation_guests', 'campaign_items', 'campaign_orders', 'campaign_stats', 'campaign_code_fails']
      .map((t) => db.prepare(`DELETE FROM ${t} WHERE invitation_id = ?`).bind(id)),
  ]);
}

export async function runCleanup(db: D1Database, photos: R2Bucket, now: Date): Promise<{ expiredOrders: number; purgedInvitations: number; purgedReceipts: number; purgedDrafts: number }> {
  let expiredOrders = 0, purgedInvitations = 0, purgedReceipts = 0, purgedDrafts = 0;

  await db.batch([
    db.prepare('DELETE FROM customer_sessions WHERE expires_at < ?').bind(now.toISOString()),
    db.prepare('DELETE FROM customer_login_codes WHERE expires_at < ?').bind(now.toISOString()),
    // Rate-limit rows hold visitor IP addresses (privacy notice: 30 days)
    db.prepare("DELETE FROM audit_logs WHERE log_type IN ('guest_photo', 'gift_reserve') AND timestamp < ?").bind(new Date(now.getTime() - 30 * 86_400_000).toISOString()),
  ]);

  // Unpaid orders past their deadline → cancelled (expireIfOverdue returns the invitation to draft).
  const { results: overdue } = await db.prepare(
    "SELECT o.id, o.status, o.payment_deadline, o.product_id AS invitation_id FROM orders o WHERE o.status = 'pending_payment' AND o.payment_deadline < ?",
  ).bind(now.toISOString()).all<any>();
  for (const o of overdue || []) if (await expireIfOverdue(db, photos, o, now)) expiredOrders++;

  // Cancelled orders whose invitation is still pending (an earlier attempt failed).
  await redraft(db, now.toISOString());

  // Drafts idle for 14 days go with everything they stored. One with an order that is not cancelled is kept.
  // shortcut: 50 per run to stay within the subrequest limit; the next run takes the rest.
  const cutoff = new Date(now.getTime() - 14 * 86_400_000).toISOString();
  const { results: idle } = await db.prepare(
    "SELECT id FROM invitations i WHERE status = 'draft' AND updated_at < ? AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.product_id = i.id AND o.status != 'cancelled') LIMIT 50",
  ).bind(cutoff).all<any>();
  for (const { id } of idle || []) {
    // The row goes first, and only while still an idle draft: a save or checkout since the select keeps everything
    const gone = await db.prepare("DELETE FROM invitations WHERE id = ? AND status = 'draft' AND updated_at < ?").bind(id, cutoff).run();
    if (gone.meta.changes !== 1) continue;
    await deleteChildren(db, id);
    // An R2 failure now leaves an orphaned folder (logged): storage only, nothing points at it
    await deletePrefix(photos, `inv/${id}/`, `draft ${id} (orphaned folder)`);
    purgedDrafts++;
  }

  // Receipts of orders cancelled > 60 days ago (orders.updated_at is stamped by every status move). datetime()
  // normalises both ISO values and legacy 'YYYY-MM-DD HH:MM:SS' ones. Receipts of other orders are kept (accounting).
  // One paginated list of receipts/ instead of one list per order keeps the subrequest count bounded.
  const { results: old } = await db.prepare(
    "SELECT id FROM orders WHERE status = 'cancelled' AND updated_at IS NOT NULL AND datetime(updated_at) < datetime(?)",
  ).bind(new Date(now.getTime() - 60 * 86_400_000).toISOString()).all<any>();
  const oldIds = new Set((old || []).map((o) => String(o.id)));
  if (oldIds.size) {
    const doomed: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await photos.list({ prefix: 'receipts/', cursor });
      for (const x of page.objects) if (oldIds.has(x.key.split('/')[1])) doomed.push(x.key);
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    for (let i = 0; i < doomed.length; i += 1000) {
      const chunk = doomed.slice(i, i + 1000);
      if (await deletePhotos(photos, chunk, 'old receipts')) purgedReceipts += chunk.length;
    }
  }

  // 'expired' rows are included because the guest page marks them lazily without purging; 'refunded' ones
  // follow the same retention rule (183 days Standard, 365 Premium) but keep their status. Rows already reduced (photos '[]', details marked
  // _purged, no RSVPs) are not selected again. The expired page and link previews keep only what the
  // occasion's title needs (expiredSummary); everything else in details is deleted.
  const { results: live } = await db.prepare(
    "SELECT i.id, i.event_date, i.tier, i.photos, i.gift_qr, i.logo_key, i.music_key, i.details, d.product_type FROM invitations i JOIN products_designs d ON d.id = i.design_id WHERE i.status = 'live' OR (i.status IN ('expired', 'refunded') AND (i.photos != '[]' OR json_extract(i.details, '$._purged') IS NULL OR i.id IN (SELECT invitation_id FROM rsvps)))",
  ).all<any>();
  for (const i of (live || []).filter((x) => isPastExpiry(x.event_date, now, x.tier, x.product_type))) {
    const occasion = occasionOf(i.product_type);
    let summary: string;
    try {
      if (!occasion) throw new Error(`unknown product type ${i.product_type}`);
      summary = JSON.stringify(occasion.expiredSummary(JSON.parse(i.details)));
    } catch (e) {
      console.error(`cleanup: cannot purge invitation ${i.id}:`, e instanceof Error ? e.message : e);
      continue;
    }
    const { results: items } = await db.prepare('SELECT photo_key FROM campaign_items WHERE invitation_id = ? AND photo_key IS NOT NULL').bind(i.id).all<any>();
    const extras = await ifTable(async () => (await db.prepare('SELECT p.key FROM campaign_item_photos p JOIN campaign_items c ON c.id = p.item_id WHERE c.invitation_id = ?').bind(i.id).all<any>()).results || [], []);
    const { results: media } = await db.prepare('SELECT r2_key FROM invitation_media WHERE invitation_id = ?').bind(i.id).all<any>();
    if (!await deletePhotos(photos, [...keysOf(i.photos), ...(i.gift_qr ? [i.gift_qr] : []), ...(i.logo_key ? [i.logo_key] : []), ...(items || []).map((x) => x.photo_key as string), ...extras.map((x) => x.key as string), ...(i.music_key ? [i.music_key] : []), ...(media || []).map((m) => m.r2_key as string)], `invitation ${i.id}`)) continue;
    await deleteChildren(db, i.id, db.prepare("UPDATE invitations SET status = CASE WHEN status = 'refunded' THEN 'refunded' ELSE 'expired' END, photos = '[]', gift_qr = NULL, logo_key = NULL, music_key = NULL, music_title = NULL, checkin_key_hash = NULL, extras = '{}', details = ? WHERE id = ? AND status IN ('live', 'expired', 'refunded')").bind(summary, i.id));
    purgedInvitations++;
  }
  return { expiredOrders, purgedInvitations, purgedReceipts, purgedDrafts };
}
