/// <reference types="@cloudflare/workers-types" />
// Public order page API: view an order, upload a GCash receipt, find an order by reference + email, the GCash QR.
import { sha256 } from '../../../server/crypto';
import { decodeSegment } from '../../../server/guest-invitation';
import { decodeImage } from '../../../server/images';
import { notify } from '../../../server/order-emails';
import { verifyOrderView, signOrderView } from '../../../server/order-view';
import { expireIfOverdue, move, sqlUtcToIso } from '../../../server/orders';
import { loadPaymentSettings, paymentInstructions } from '../../../server/payments';
import { proofList, streamProof } from '../../../server/proofs';
import { SECURITY_HEADERS } from '../../../server/security-headers';
import { turnstileError } from '../../../server/turnstile';
import { LIMITS } from '../../../shared/invitation-fields';
import { occasionOf } from '../../../shared/occasions';
import { CUSTOMER_MESSAGE, CUSTOMER_MESSAGE_CUSTOM, CUSTOMER_STATUS_LABEL, type OrderStatus } from '../../../shared/order-status';

interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  TURNSTILE_SECRET_KEY?: string;
  JWT_SECRET?: string;
}

const json = (data: unknown, status = 200) => Response.json(data, { status });
const NOT_FOUND = () => json({ error: 'Order not found.' }, 404);
const parse = (s: string, fallback: unknown) => { try { return JSON.parse(s); } catch { return fallback; } };
type Ctx = EventContext<Env, any, any>;
const NOT_WAITING = () => json({ error: "This order isn't waiting for your review." }, 409);
const ORDER_SQL ='SELECT o.*, i.slug, i.details, d.name AS design_name, d.product_type FROM orders o LEFT JOIN invitations i ON i.id = o.product_id LEFT JOIN products_designs d ON d.id = i.design_id WHERE o.reference = ?';

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname.replace(/\/+$/, '')}`;
  try {
    if (route === 'GET /api/orders/gcash-qr') {
      const key = (await loadPaymentSettings(env.DB)).qrKey;
      const obj = key && await env.PHOTOS.get(key);
      if (!obj) return json({ error: 'Not found.' }, 404);
      return new Response(obj.body, { headers: { ...SECURITY_HEADERS, 'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream', 'Cache-Control': 'public, max-age=300' } });
    }
    if (route === 'POST /api/orders/lookup') return await lookup(request, env);

    const m = route.match(/^(GET|POST) \/api\/orders\/([^/]+)(?:\/(receipt|review|proofs\/(\d+)))?$/);
    const [, method, ref, sub, proofId] = m ?? [];
    const handler = method === 'GET' && !sub ? view
      : method === 'GET' && proofId ? (c: Ctx, o: any) => proof(c, o, Number(proofId))
      : method === 'POST' && sub === 'receipt' ? receipt
      : method === 'POST' && sub === 'review' ? review : null;
    if (!handler) return json({ error: 'Not found.' }, 404);
    const order = await authorized(request, env, decodeSegment(ref) ?? '');
    if (!order) return NOT_FOUND();
    return await handler(context, order);
  } catch (e) {
    console.error('orders API error:', e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
};

// X-Order-Token is the emailed tracking token or a lookup view token, and must belong to this reference.
async function authorized(request: Request, env: Env, reference: string): Promise<any | null> {
  const token = request.headers.get('X-Order-Token');
  if (!token) return null;
  const order = await env.DB.prepare(ORDER_SQL).bind(reference).first<any>();
  if (!order) return null;
  if (order.tracking_token_hash && order.tracking_token_hash === await sha256(token)) return order;
  if (env.JWT_SECRET && await verifyOrderView(token, env.JWT_SECRET, new Date()) === order.id) return order;
  return null;
}

async function view(context: EventContext<Env, any, any>, order: any): Promise<Response> {
  const { request, env } = context;
  if (await expireIfOverdue(env.DB, env.PHOTOS, { ...order, invitation_id: order.product_id }, new Date())) {
    context.waitUntil(notify(env.DB, request, order.id, 'cancelled'));
    order = await env.DB.prepare(ORDER_SQL).bind(order.reference).first<any>();
  }
  const status = order.status as OrderStatus;
  const { results: events } = await env.DB.prepare('SELECT at, kind, to_status, note FROM order_events WHERE order_id = ? AND visible = 1 ORDER BY at, id').bind(order.id).all<any>();
  const rejection = status === 'pending_payment'
    ? await env.DB.prepare("SELECT note FROM payments WHERE order_id = ? AND status = 'rejected' ORDER BY id DESC LIMIT 1").bind(order.id).first<any>()
    : null;
  return json({
    reference: order.reference, status, statusLabel: CUSTOMER_STATUS_LABEL[status] ?? status, message: (order.package_kind === 'custom' ? CUSTOMER_MESSAGE_CUSTOM[status] : undefined) ?? CUSTOMER_MESSAGE[status] ?? '',
    packageKind: order.package_kind ?? 'template', productType: order.product_type ?? null,
    title: occasionOf(order.product_type)?.title(parse(order.details, {})) ?? '', designName: order.design_name ?? '', packageName: order.package_name ?? 'Standard',
    amountCentavos: order.amount_centavos, promoCode: order.promo_code ?? null, discountCentavos: order.promo_code ? order.discount_centavos : 0, subtotalCentavos: order.amount_centavos + (order.promo_code ? order.discount_centavos : 0), deadline: order.payment_deadline, createdAt: sqlUtcToIso(order.created_at),
    events: (events || []).map((e) => ({ at: e.at, label: e.kind === 'status' ? CUSTOMER_STATUS_LABEL[e.to_status as OrderStatus] ?? e.to_status : 'Update', note: e.note })),
    payment: status === 'pending_payment'
      ? paymentInstructions(await loadPaymentSettings(env.DB), { reference: order.reference, amountCentavos: order.amount_centavos, paymentDeadline: order.payment_deadline })
      : null,
    lastRejection: rejection?.note ?? null,
    ...(status === 'delivered' && order.slug ? { guestUrl: `${new URL(request.url).origin}/i/${order.slug}` } : {}),
    ...(order.package_kind === 'custom' ? { proofs: (await proofList(env.DB, order.id)).map(({ createdBy: _, ...p }) => p) } : {}),
  });
}

async function proof(context: Ctx, order: any, proofId: number): Promise<Response> {
  return await streamProof(context.env.DB, context.env.PHOTOS, order.id, proofId, order.reference) ?? json({ error: 'Proof not found.' }, 404);
}

// The customer approves the proof (→ Completed) or asks for changes (→ Revision Requested). Custom orders in For Review only.
async function review(context: Ctx, order: any): Promise<Response> {
  const { request, env } = context;
  if (order.package_kind !== 'custom' || order.status !== 'for_review') return NOT_WAITING();
  const b: any = (await request.json().catch(() => null)) ?? {};
  const note = typeof b.note === 'string' ? b.note.trim() : '';
  if (b.decision !== 'approve' && b.decision !== 'changes') return json({ error: 'Choose to approve the design or request changes.' }, 400);
  if ((b.note != null && typeof b.note !== 'string') || note.length > 1000 || (b.decision === 'changes' && !note)) {
    return json({ error: 'Please tell us what to change (up to 1,000 characters).' }, 400);
  }
  if (!Number.isInteger(b.proofId)) return json({ error: 'Please reload and review the latest proof.' }, 400);
  const to = b.decision === 'approve' ? 'completed' : 'revision_requested';
  // Guarded: of two concurrent decisions only the first moves the order, and only for the latest proof (a stale tab can't approve an old one)
  const [upd] = await env.DB.batch(move(env.DB, order.id, 'for_review', to, { actor: 'customer', note: note || undefined, visible: true }, new Date().toISOString(),
    " AND package_kind = 'custom' AND ?5 = (SELECT MAX(id) FROM order_proofs WHERE order_id = orders.id)", [b.proofId]));
  if (!upd.meta.changes) {
    const latest = await env.DB.prepare("SELECT MAX(p.id) AS id FROM order_proofs p JOIN orders o ON o.id = p.order_id WHERE p.order_id = ? AND o.status = 'for_review'").bind(order.id).first<any>();
    return latest?.id != null && latest.id !== b.proofId ? json({ error: 'A newer proof is waiting for your review. Please reload.' }, 409) : NOT_WAITING();
  }
  context.waitUntil(notify(env.DB, request, order.id, 'review', { decision: b.decision, note }));
  return json({ ok: true, status: to });
}


async function receipt(context: EventContext<Env, any, any>, order: any): Promise<Response> {
  const { request, env } = context;
  const now = new Date();
  if (order.status === 'payment_verification') return json({ error: 'We already have your receipt and are checking your payment.' }, 409);
  if (order.status !== 'pending_payment') return json({ error: 'This order is not waiting for payment.' }, 409);
  if (order.payment_deadline && Date.parse(order.payment_deadline) < now.getTime()) return json({ error: 'The payment deadline has passed.' }, 409);

  const body: any = await request.json().catch(() => ({}));
  const ref = body.customerReference ?? '';
  if (typeof ref !== 'string' || ref.trim().length > LIMITS.paymentRef) return json({ error: `The GCash reference number is too long (max ${LIMITS.paymentRef}).` }, 400);
  // Paid on Raket.ph: the buyer gives their Raket order number instead of a receipt image; the team matches it against Raket sales.
  let raket: string | null = null;
  if (body.raketOrder !== undefined) {
    raket = typeof body.raketOrder === 'string' ? body.raketOrder.trim().toUpperCase() : '';
    if (!/^[A-Z0-9#-]{3,40}$/.test(raket)) return json({ error: 'Enter your Raket order number as shown on your Raket receipt.' }, 400);
    const used = await env.DB.prepare('SELECT 1 FROM payments WHERE customer_reference = ?').bind(`Raket ${raket}`).first();
    if (used) return json({ error: 'This Raket order number was already used. Message us if this is a mistake.' }, 409);
  }
  const img = raket ? null : decodeImage(body.image, LIMITS.receiptBytes);
  if (img === 'size') return json({ error: 'The receipt image is too large (max 5 MB).' }, 400);
  if (img === 'type') return json({ error: 'The receipt must be a JPEG, PNG or WebP image.' }, 400);

  const key = img ? `receipts/${order.id}/${now.getTime()}-${crypto.randomUUID().slice(0, 8)}.${img.ext}` : null;
  if (img && key) await env.PHOTOS.put(key, img.bytes, { httpMetadata: { contentType: `image/${img.type}` } });
  const at = now.toISOString();
  let moved = false;
  try {
    // One transaction: the order moves only if still pending and before its deadline, and the payment row only if it moved
    const [upd] = await env.DB.batch([
      ...move(env.DB, order.id, 'pending_payment', 'payment_verification', { actor: 'customer', note: raket ? 'Raket order number given' : 'GCash receipt uploaded' }, at,
        ' AND (payment_deadline IS NULL OR payment_deadline >= ?5)', [at]),
      env.DB.prepare("INSERT INTO payments (order_id, provider, amount_centavos, status, customer_reference, receipt_key, submitted_at) SELECT ?, ?, ?, 'submitted', ?, ?, ? WHERE changes() = 1")
        .bind(order.id, order.provider, order.amount_centavos, raket ? `Raket ${raket}` : ref.trim() || null, key, at),
    ]);
    moved = upd.meta.changes > 0;
  } finally {
    if (!moved && key) await env.PHOTOS.delete(key);
  }
  if (!moved) return json({ error: 'This order is no longer waiting for payment. Reload the page.' }, 409);
  context.waitUntil(notify(env.DB, request, order.id, 'receipt'));
  return json({ ok: true, status: 'payment_verification' });
}

async function lookup(request: Request, env: Env): Promise<Response> {
  if (!env.JWT_SECRET) return json({ error: 'Server misconfigured' }, 500);
  const body: any = await request.json().catch(() => ({}));
  const spam = await turnstileError(request, env.TURNSTILE_SECRET_KEY, body.turnstileToken);
  if (spam) return spam;
  const order = await env.DB.prepare('SELECT id, reference FROM orders WHERE reference = ? AND lower(customer_email) = ?')
    .bind(String(body.reference ?? '').trim().toUpperCase(), String(body.email ?? '').trim().toLowerCase()).first<any>();
  if (!order) return NOT_FOUND();
  return json({ reference: order.reference, viewToken: await signOrderView(order.id, env.JWT_SECRET, new Date()) });
}
