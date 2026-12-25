// One order: header, receipts with Approve/Reject, invitation preview, actions, assignment, notes and timeline.
// Buttons follow server/permissions; the server enforces every action again.
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { can } from '../../server/permissions';
import { LIMITS } from '../../shared/invitation-fields';
import type { InvitationStyle } from '../../shared/invitation-style';
import { isSafeLink } from '../../shared/links';
import { optimizeImage } from '../components/admin/images';
import { STATUS_LABEL, type OrderStatus } from '../../shared/order-status';
import { peso, useInvitationFonts } from '../invitations/kit';
import { resolveCoverIndex } from '../invitations/style-render';
import { viewEvents, type AttirePhoto, type WishItem } from '../invitations/event-view';
import type { Extras } from '../../shared/extras';
import { Button, Card, Select, Spinner, StatusPill, TextArea, TextField } from '../ui';
import { fmtDate, fmtManila, type Session } from './api';

const InvitationView = lazy(() => import('../invitations/InvitationView'));

type Payment = { id: number; status: string; amountCentavos: number; customerReference: string | null; submittedAt: string; verifiedBy: string | null; verifiedAt: string | null; adminReference: string | null; note: string | null; receiptUrl?: string };
type Detail = {
  order: { id: number; reference: string; status: OrderStatus; title: string; designName: string; amountCentavos?: number; promoCode?: string | null; discountCentavos?: number; packageKey?: string | null; packageName?: string; packageKind?: string; tier?: string; designerNotes?: string | null; createdAt: string; paymentDeadline: string | null; deliveredAt: string | null; assignedTo: string | null };
  assignees?: { email: string; name: string }[];
  compPackages?: { key: string; name: string; tier: string; kind: string; priceCentavos: number }[];
  customerId?: number | null;
  customer: { name: string; email?: string; phone?: string };
  invitation: { slug: string; status: string; layoutKey: string; colorScheme: any; style?: InvitationStyle; details: any; photos: string[]; giftQr?: string | null; logo?: string | null; extras?: Extras; attirePhotos?: AttirePhoto[]; giftItems?: WishItem[]; guestPhotos?: string[] } | null;
  payments: Payment[];
  proofs?: Proof[];
  events: { at: string; actor: string; kind: string; from: string | null; to: string | null; note: string | null; visible: boolean }[];
  allowedNext: OrderStatus[];
};
// Moves made with the `status` action; delivered/refunded/payment moves have their own controls
type Proof = { id: number; round: number; kind: 'file' | 'link'; url?: string; message: string | null; createdBy: string; createdAt: string };
const MAX_PROOF = 10_000_000;
const STATUS_MOVES: OrderStatus[] = ['in_production', 'for_review', 'revision_requested', 'completed', 'cancelled'];
const label = (s: string | null) => (s ? STATUS_LABEL[s as OrderStatus] ?? s : '');

// Fetched with the bearer token; the site CSP blocks blob: URLs, so it arrives as a data: URL (nothing to revoke).
function Receipt({ session, url }: { session: Session; url: string }) {
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let stale = false;
    session.image(url).then((s) => { if (!stale) setSrc(s); }, (e: Error) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [session, url]);
  if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
  if (!src) return <p className="flex items-center gap-2 text-sm text-slate-600"><Spinner /> Loading receipt…</p>;
  return (
    <div>
      <img src={src} alt="GCash receipt" className={`${expanded ? '' : 'max-h-[32rem] '}w-auto max-w-full rounded-control border border-slate-200`} />
      <button type="button" onClick={() => setExpanded(!expanded)} className="mt-1 text-xs font-semibold text-brand-800 underline">{expanded ? 'Shrink' : 'Expand'}</button>
    </div>
  );
}

