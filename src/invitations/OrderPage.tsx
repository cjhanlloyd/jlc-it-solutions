// /order/<REF>#<token>: order status, payment instructions (QR code) and receipt upload.
// The emailed tracking token arrives in the hash once; it (or a /track view token) lives in sessionStorage per reference.
import React from 'react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { Button, Card, Spinner, StatusPill, TextArea, TextField } from '../ui';
import { isSafeLink } from '../../shared/links';
import { optimizeImage } from '../components/admin/images';
import { LIMITS } from '../../shared/invitation-fields';
import { Alert, Link, peso } from './kit';
import { timeLeft } from './countdown';
import { LookupForm, orderKey } from './TrackPage';
import { clearOrder, paidForStudio } from './studio/media-store';
import { whatHappensNext } from './editor/next-steps';
import { fromRaket } from './raket';

type Order = {
  reference: string; status: string; statusLabel: string; message: string; title: string; designName: string;
  amountCentavos: number; promoCode?: string | null; discountCentavos?: number; subtotalCentavos?: number; deadline: string | null; createdAt: string;
  events: { at: string; label: string; note: string | null }[];
  payment: { method: string; accountName: string; accountNumber: string; instructions: string; qrUrl: string; amountCentavos: number; reference: string; deadline: string | null } | null;
  lastRejection: string | null; guestUrl?: string;
  packageKind?: 'template' | 'custom'; productType?: string | null; proofs?: Proof[];
};
type Proof = { id: number | string; round: number; kind: 'file' | 'link'; url?: string; message: string; createdAt: string };

function takeToken(reference: string): string {
  let fromHash = '';
  try { fromHash = decodeURIComponent(window.location.hash.slice(1)); } catch { /* malformed hash: treat as no token */ }
  if (fromHash) {
    try { sessionStorage.setItem(orderKey(reference), fromHash); } catch { /* private mode: token kept in memory only */ }
    window.history.replaceState(null, '', window.location.pathname);
    return fromHash;
  }
  try { return sessionStorage.getItem(orderKey(reference)) || ''; } catch { return ''; }
}

const manila = (iso: string) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const when = (iso: string) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });

export default function OrderPage({ reference }: { reference: string }) {
  const [token, setToken] = React.useState(() => takeToken(reference));
  const [order, setOrder] = React.useState<Order | null | 'missing' | 'offline'>(null);
  const [now, setNow] = React.useState(Date.now());
  // Kept here, not in PaymentCard: a 409 usually means the reload drops the payment card.
  const [notice, setNotice] = React.useState('');

  const load = React.useCallback(async () => {
    if (!token) return;
    return fetch(`/api/orders/${encodeURIComponent(reference)}`, { headers: { 'X-Order-Token': token } })
      .then(async (res) => {
        if (res.status === 404) {
          try { sessionStorage.removeItem(orderKey(reference)); } catch { /* private mode */ }
          return setOrder('missing');
        }
        if (!res.ok) return setOrder('offline');
        setOrder(await res.json());
        setNow(Date.now());
      })
      .catch(() => setOrder('offline'));
  }, [reference, token]);

  React.useEffect(() => { load(); }, [load]);

  const pending = typeof order === 'object' && order?.status === 'pending_payment' ? order : null;
  const status = typeof order === 'object' ? order?.status : undefined;
  React.useEffect(() => { if (status && paidForStudio(status)) void clearOrder(reference); }, [status, reference]);
  React.useEffect(() => {
    if (!pending?.deadline) return;
    const id = setInterval(() => {
      setNow(Date.now());
      // The server cancels overdue orders when they are read, so reload once the deadline passes.
      if (!timeLeft(pending.deadline, Date.now())) load();
    }, 30_000);
    return () => clearInterval(id);
  }, [pending?.deadline, load]);

  if (!token || order === 'missing') {
    return (
      <div className="bg-slate-50 py-12 px-4 select-text">
        <div className="max-w-md mx-auto space-y-4">
          <h1 className="text-2xl font-extrabold text-slate-900 font-display">Find your order</h1>
          <p className="text-sm text-slate-600">
            {order === 'missing' ? 'This link has expired or is not valid on this device. ' : ''}
            Enter the email address you ordered with to see order {reference}.
          </p>
          <Card><LookupForm reference={reference} onFound={(t) => { setOrder(null); setToken(t); }} /></Card>
        </div>
      </div>
    );
  }
  if (order === null) return <div className="py-24 flex justify-center text-slate-500"><Spinner className="h-6 w-6" /></div>;
  if (order === 'offline') {
    return (
      <div className="max-w-md mx-auto py-24 px-4 text-center space-y-4">
        <p className="text-slate-700">We could not load your order. Please check your connection and try again.</p>
        <Button className="min-h-11" variant="secondary" onClick={() => { setOrder(null); load(); }}>Try again</Button>
      </div>
    );
  }
  const thing = order.productType === 'promo_page' ? 'promo page' : 'invitation';

  return (
    <div className="bg-slate-50 py-10 px-4 select-text">
      <div className="max-w-2xl mx-auto space-y-5">
        {notice && <Alert>{notice}</Alert>}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-extrabold text-slate-900 font-display">Your order</h1>
            <StatusPill status={order.status} label={order.statusLabel} />
          </div>
          <p className="text-sm text-slate-700">{order.message}</p>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
            <dt className="text-slate-500">Reference</dt>
            <dd className="flex items-center gap-2 font-mono font-semibold text-slate-900"><span>{order.reference}</span><CopyButton text={order.reference} label="Copy reference" /></dd>
            {order.promoCode && <>
              <dt className="text-slate-500">Subtotal</dt>
              <dd className="text-slate-900">{peso(order.subtotalCentavos ?? order.amountCentavos)}</dd>
              <dt className="text-slate-500">Discount</dt>
              <dd className="text-slate-900 break-words">{order.promoCode} · −{peso(order.discountCentavos ?? 0)}</dd>
            </>}
            <dt className="text-slate-500">{order.promoCode ? 'Amount to pay' : 'Amount'}</dt>
            <dd className="font-semibold text-slate-900">{peso(order.amountCentavos)}</dd>
            {order.designName && <><dt className="text-slate-500">Design</dt><dd className="text-slate-900 break-words">{order.designName}</dd></>}
            {order.title && <><dt className="text-slate-500">{thing === 'invitation' ? 'Invitation' : 'Promo page'}</dt><dd className="text-slate-900 break-words">{order.title}</dd></>}
          </dl>
        </Card>

        {order.payment && <PaymentCard order={order} payment={order.payment} token={token} now={now} reload={load} setNotice={setNotice} />}

        {['pending_payment', 'payment_verification'].includes(order.status) && (
          <Card className="space-y-2">
            <h2 className="text-base font-extrabold text-slate-900 font-display">What happens next</h2>
            <ol className="list-decimal space-y-1 pl-5 text-[13px] text-slate-700">{[order.status === 'pending_payment' ? (fromRaket() ? 'Enter your Raket order number above.' : 'Pay with the QR code above and upload your receipt.') : fromRaket() ? 'We received your Raket order number.' : 'We received your receipt.', ...whatHappensNext(order.packageKind ?? 'template', order.productType === 'promo_page').slice(1)].map((x) => <li key={x}>{x}</li>)}</ol>
          </Card>
        )}

        {!['delivered', 'cancelled', 'refunded'].includes(order.status) && (
          <Card className="space-y-2">
            <p className="text-sm text-slate-700">You can keep editing your {order.packageKind === 'custom' ? 'details until your designer starts' : `${thing} while we check your payment`}.</p>
            <Link href={`/edit?order=${encodeURIComponent(order.reference)}`} className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-control bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Edit your {thing}</Link>
          </Card>
        )}

        {order.status === 'delivered' && (
          <Card className="space-y-3">
            {order.guestUrl && (
              <a href={order.guestUrl} target="_blank" rel="noopener"
                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-control bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">
                Open your {thing} <ExternalLink className="h-4 w-4" />
              </a>
            )}
            <p className="text-sm text-slate-600">Your private manage link was emailed to you.</p>
          </Card>
        )}

        {order.packageKind === 'custom' && order.proofs && order.proofs.length > 0 && (
          <ProofsCard order={order} proofs={order.proofs} token={token} reload={load} setNotice={setNotice} />
        )}

        {order.events.length > 0 && (
          <Card>
            <h2 className="text-sm font-extrabold text-slate-900 font-display mb-3">Progress</h2>
            <ol className="space-y-3 border-l border-slate-200 pl-4">
              {order.events.map((e, i) => (
                <li key={i} className="text-sm">
                  <p className="font-semibold text-slate-900">{e.label}</p>
                  <p className="text-xs text-slate-500">{when(e.at)}</p>
                  {e.note && <p className="text-slate-700 break-words">{e.note}</p>}
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <button type="button" aria-label={label} title={label} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded text-slate-600 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-600"
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {})}>
      {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      <span role="status" className="sr-only">{copied ? 'Copied' : ''}</span>
    </button>
  );
}

function PaymentCard({ order, payment, token, now, reload, setNotice }: {
  order: Order; payment: NonNullable<Order['payment']>; token: string; now: number; reload: () => Promise<void>; setNotice: (msg: string) => void;
}) {
  const [image, setImage] = React.useState('');
  const [customerReference, setCustomerReference] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [raket, setRaket] = React.useState(fromRaket);
  const [raketOrder, setRaketOrder] = React.useState('');
  const left = timeLeft(payment.deadline, now);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError('');
    try { setImage(await optimizeImage(file, 1600, 2400, 0.85)); } catch { setError('We could not read that image. Please use a JPEG or PNG screenshot.'); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (raket ? !raketOrder.trim() : !image) return setError(raket ? 'Please enter your Raket order number.' : 'Please choose a screenshot of your payment receipt.');
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.reference)}/receipt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Order-Token': token },
        body: JSON.stringify(raket ? { raketOrder: raketOrder.trim() } : { image, customerReference: customerReference.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok || res.status === 409) {
        setNotice(res.ok ? '' : data.error || 'This order is no longer waiting for payment.');
        await reload();
      } else {
        setError(data.error || 'Something went wrong. Please try again.');
      }
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    }
    setBusy(false);
  }

  if (raket) return (
    <Card className="space-y-4">
      <h2 className="text-base font-extrabold text-slate-900 font-display">Bought on Raket.ph</h2>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-700">You already paid on Raket, so there's nothing more to pay. Enter the order number from your Raket receipt and we'll check it.</p>
        <TextField label="Raket order number" className="min-h-11" maxLength={LIMITS.paymentRef} value={raketOrder} onChange={(e) => setRaketOrder(e.target.value)} />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={busy} disabled={!!payment.deadline && !left} className="min-h-11 w-full">Submit Raket order number</Button>
      </form>
      <button type="button" onClick={() => { setRaket(false); setError(''); }} className="min-h-11 text-sm font-semibold text-brand-700 underline underline-offset-4">I didn't buy on Raket. Pay with GCash or Maya</button>
    </Card>
  );

  return (
    <Card className="space-y-4">
      <h2 className="text-base font-extrabold text-slate-900 font-display">Scan to pay</h2>
      {order.lastRejection && <Alert>Your last receipt was not accepted: {order.lastRejection}</Alert>}
      {payment.deadline && (
        <p className="text-sm text-slate-700">{left ? <>Pay within <span className="font-semibold">{left}</span> <span className="text-xs text-slate-500">(by {when(payment.deadline)})</span></> : 'The deadline has passed.'}</p>
      )}
      <ol className="list-decimal space-y-5 pl-5 text-sm text-slate-700 marker:font-bold marker:text-slate-900">
        <li className="space-y-3">
          <p className="font-semibold text-slate-900">Save the QR code</p>
          <img src={payment.qrUrl} alt="Payment QR code" className="w-full max-w-[240px] rounded-xl border border-slate-200 bg-white" />
          <a download="jlc-payment-qr.png" href={payment.qrUrl} className="inline-flex min-h-11 w-full max-w-[240px] items-center justify-center gap-2 rounded-control bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">
            <Download className="h-4 w-4" aria-hidden="true" /> Save QR code
          </a>
          <p className="text-[13px] text-slate-600">On iPhone, press and hold the QR, then tap Save to Photos.</p>
        </li>
        <li>Open GCash or Maya, choose <strong>Pay QR / Scan QR</strong>, then <strong>Upload from gallery</strong>.</li>
        <li className="space-y-1">
          <p className="flex flex-wrap items-center gap-x-2">Pay exactly <strong className="text-slate-900">{peso(payment.amountCentavos)}</strong><CopyButton text={(payment.amountCentavos / 100).toFixed(2)} label="Copy amount" /></p>
          <p className="flex flex-wrap items-center gap-x-2">If your app has a message box, type <strong className="font-mono text-slate-900">{payment.reference}</strong><CopyButton text={payment.reference} label="Copy message" /></p>
          <p className="text-[13px] text-slate-600">You can also send it to this GCash number:</p>
          <p className="flex flex-wrap items-center gap-x-2"><strong className="font-mono text-slate-900">{payment.accountNumber}</strong><CopyButton text={payment.accountNumber} label="Copy GCash number" /></p>
          <p className="text-[13px] text-slate-600 break-words">Account name: {payment.accountName}</p>
        </li>
        <li>
          <form onSubmit={submit} className="space-y-4">
            <p className="font-semibold text-slate-900">Upload your receipt</p>
            <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 p-4 text-center hover:bg-slate-50 focus-within:outline-2 focus-within:outline-brand-600">
              <input type="file" accept="image/*" aria-label="Screenshot of your payment receipt" className="sr-only"
                onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
              {image ? (
                <>
                  <img src={image} alt="Receipt preview" className="max-h-80 max-w-full rounded-lg border border-slate-200" />
                  <span className="inline-flex min-h-11 items-center rounded-control border border-slate-300 bg-white px-4 font-semibold text-slate-800">Change</span>
                </>
              ) : <span className="font-semibold text-slate-800">Tap to choose your receipt screenshot</span>}
            </label>
            <TextField label="Payment reference no. (optional)" className="min-h-11" maxLength={LIMITS.paymentRef} value={customerReference} onChange={(e) => setCustomerReference(e.target.value)} />
            {error && <Alert>{error}</Alert>}
            <Button type="submit" loading={busy} disabled={!!payment.deadline && !left} className="min-h-11 w-full">Submit payment confirmation</Button>
          </form>
        </li>
      </ol>
      {payment.instructions && <p className="text-sm text-slate-700 whitespace-pre-line break-words">{payment.instructions}</p>}
    </Card>
  );
}

// Proof files need the order token, so they are fetched and shown as data URLs (the CSP has no blob:).
function ProofViewer({ reference, proof, token }: { reference: string; proof: Proof; token: string }) {
  const [src, setSrc] = React.useState('');
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if (proof.kind !== 'file') return;
    let alive = true;
    fetch(`/api/orders/${encodeURIComponent(reference)}/proofs/${encodeURIComponent(String(proof.id))}`, { headers: { 'X-Order-Token': token } })
      .then((r) => { if (!r.ok) throw new Error(); return r.blob(); })
      .then((b) => new Promise<string>((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = no; fr.readAsDataURL(b); }))
      .then((u) => { if (alive) setSrc(u); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [reference, proof.id, proof.kind, token]);

  if (proof.kind === 'link') {
    return proof.url && isSafeLink(proof.url)
      ? <a href={proof.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-control bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">View design <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
      : <p className="text-sm text-slate-600">This link can't be opened here. Please contact us.</p>;
  }
  if (failed) return <p role="alert" className="text-sm text-red-700">We could not load this proof. Please reload the page.</p>;
  if (!src) return <div className="flex justify-center py-6 text-slate-500"><Spinner className="h-5 w-5" /></div>;
  if (src.startsWith('data:application/pdf')) {
    return <a download={`proof-round-${proof.round}.pdf`} href={src} className="inline-flex min-h-11 items-center gap-2 rounded-control bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"><Download className="h-4 w-4" aria-hidden="true" /> Download PDF</a>;
  }
  return <img src={src} alt={`Proof round ${proof.round}`} className="max-h-[32rem] w-full rounded-xl border border-slate-200 bg-white object-contain" />;
}

function ProofsCard({ order, proofs, token, reload, setNotice }: {
  order: Order; proofs: Proof[]; token: string; reload: () => Promise<void>; setNotice: (msg: string) => void;
}) {
  const sorted = [...proofs].sort((a, b) => b.round - a.round);
  const latest = sorted[0];
  const reviewing = order.status === 'for_review';
  const [changes, setChanges] = React.useState(false);
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  async function decide(decision: 'approve' | 'changes') {
    if (decision === 'changes' && !note.trim()) return setError('Please tell us what to change.');
    if (decision === 'approve' && !window.confirm("Approve this design? We'll deliver your invitation after this.")) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.reference)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Order-Token': token },
        body: JSON.stringify({ decision, proofId: latest.id, ...(decision === 'changes' ? { note: note.trim() } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setNotice(''); setNote(''); setChanges(false); await reload(); }
      else if (res.status === 409) { setNotice(data.error || 'This order changed. Please reload.'); await reload(); }
      else setError(data.error || 'Something went wrong. Please try again.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    }
    setBusy(false);
  }

  return (
    <Card className="space-y-4">
      <h2 className="text-base font-extrabold text-slate-900 font-display">Your proofs</h2>
      <ol className="space-y-5">
        {sorted.map((p) => (
          <li key={p.id} className="space-y-2">
            <p className="text-sm font-semibold text-slate-900">Round {p.round} <span className="font-normal text-slate-600">· {manila(p.createdAt)}</span></p>
            {p.message && <p className="text-sm text-slate-700 whitespace-pre-line break-words">{p.message}</p>}
            <ProofViewer reference={order.reference} proof={p} token={token} />
          </li>
        ))}
      </ol>
      {reviewing && (
        <div className="space-y-3 border-t border-slate-200 pt-4">
          <p className="text-sm text-slate-700">Please review round {latest.round} and let us know.</p>
          {changes && (
            <TextArea label="What should we change?" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} hint={`${note.length}/1000`} />
          )}
          {error && <Alert>{error}</Alert>}
          <div className="flex flex-wrap gap-3">
            {changes ? (
              <>
                <Button className="min-h-11" loading={busy} onClick={() => decide('changes')}>Send change request</Button>
                <Button className="min-h-11" variant="secondary" disabled={busy} onClick={() => { setChanges(false); setError(''); }}>Cancel</Button>
              </>
            ) : (
              <>
                <Button className="min-h-11" loading={busy} onClick={() => decide('approve')}>Approve</Button>
                <Button className="min-h-11" variant="secondary" disabled={busy} onClick={() => setChanges(true)}>Request changes</Button>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
