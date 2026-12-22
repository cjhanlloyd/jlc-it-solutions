import { sha256 } from './crypto';

export async function customerFromToken(db: D1Database, token: string | null): Promise<{ email: string } | null> {
  if (!token) return null;
  const row = await db.prepare('SELECT email FROM customer_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await sha256(token), new Date().toISOString()).first<{ email: string }>();
  return row ? { email: row.email } : null;
}

// Guest-facing owner tools (guests, RSVPs, check-in, orders) only work on a live invitation.
export const isLive = (inv: { status: string }): boolean => inv.status === 'live';

const DESIGNER_LOCKED = 'Your designer is working on this invitation. Request changes from your order page.';

// Wraps a router so no manage write can forget it: 409 while inv.lock is 'all', and a successful write before
// the invitation is live stamps updated_at (cleanup removes idle drafts).
export async function manageWrite(db: D1Database, request: Request, handle: () => Promise<Response>): Promise<Response> {
  if (request.method !== 'POST' || !/^\/api\/(invitations|promo)\/manage(\/|$)/.test(new URL(request.url).pathname)) return handle();
  let inv: any;
  try {
    inv = await findManagedInvitation(db, request);
  } catch (e) {
    console.error('manage write check failed:', e);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
  if (inv?.lock === 'all') return Response.json({ error: DESIGNER_LOCKED }, { status: 409 });
  const res = await handle();
  if (inv && inv.stage !== 'live' && res.ok) {
    // The write already succeeded, so a failed stamp is only logged
    await db.prepare('UPDATE invitations SET updated_at = ? WHERE id = ?').bind(new Date().toISOString(), inv.id).run()
      .catch((e) => console.error('updated_at stamp failed:', e));
  }
  return res;
}

// A custom order in these statuses is with the designer: nothing may be edited.
const DESIGNER_HAS_IT = ['payment_confirmed', 'in_production', 'for_review', 'revision_requested', 'completed'];

// The invitation a manage request may reach, with its stage and edit lock. null → caller answers 404.
// By manage token (draft, pending or live); by order reference + tracking token until the order is delivered,
// cancelled or refunded; or by a customer session plus X-Invitation-Id (delivered order with that email, live only).
export async function findManagedInvitation(db: D1Database, request: Request): Promise<any | null> {
  const inv = await reachable(db, request);
  if (!inv) return null;
  // shortcut: one extra query per manage request for the latest order; join it above if that ever matters.
  const order = inv.status === 'draft' ? null
    : await db.prepare('SELECT status, package_kind FROM orders WHERE product_id = ? ORDER BY id DESC LIMIT 1').bind(inv.id).first<any>();
  const lock = inv.status === 'draft' ? 'none'
    : order?.package_kind === 'custom' && DESIGNER_HAS_IT.includes(order.status) ? 'all' : 'names';
  return { ...inv, stage: inv.status as 'draft' | 'pending' | 'live', lock: lock as 'none' | 'names' | 'all' };
}

async function reachable(db: D1Database, request: Request): Promise<any | null> {
  const cols = 'i.*, d.slug AS design_slug, d.name AS design_name, d.layout_key, d.product_type, d.color_schemes AS design_color_schemes';
  const from = 'FROM invitations i JOIN products_designs d ON d.id = i.design_id';
  const editable = "i.status IN ('draft', 'pending', 'live')";
  const token = request.headers.get('X-Manage-Token');
  if (token) {
    const inv = await db.prepare(`SELECT ${cols} ${from} WHERE i.manage_token_hash = ? AND ${editable}`).bind(await sha256(token)).first<any>();
    if (inv) return inv;
  }
  const reference = request.headers.get('X-Order-Reference');
  const orderToken = request.headers.get('X-Order-Token');
  if (reference && orderToken) {
    const inv = await db.prepare(
      `SELECT ${cols} ${from} JOIN orders o ON o.product_id = i.id WHERE o.reference = ? AND o.tracking_token_hash = ?
       AND o.status NOT IN ('delivered', 'cancelled', 'refunded') AND ${editable}`,
    ).bind(reference, await sha256(orderToken)).first<any>();
    if (inv) return inv;
  }
  const idText = request.headers.get('X-Invitation-Id') ?? '';
  const session = await customerFromToken(db, request.headers.get('X-Customer-Token'));
  if (!session || !/^[1-9]\d{0,14}$/.test(idText)) return null;
  return db.prepare(
    `SELECT ${cols} ${from} WHERE i.id = ? AND i.status = 'live'
     AND EXISTS (SELECT 1 FROM orders o WHERE o.product_id = i.id AND lower(o.customer_email) = ? AND o.status = 'delivered')`,
  ).bind(Number(idText), session.email).first<any>();
}