// A file proof arrives as a data: URL (bearer fetch); images show inline, a PDF gets a Download link.
function ProofFile({ session, orderId, proof }: { session: Session; orderId: number; proof: Proof }) {
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let stale = false;
    session.image(`/api/admin/orders/${orderId}/proofs/${proof.id}`).then((s) => { if (!stale) setSrc(s); }, (e: Error) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [session, orderId, proof.id]);
  if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
  if (!src) return <p className="flex items-center gap-2 text-sm text-slate-600"><Spinner /> Loading proof…</p>;
  if (src.startsWith('data:application/pdf')) return <a href={src} download={`proof-round-${proof.round}.pdf`} className="text-sm font-semibold text-brand-800 underline">Download PDF</a>;
  return <img src={src} alt={`Proof round ${proof.round}`} className="max-h-[32rem] w-auto max-w-full rounded-control border border-slate-200" />;
}

function ProofUploader({ busy, send }: { busy: boolean; send: (body: Record<string, unknown>) => Promise<boolean> }) {
  const [mode, setMode] = useState<'file' | 'link'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');
  const [reading, setReading] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    const body: Record<string, unknown> = {};
    if (message.trim()) body.message = message.trim();
    if (mode === 'link') {
      const u = link.trim();
      if (!u.startsWith('https://') || !isSafeLink(u)) return setErr('Enter a valid link that starts with https://');
      body.url = u;
    } else {
      if (!file) return setErr('Choose a file.');
      setReading(true);
      try {
        if (file.type === 'application/pdf') {
          if (file.size > MAX_PROOF) return setErr('The PDF is over 10 MB.');
          body.file = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(new Error()); r.readAsDataURL(file); });
        } else if (/^image\/(jpeg|png|webp)$/.test(file.type)) body.file = await optimizeImage(file, 2400, 2400, 0.9);
        else return setErr('Use a JPEG, PNG, WebP or PDF file.');
      } catch { return setErr('The file could not be read.'); } finally { setReading(false); }
    }
    if (await send({ action: 'proof', ...body })) { setFile(null); setLink(''); setMessage(''); setInputKey((k) => k + 1); }
  }
  return (
    <form className="mt-3 space-y-3" onSubmit={submit}>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant={mode === 'file' ? 'primary' : 'secondary'} onClick={() => setMode('file')}>File</Button>
        <Button type="button" size="sm" variant={mode === 'link' ? 'primary' : 'secondary'} onClick={() => setMode('link')}>Link</Button>
      </div>
      {mode === 'file'
        ? <label className="block text-sm font-medium text-slate-800">Proof file (JPEG, PNG, WebP or PDF up to 10 MB)
            <input key={inputKey} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 block text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        : <TextField label="Proof link (https://)" type="url" value={link} onChange={(e) => setLink(e.target.value)} />}
      <TextArea label="Message to the customer (optional)" rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} hint={`${message.length}/1000`} />
      {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
      <Button type="submit" loading={busy || reading} disabled={busy || reading}>Send proof to customer</Button>
    </form>
  );
}

type Confirm = { kind: 'reject'; paymentId: number } | { kind: 'refund' } | { kind: 'cancel' } | { kind: 'comp' };
const tierName = (t?: string) => (t === 'premium' ? 'Premium' : 'Standard');

