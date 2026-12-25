/// <reference types="@cloudflare/workers-types" />
// Order lifecycle writes. Every status change is a conditional UPDATE plus its event in one batch,
// so a concurrent change makes the second writer fail cleanly instead of overwriting.
import { canTransition, PAID_STATUSES, STATUS_LABEL, type OrderStatus } from '../shared/order-status';

// R7d: an Editor (Designer) sees orders assigned to them plus unassigned paid work; `p` is the placeholder for their email, `o` the orders alias
export const editorScope = (p: string) => `(o.assigned_to = ${p} OR (o.assigned_to IS NULL AND o.status IN (${PAID_STATUSES.map((s) => `'${s}'`).join(', ')})))`;

// SQLite CURRENT_TIMESTAMP ('YYYY-MM-DD HH:MM:SS', UTC, no zone) → ISO with Z for clients; other values pass through. Storage stays as is.
export const sqlUtcToIso = (s: string | null) => (s && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s) ? `${s.replace(' ', 'T')}Z` : s);

export type Result = { ok: true; [k: string]: unknown } | { ok: false; error: string };
type Actor = { actor: string; note?: string; visible?: boolean };

const CHANGED = 'The order changed meanwhile. Reload and try again.';
const NOT_FOUND = 'Order not found.';
// Appended to a statement that must only run if the previous statement in the batch changed one row
const AFTER_PREV = ' AND changes() = 1';
const label = (s: string) => STATUS_LABEL[s as OrderStatus] ?? s;