// The invitation preview, with its photos fetched through the signed-in admin route: before an invitation is live the public
// /photos/ address answers "not found", and asking it early would leave a broken image in the browser after it goes live.
function Preview({ session, orderId, invitation }: { session: Session; orderId: number; invitation: NonNullable<Detail['invitation']> }) {
  const keys = [...invitation.photos, invitation.giftQr, invitation.logo].filter((k): k is string => !!k);
  const [src, setSrc] = useState<Record<string, string> | null>(null);
  const wanted = keys.join('|');
  useEffect(() => {
    let stale = false;
    Promise.all(keys.map((k) => session.image(`/api/admin/orders/${orderId}/photo?key=${encodeURIComponent(k)}`).then((u) => [k, u] as const, () => [k, ''] as const)))
      .then((pairs) => { if (!stale) setSrc(Object.fromEntries(pairs)); });
    return () => { stale = true; };
  }, [session, orderId, wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!src) return <p className="flex items-center gap-2 p-4 text-sm text-slate-600"><Spinner /> Loading preview…</p>;
  const at = (k?: string | null) => (k && src[k]) || undefined;
  const photos = invitation.photos.map((k) => at(k)).filter((u): u is string => !!u);
  return (
    <InvitationView layoutKey={invitation.layoutKey} scheme={invitation.colorScheme} details={invitation.logo && at(invitation.logo) ? { ...invitation.details, logo: at(invitation.logo) } : invitation.details}
      photos={photos} style={resolveCoverIndex(invitation.style ?? {}, invitation.photos.filter((k) => at(k)))} giftQr={at(invitation.giftQr)} events={viewEvents(invitation)} />
  );
}

export default function OrderDetail({ session, id }: { session: Session; id: number }) {
  useInvitationFonts();
  const role = session.user.role;
  const [data, setData] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [adminRef, setAdminRef] = useState('');
  const [assignTo, setAssignTo] = useState('');
  const [note, setNote] = useState('');
  const [comp, setComp] = useState({ key: '', waive: false, reason: '' });
  const dialog = useRef<HTMLDialogElement>(null);
  // The confirmation opens as a modal over the page, wherever the button was, with the text box focused
  useEffect(() => { const d = dialog.current; if (confirm && d && !d.open) d.showModal(); if (!confirm && d?.open) d.close(); }, [confirm]);

  const load = useCallback(() => session.api<Detail>(`/api/admin/orders/${id}`).then(setData, (e: Error) => setLoadError(e.message)), [session, id]);
  useEffect(() => { load(); }, [load]);

  // Every action re-fetches the order, success or not, so the page shows what the server now has
  async function run(body: Record<string, unknown>, done?: (r: any) => string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await session.api(`/api/admin/orders/${id}`, body);
      setNotice(done ? done(r) : 'Saved.');
      setConfirm(null);
      setConfirmText('');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      return false;
    } finally {
      await load();
      setBusy(false);
    }
  }

  if (loadError && !data) return <p role="alert" className="text-sm font-medium text-red-700">{loadError} <a href="#/orders" className="underline">Back to orders</a></p>;
  if (!data) return <p className="flex items-center gap-2 text-sm text-slate-600"><Spinner /> Loading order…</p>;
  const { order, customer, invitation, payments, events, allowedNext } = data;
  const guestLink = invitation && `${window.location.origin}/i/${invitation.slug}`;
  const reviewable = order.status === 'payment_verification' && can(role, 'payments.review');
  const custom = order.packageKind === 'custom';
  const canProof = custom && can(role, 'orders.work') && (order.status === 'in_production' || order.status === 'revision_requested');
  const changeRequest = order.status === 'revision_requested' ? [...events].reverse().find((e) => e.visible && e.to === 'revision_requested' && e.note) : undefined;
  const moves = STATUS_MOVES.filter((s) => allowedNext.includes(s));
  const unpaid = order.status === 'pending_payment' || order.status === 'payment_verification';
  const compOptions = (data.compPackages ?? []).filter((p) => p.kind === (order.packageKind ?? 'template'));
  const canComp = can(role, 'orders.refund') && order.status !== 'cancelled' && order.status !== 'refunded' && compOptions.length > 0;
  const compPkg = compOptions.find((p) => p.key === comp.key);
  const compWaive = comp.waive && unpaid;
  const compTitle = compWaive ? 'Give this order free?' : `Upgrade to ${compPkg?.name ?? ''} at no charge?`;

  function submitConfirm() {
    if (!confirm) return;
    const text = confirmText.trim();
    if (confirm.kind === 'reject') run({ action: 'reject', paymentId: confirm.paymentId, reason: text }, () => 'Payment rejected; the customer was asked for a new receipt.');
    else if (confirm.kind === 'comp') run({ action: 'comp', packageKey: comp.key, waive: compWaive, reason: comp.reason.trim() },
      () => (compWaive ? `Payment waived: the order is free with ${compPkg?.name}.` : `Upgraded to ${compPkg?.name} at no charge.`)).then((ok) => { if (ok) setComp({ key: '', waive: false, reason: '' }); });
    else if (confirm.kind === 'refund') run({ action: 'refund', ...(text && { note: text }) }, () => 'Order refunded.');
    else run({ action: 'status', to: 'cancelled', ...(text && { note: text }) }, () => 'Order cancelled.');
  }

  return (
    <div className="space-y-5">
      <a href="#/orders" className="text-sm font-semibold text-brand-800 hover:underline">← Orders</a>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-2xl font-bold">{order.reference}</h1>
          <StatusPill status={order.status} />
          {order.amountCentavos != null && <span className="ml-auto text-xl font-semibold">{peso(order.amountCentavos)}</span>}
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div><dt className="inline text-slate-500">Order: </dt><dd className="inline">{order.title || '—'} · {order.designName}</dd></div>
          {order.promoCode && <div><dt className="inline text-slate-500">Promo code: </dt><dd className="inline font-mono">{order.promoCode}</dd></div>}
          {order.promoCode && <div><dt className="inline text-slate-500">Discount: </dt><dd className="inline">−{peso(order.discountCentavos ?? 0)}</dd></div>}
          <div><dt className="inline text-slate-500">Tier: </dt><dd className="inline">{order.tier === 'premium' ? 'Premium' : 'Standard'}</dd></div>
          <div><dt className="inline text-slate-500">Customer: </dt><dd className="inline">
            {data.customerId && customer.name && can(role, 'customers.view')
              ? <><a href={`#/customers/${data.customerId}`} className="text-brand-800 underline">{customer.name}</a>{[customer.email, customer.phone].filter(Boolean).map((s) => ` · ${s}`).join('')}</>
              : [customer.name, customer.email, customer.phone].filter(Boolean).join(' · ') || '—'}
          </dd></div>
          <div><dt className="inline text-slate-500">Created: </dt><dd className="inline">{fmtDate(order.createdAt)}</dd></div>
          <div><dt className="inline text-slate-500">Payment deadline: </dt><dd className="inline">{fmtDate(order.paymentDeadline)}</dd></div>
          {order.deliveredAt && <div><dt className="inline text-slate-500">Delivered: </dt><dd className="inline">{fmtDate(order.deliveredAt)}</dd></div>}
          {order.status === 'delivered' && guestLink && <div className="sm:col-span-2"><dt className="inline text-slate-500">Guest link: </dt><dd className="inline"><a href={guestLink} target="_blank" rel="noreferrer" className="break-all text-brand-800 underline">{guestLink}</a></dd></div>}
          {invitation && <div className="sm:col-span-2"><dt className="inline text-slate-500">Invitation: </dt><dd className="inline"><a href="#/invitations" className="text-brand-800 underline">Invitations &amp; RSVPs</a> (/i/{invitation.slug})</dd></div>}
        </dl>
      </Card>

      {custom && (
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-900">Custom design</span>
            <span className="text-sm font-semibold">{order.packageName}</span>
          </div>
          <h2 className="mt-3 font-display text-lg font-semibold">Designer notes</h2>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{order.designerNotes || '—'}</p>
        </Card>
      )}

      {/* Fixed to the bottom of the screen, so the result shows next to whichever button was pressed */}
      <div aria-live="polite" className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-xl space-y-2">
        {notice && <p role="status" className="flex items-start gap-3 rounded-control bg-emerald-50 px-4 py-3 text-sm text-emerald-900 shadow-lg ring-1 ring-emerald-200"><span className="flex-1">{notice}</span><button type="button" onClick={() => setNotice('')} className="font-semibold underline">Dismiss</button></p>}
        {error && !confirm && <p role="alert" className="flex items-start gap-3 rounded-control bg-red-50 px-4 py-3 text-sm font-medium text-red-800 shadow-lg ring-1 ring-red-200"><span className="flex-1">{error}</span><button type="button" onClick={() => setError('')} className="font-semibold underline">Dismiss</button></p>}
      </div>

      <dialog ref={dialog} aria-labelledby="confirm-title" onClose={() => { setConfirm(null); setConfirmText(''); }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-card border border-red-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/40">
      {confirm && (
        <form method="dialog" className="p-5" onSubmit={(e) => { e.preventDefault(); if (!busy && !(confirm.kind === 'reject' && !confirmText.trim())) submitConfirm(); }}>
          <h2 id="confirm-title" className="font-display text-lg font-semibold">{confirm.kind === 'comp' ? compTitle : confirm.kind === 'reject' ? 'Reject this payment?' : confirm.kind === 'refund' ? 'Refund this order?' : 'Cancel this order?'}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {confirm.kind === 'comp' ? `${compPkg?.name} (${tierName(compPkg?.tier)}) unlocks its features on the invitation${compWaive ? '; the amount becomes ₱0 and the order moves on as paid' : '; the amount stays the same'}. Reason: ${comp.reason.trim()}`
              : confirm.kind === 'reject' ? 'The order goes back to Pending Payment and the customer is emailed the reason.'
              : confirm.kind === 'refund' ? 'The invitation goes offline. Refund the customer in GCash first. This cannot be undone.'
                : 'The customer is emailed and the order cannot be reopened.'}
          </p>
          {confirm.kind !== 'comp' && <div className="mt-3">
            <TextArea label={confirm.kind === 'reject' ? 'Reason (shown to the customer)' : 'Note (shown to the customer)'} rows={3} required={confirm.kind === 'reject'}
              maxLength={confirm.kind === 'reject' ? LIMITS.rejectReason : 1000} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoFocus />
          </div>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" variant="danger" loading={busy} disabled={confirm.kind === 'reject' && !confirmText.trim()}>
              {confirm.kind === 'comp' ? (compWaive ? 'Give it free' : 'Confirm upgrade') : confirm.kind === 'reject' ? 'Reject payment' : confirm.kind === 'refund' ? 'Confirm refund' : 'Cancel order'}
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => { setConfirm(null); setConfirmText(''); }}>Go back</Button>
          </div>
          {error && <p role="alert" className="mt-3 rounded-control bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</p>}
        </form>
      )}
      </dialog>

      {/* Payments are admin-only; the API sends none to other roles */}
      {can(role, 'payments.review') && <Card>
        <h2 className="font-display text-lg font-semibold">GCash payments</h2>
        {payments.length === 0 ? <p className="mt-2 text-sm text-slate-600">No receipt uploaded yet.</p> : (
          <ul className="mt-3 space-y-5">
            {[...payments].reverse().map((p) => (
              <li key={p.id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
                <p className="text-sm">
                  <span className="font-semibold capitalize">{p.status}</span> · {peso(p.amountCentavos)} · submitted {fmtDate(p.submittedAt)}
                  {p.customerReference && <> · customer ref <span className="font-mono">{p.customerReference}</span></>}
                </p>
                {p.verifiedBy && <p className="text-xs text-slate-600">Reviewed by {p.verifiedBy} on {fmtDate(p.verifiedAt)}{p.adminReference && <> · ref <span className="font-mono">{p.adminReference}</span></>}{p.note && <> · {p.note}</>}</p>}
                {p.receiptUrl && <Receipt session={session} url={p.receiptUrl} />}
                {reviewable && p.status === 'submitted' && (
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="w-56"><TextField label="Admin reference (optional)" maxLength={LIMITS.paymentRef} value={adminRef} onChange={(e) => setAdminRef(e.target.value)} /></div>
                    <Button loading={busy} onClick={async () => { if (await run({ action: 'approve', paymentId: p.id, adminReference: adminRef.trim() }, () => 'Payment approved.')) setAdminRef(''); }}>Approve</Button>
                    <Button variant="danger" disabled={busy} onClick={() => { setConfirm({ kind: 'reject', paymentId: p.id }); setConfirmText(''); }}>Reject</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>}

      {custom && (canProof || (data.proofs?.length ?? 0) > 0) && (
        <Card>
          <h2 className="font-display text-lg font-semibold">Design proofs</h2>
          {changeRequest && (
            <div className="mt-3 rounded-control bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p className="font-semibold">Customer asked for changes ({fmtManila(changeRequest.at)})</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{changeRequest.note}</p>
            </div>
          )}
          {canProof && <ProofUploader busy={busy} send={(b) => run(b, () => 'Proof sent to the customer.')} />}
          {(data.proofs?.length ?? 0) > 0 && (
            <ul className="mt-4 space-y-4">
              {[...data.proofs!].reverse().map((p) => (
                <li key={p.id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
                  <p className="text-sm"><span className="font-semibold">Round {p.round}</span> · {p.createdBy} · {fmtManila(p.createdAt)}</p>
                  {p.message && <p className="whitespace-pre-wrap break-words text-sm">{p.message}</p>}
                  {p.kind === 'link' && p.url
                    ? <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-brand-800 underline">Open link</a>
                    : <ProofFile session={session} orderId={id} proof={p} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {(moves.length > 0 || allowedNext.includes('delivered') || allowedNext.includes('refunded')) && (
        <Card>
          <h2 className="font-display text-lg font-semibold">Actions</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {moves.filter((s) => s !== 'cancelled').map((s) => (
              <Button key={s} variant="secondary" disabled={busy} onClick={() => run({ action: 'status', to: s }, () => `Moved to ${label(s)}.`)}>Move to {label(s)}</Button>
            ))}
            {allowedNext.includes('delivered') && (
              <Button disabled={busy} onClick={() => run({ action: 'deliver' }, (r) => (r.emailed ? 'Delivered; the customer was emailed the guest link.' : 'Delivered. Email is off, so send the customer the guest link yourself.'))}>Deliver</Button>
            )}
            {allowedNext.includes('refunded') && <Button variant="danger" disabled={busy} onClick={() => { setConfirm({ kind: 'refund' }); setConfirmText(''); }}>Refund</Button>}
            {moves.includes('cancelled') && <Button variant="danger" disabled={busy} onClick={() => { setConfirm({ kind: 'cancel' }); setConfirmText(''); }}>Cancel order</Button>}
          </div>
        </Card>
      )}

      {canComp && (
        <Card>
          <h2 className="font-display text-lg font-semibold">Complimentary package</h2>
          <p className="mt-1 text-sm text-slate-600">Give this order another package at no extra charge. The invitation gets that package's features at once.</p>
          <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); if (compPkg && comp.reason.trim()) { setError(''); setConfirm({ kind: 'comp' }); } }}>
            <Select label="Package" required value={comp.key} onChange={(e) => setComp({ ...comp, key: e.target.value })}>
              <option value="">Choose…</option>
              {compOptions.map((p) => <option key={p.key} value={p.key}>{p.name} · {tierName(p.tier)}{p.key === order.packageKey ? ' (current)' : ''}</option>)}
            </Select>
            {unpaid && (
              <label className="flex items-center gap-2 text-sm text-slate-800">
                <input type="checkbox" checked={comp.waive} onChange={(e) => setComp({ ...comp, waive: e.target.checked })} /> Waive payment (free order)
              </label>
            )}
            <TextArea label="Reason (kept internal)" rows={2} maxLength={300} required value={comp.reason} onChange={(e) => setComp({ ...comp, reason: e.target.value })} hint={`${comp.reason.length}/300`} />
            <Button type="submit" variant="secondary" disabled={busy || !compPkg || !comp.reason.trim() || (!compWaive && compPkg.key === order.packageKey)}>
              {compWaive ? 'Give this order free' : 'Upgrade at no charge'}
            </Button>
          </form>
        </Card>
      )}

      {invitation && (
        <Card>
          <h2 className="font-display text-lg font-semibold">Invitation preview</h2>
          <div className="mt-3 max-h-[40rem] overflow-y-auto rounded-control border border-slate-200">
            <Suspense fallback={<p className="flex items-center gap-2 p-4 text-sm text-slate-600"><Spinner /> Loading preview…</p>}>
              <Preview session={session} orderId={order.id} invitation={invitation} />
            </Suspense>
          </div>
        </Card>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {can(role, 'orders.assign') && (
          <Card>
            <h2 className="font-display text-lg font-semibold">Assignment</h2>
            <p className="mt-1 text-sm text-slate-600">Who is working on this order. Designers see the orders assigned to them, plus paid orders nobody has taken. It is only for your team: the customer is not told.</p>
            <p className="mt-2 text-sm">Assigned to <span className="font-semibold">{order.assignedTo ? (data.assignees?.find((a) => a.email === order.assignedTo)?.name ?? order.assignedTo) : 'nobody'}</span>.</p>
            <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run({ action: 'assign', email: assignTo }, (_, n = data.assignees?.find((a) => a.email === assignTo)?.name) => `Assigned to ${n ?? assignTo}.`)) setAssignTo(''); }}>
              <div className="min-w-48 flex-1">
                <Select label="Team member" required value={assignTo} onChange={(e) => setAssignTo(e.target.value)} hint="Only people with an admin account are listed.">
                  <option value="">Choose…</option>
                  {(data.assignees ?? []).filter((a) => a.email !== order.assignedTo).map((a) => <option key={a.email} value={a.email}>{a.name === a.email ? a.email : `${a.name} (${a.email})`}</option>)}
                </Select>
              </div>
              <Button type="submit" variant="secondary" disabled={busy || !assignTo}>Assign</Button>
            </form>
            {can(role, 'users.manage') && <p className="mt-2 text-xs text-slate-600">To assign someone new, add them under <a href="#/users" className="font-semibold text-brand-800 underline">Users</a> first.</p>}
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => run({ action: 'assign', email: session.user.email }, () => 'Assigned to you.')}>Assign to me</Button>
              {order.assignedTo && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run({ action: 'assign', email: null }, () => 'Unassigned.')}>Unassign</Button>}
            </div>
          </Card>
        )}
        {can(role, 'orders.work') && (
          <Card>
            <h2 className="font-display text-lg font-semibold">Add a note</h2>
            <form className="mt-3 space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await run({ action: 'note', body: note.trim() }, () => 'Note added.')) setNote(''); }}>
              <TextArea label="Internal note" rows={3} maxLength={1000} required value={note} onChange={(e) => setNote(e.target.value)} />
              <Button type="submit" variant="secondary" disabled={busy || !note.trim()}>Add note</Button>
            </form>
          </Card>
        )}
      </div>

      <Card>
        <h2 className="font-display text-lg font-semibold">Timeline</h2>
        <ol className="mt-3 space-y-3">
          {events.map((e, i) => (
            <li key={i} className="border-l-2 border-slate-200 pl-3 text-sm">
              <p className="text-xs text-slate-500">{fmtDate(e.at)} · {e.actor}{e.visible && ' · shown to customer'}</p>
              <p>{e.kind === 'status' ? <>{label(e.from) || 'Created'} → <span className="font-semibold">{label(e.to)}</span></> : <span className="font-semibold capitalize">{e.kind}</span>}{e.note && <> · {e.note}</>}</p>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