// [UPDATE orders, INSERT its status event]; the event is written only if the UPDATE matched.
export function move(db: D1Database, orderId: number, from: string, to: OrderStatus, o: Actor, at: string, guard = '', guardArgs: unknown[] = []) {
  return [
    db.prepare(`UPDATE orders SET status = ?1, updated_at = ?2, delivered_at = CASE WHEN ?1 = 'delivered' THEN ?2 ELSE delivered_at END WHERE id = ?3 AND status = ?4${guard}`)
      .bind(to, at, orderId, from, ...guardArgs),
    db.prepare("INSERT INTO order_events (order_id, at, actor, kind, from_status, to_status, note, visible) SELECT ?, ?, ?, 'status', ?, ?, ?, ? WHERE changes() = 1")
      .bind(orderId, at, o.actor, from, to, o.note ?? null, o.visible === false ? 0 : 1),
  ];
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newReference(): string {
  let s = '';
  // 248 = 8 * 31: rejecting higher bytes keeps every character equally likely
  while (s.length < 6) for (const b of crypto.getRandomValues(new Uint8Array(8))) if (b < 248 && s.length < 6) s += ALPHABET[b % 31];
  return `JLC-${s}`;
}

// An invitation whose latest order is cancelled is the customer's draft again, with a fresh 14-day clock.
// Also run by cleanup, which catches any that a failed call left pending.
export async function redraft(db: D1Database, at: string): Promise<void> {
  await db.prepare("UPDATE invitations SET status = 'draft', updated_at = ? WHERE status = 'pending' AND (SELECT status FROM orders WHERE product_id = invitations.id ORDER BY id DESC LIMIT 1) = 'cancelled'")
    .bind(at).run();
}

export async function transition(db: D1Database, orderId: number, to: OrderStatus, opts: Actor, now = new Date()): Promise<{ ok: true; from: OrderStatus } | { ok: false; error: string }> {
  const row = await db.prepare('SELECT status FROM orders WHERE id = ?').bind(orderId).first<{ status: OrderStatus }>();
  if (!row) return { ok: false, error: NOT_FOUND };
  if (!canTransition(row.status, to)) return { ok: false, error: `An order in ${label(row.status)} cannot move to ${label(to)}.` };
  const [upd] = await db.batch(move(db, orderId, row.status, to, opts, now.toISOString()));
  if (!upd.meta.changes) return { ok: false, error: CHANGED };
  if (to === 'cancelled') await redraft(db, now.toISOString());
  return { ok: true, from: row.status };
}

export async function addEvent(db: D1Database, orderId: number, e: { actor: string; kind: 'note' | 'assign' | 'payment' | 'package'; note: string; visible?: boolean }): Promise<void> {
  await db.prepare('INSERT INTO order_events (order_id, at, actor, kind, note, visible) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(orderId, new Date().toISOString(), e.actor, e.kind, e.note, e.visible ? 1 : 0).run();
}

const PAYMENT_SQL = 'SELECT p.status, p.order_id, o.status AS order_status FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.id = ?';
async function reviewable(db: D1Database, paymentId: number): Promise<{ order_id: number } | string> {
  const p = await db.prepare(PAYMENT_SQL).bind(paymentId).first<any>();
  if (!p) return 'Payment not found.';
  if (p.status !== 'submitted') return 'This payment was already reviewed.';
  if (p.order_status !== 'payment_verification') return 'The order is not waiting for payment verification.';
  return p;
}
// Payment row changes only while it is submitted and its order is in payment verification
const PAYMENT_GUARD = "WHERE id = ? AND status = 'submitted' AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'payment_verification')";

export async function confirmPayment(db: D1Database, paymentId: number, o: { actor: string; adminReference?: string }): Promise<Result> {
  const p = await reviewable(db, paymentId);
  if (typeof p === 'string') return { ok: false, error: p };
  const at = new Date().toISOString();
  const [paid] = await db.batch([
    db.prepare(`UPDATE payments SET status = 'confirmed', verified_by = ?, verified_at = ?, admin_reference = ? ${PAYMENT_GUARD}`)
      .bind(o.actor, at, o.adminReference ?? null, paymentId, p.order_id),
    ...move(db, p.order_id, 'payment_verification', 'payment_confirmed', { actor: o.actor }, at, AFTER_PREV),
  ]);
  if (!paid.meta.changes) return { ok: false, error: 'This payment was already reviewed, or the order changed meanwhile. Reload and try again.' };
  const next = await startWork(db, p.order_id);
  if ('error' in next) console.error(`confirmPayment: order ${p.order_id} confirmed but not moved on: ${next.error}`);
  return { ok: true, orderId: p.order_id, published: await publishTemplate(db, p.order_id) };
}

// A paid ready-made design goes live at once; a custom one waits for its designer. True only for the call
// that published it (deliver is conditional), so only that caller sends the 'delivered' email.
export async function publishTemplate(db: D1Database, orderId: number): Promise<boolean> {
  const o = await db.prepare('SELECT status, package_kind FROM orders WHERE id = ?').bind(orderId).first<{ status: string; package_kind: string }>();
  if (o?.status !== 'for_review' || o.package_kind === 'custom') return false;
  // Never throws: the payment is already confirmed, so the caller must still send its email (the admin can press Deliver)
  const done = await deliver(db, orderId, { actor: 'system' }).catch((e): Result => ({ ok: false, error: e instanceof Error ? e.message : String(e) }));
  if ('error' in done) console.error(`publishTemplate: order ${orderId} paid but not published: ${done.error}`);
  return done.ok;
}

// A confirmed order moves on: a template goes straight to the final review, a custom one to the designer
export async function startWork(db: D1Database, orderId: number) {
  const o = await db.prepare('SELECT package_kind FROM orders WHERE id = ?').bind(orderId).first<{ package_kind: string }>();
  return transition(db, orderId, o?.package_kind === 'custom' ? 'in_production' : 'for_review', { actor: 'system' });
}

export async function rejectPayment(db: D1Database, paymentId: number, o: { actor: string; reason: string }, now = new Date()): Promise<Result> {
  const reason = String(o.reason ?? '').trim();
  if (!reason || reason.length > 300) return { ok: false, error: 'A reason of up to 300 characters is required.' };
  const p = await reviewable(db, paymentId);
  if (typeof p === 'string') return { ok: false, error: p };
  const at = now.toISOString();
  const [rejected] = await db.batch([
    db.prepare(`UPDATE payments SET status = 'rejected', note = ?, verified_by = ?, verified_at = ? ${PAYMENT_GUARD}`)
      .bind(reason, o.actor, at, paymentId, p.order_id),
    ...move(db, p.order_id, 'payment_verification', 'pending_payment', { actor: o.actor, note: reason, visible: true }, at, AFTER_PREV),
    // At least 24 h from now to re-upload (ISO strings compare in time order); runs only if the event above was written
    db.prepare("UPDATE orders SET payment_deadline = max(COALESCE(payment_deadline, ''), ?) WHERE id = ? AND changes() = 1")
      .bind(new Date(now.getTime() + 24 * 3_600_000).toISOString(), p.order_id),
  ]);
  if (!rejected.meta.changes) return { ok: false, error: 'This payment was already reviewed, or the order changed meanwhile. Reload and try again.' };
  return { ok: true, orderId: p.order_id };
}

export async function deliver(db: D1Database, orderId: number, o: { actor: string }): Promise<Result> {
  const order = await db.prepare('SELECT status, product_id, package_kind FROM orders WHERE id = ?').bind(orderId).first<any>();
  if (!order) return { ok: false, error: NOT_FOUND };
  // A custom order is delivered only after the customer approved the proof
  if (order.package_kind === 'custom' && order.status !== 'completed') return { ok: false, error: 'A custom order can be delivered only after the customer approves the proof (Completed).' };
  if (order.status !== 'for_review' && order.status !== 'completed') return { ok: false, error: 'Only an order that is For Review or Completed can be delivered.' };
  // The invitation goes live only while the order is unchanged, and the order moves only if it did
  const [, upd] = await db.batch([
    db.prepare("UPDATE invitations SET status = 'live' WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = ?)")
      .bind(order.product_id, orderId, order.status),
    ...move(db, orderId, order.status, 'delivered', { actor: o.actor }, new Date().toISOString(), AFTER_PREV),
  ]);
  return upd.meta.changes ? { ok: true } : { ok: false, error: 'The invitation is not waiting to go live, or the order changed meanwhile. Reload and try again.' };
}

// Complimentary package: the order gets `pkg` and the invitation its tier at no charge. With waive, an unpaid order becomes free
// and moves on exactly like an approved payment. One batch guarded on the status read here, so a concurrent approve cannot double-process.
export async function compPackage(db: D1Database, orderId: number, o: { actor: string; pkg: { key: string; name: string; tier?: string }; waive: boolean; reason: string }): Promise<Result> {
  const order = await db.prepare('SELECT status, product_id, package_key, package_name FROM orders WHERE id = ?').bind(orderId).first<any>();
  if (!order) return { ok: false, error: NOT_FOUND };
  if (order.status === 'cancelled' || order.status === 'refunded') return { ok: false, error: `An order in ${label(order.status)} cannot get a complimentary package.` };
  if (o.waive && order.status !== 'pending_payment' && order.status !== 'payment_verification') return { ok: false, error: 'Only an unpaid order can be given free.' };
  if (!o.waive && o.pkg.key === order.package_key) return { ok: false, error: 'The order already has this package.' };
  const at = new Date().toISOString();
  const event = (note: string, visible: number) => db.prepare("INSERT INTO order_events (order_id, at, actor, kind, note, visible) SELECT ?, ?, ?, 'package', ?, ? WHERE changes() = 1")
    .bind(orderId, at, o.actor, note, visible);
  const [upd] = await db.batch([
    db.prepare(`UPDATE orders SET package_key = ?, package_name = ?, updated_at = ?${o.waive ? ', amount_centavos = 0, discount_centavos = 0' : ''} WHERE id = ? AND status = ?`)
      .bind(o.pkg.key, o.pkg.name, at, orderId, order.status),
    db.prepare(`UPDATE invitations SET tier = ?, package_key = ? WHERE id = ?${AFTER_PREV}`).bind(o.pkg.tier ?? 'standard', o.pkg.key, order.product_id),
    // The reason stays internal; the customer sees a friendly line
    event(o.waive ? `Complimentary package (payment waived): ${o.pkg.name}. Reason: ${o.reason}` : `Complimentary package change: ${order.package_name ?? 'Standard'} → ${o.pkg.name}. Reason: ${o.reason}`, 0),
    event(o.waive ? `Your order is complimentary: no payment needed (${o.pkg.name}).` : `Your package was changed to ${o.pkg.name} at no extra charge.`, 1),
    ...(o.waive ? [
      ...move(db, orderId, order.status, 'payment_confirmed', { actor: o.actor }, at, AFTER_PREV),
      // A receipt waiting for review is closed as not needed (any money sent is returned by hand)
      db.prepare(`UPDATE payments SET status = 'rejected', note = 'Not needed: payment waived (complimentary order).', verified_by = ?, verified_at = ? WHERE order_id = ? AND status = 'submitted'${AFTER_PREV}`)
        .bind(o.actor, at, orderId),
    ] : []),
  ]);
  if (!upd.meta.changes) return { ok: false, error: CHANGED };
  if (!o.waive) return { ok: true, published: false };
  const next = await startWork(db, orderId);
  if ('error' in next) console.error(`compPackage: order ${orderId} waived but not moved on: ${next.error}`);
  return { ok: true, published: await publishTemplate(db, orderId) };
}

// Status only: the money is returned by hand in GCash, and photos go with the retention purge.
export async function refund(db: D1Database, _photos: R2Bucket, orderId: number, o: { actor: string; note?: string }): Promise<Result> {
  const order = await db.prepare('SELECT status, product_id FROM orders WHERE id = ?').bind(orderId).first<any>();
  if (!order) return { ok: false, error: NOT_FOUND };
  if (!canTransition(order.status, 'refunded')) return { ok: false, error: `An order in ${label(order.status)} cannot be refunded.` };
  const [upd] = await db.batch([
    ...move(db, orderId, order.status, 'refunded', { actor: o.actor, note: o.note }, new Date().toISOString()),
    db.prepare("UPDATE invitations SET status = 'refunded' WHERE id = ? AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'refunded')")
      .bind(order.product_id, orderId),
  ]);
  return upd.meta.changes ? { ok: true } : { ok: false, error: CHANGED };
}

// payment_deadline is an ISO timestamp. Returns true if this call cancelled the order.
export async function expireIfOverdue(db: D1Database, _photos: R2Bucket, order: { id: number; status: string; payment_deadline: string | null; invitation_id: number }, now: Date): Promise<boolean> {
  if (order.status !== 'pending_payment' || !order.payment_deadline || !(Date.parse(order.payment_deadline) < now.getTime())) return false;
  // Re-checked in SQL: a receipt upload or deadline extension since the caller's read wins
  const at = now.toISOString();
  const [upd] = await db.batch(move(db, order.id, 'pending_payment', 'cancelled', { actor: 'system', note: 'Payment deadline passed' }, at, ' AND payment_deadline < ?5', [at]));
  if (!upd.meta.changes) return false;
  await redraft(db, at);
  return true;
}
