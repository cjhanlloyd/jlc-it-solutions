// The short checkout after the guest preview: buyer name, email, phone, promo code, terms and Turnstile.
// Everything else is read from the saved draft on the server, so pending changes are saved first.
import React from 'react';
import { Alert, Field, go, inputCls, peso, useTurnstile } from '../kit';
import { orderKey } from '../TrackPage';
import { LIMITS } from '../../../shared/invitation-fields';
import type { Package } from '../../../shared/packages';
import { refusalTab, type TabId } from './tabs';
import { whatHappensNext } from './next-steps';

type AppliedPromo = { code: string; discountCentavos: number; totalCentavos: number; subtotalCentavos: number; label: string };
async function checkPromo(code: string, designSlug: string, packageKey: string, email: string): Promise<AppliedPromo> {
  let res: Response;
  try {
    res = await fetch('/api/invitations/promo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, designSlug, packageKey, email }) });
  } catch { throw new Error('We could not reach the server. Please try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'We could not check that code. Please try again.');
  return data;
}

type Props = {
  draftToken: string; designSlug: string; designName: string; pkg: Package; isPromo: boolean; email: string; btn: string;
  // Saves pending changes; false if they could not be saved
  flush: () => Promise<boolean>;
  onRefused: (tab: TabId, error: string) => void; onBack: () => void; onOrdered: (reference: string) => void;
};

export default function CheckoutStep({ draftToken, designSlug, designName, pkg, isPromo, email: initialEmail, btn, flush, onRefused, onBack, onOrdered }: Props) {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState(initialEmail);
  const [phone, setPhone] = React.useState('');
  const [terms, setTerms] = React.useState(false);
  const [error, setError] = React.useState('');
  const [paying, setPaying] = React.useState(false);
  const [promoInput, setPromoInput] = React.useState('');
  const [promo, setPromo] = React.useState<AppliedPromo | null>(null);
  const [promoMsg, setPromoMsg] = React.useState('');
  const [promoBusy, setPromoBusy] = React.useState(false);
  const turnstile = useTurnstile();
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => { heading.current?.focus(); }, []);

  async function applyPromo() {
    if (!promoInput.trim()) return setPromoMsg('Enter a promo code.');
    setPromoBusy(true);
    setPromoMsg('');
    try {
      setPromo(await checkPromo(promoInput, designSlug, pkg.key, email));
      setPromoInput('');
    } catch (e) {
      setPromoMsg((e as Error).message);
    }
    setPromoBusy(false);
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Please enter your name.');
    if (!terms) return setError('Please agree to the Terms, Refund Policy and Privacy Notice.');
    if (!turnstile.token) return setError('Please wait for the anti-spam check to finish, then try again.');
    setPaying(true);
    setError('');
    if (!await flush()) {
      setPaying(false);
      return setError('We could not save your latest changes, so the order was not placed. Please check your connection and try again.');
    }
    try {
      const res = await fetch('/api/invitations/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftToken, name, email, phone, ...(promo ? { promoCode: promo.code } : {}), termsAccepted: true, turnstileToken: turnstile.token }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.reference) {
        try { sessionStorage.setItem(orderKey(data.reference), data.trackingToken); } catch { /* private mode: the order email has the tracking link */ }
        onOrdered(data.reference);
        go('/order/' + data.reference);
        return;
      }
      const tab = refusalTab(data.tab, data.error ?? '');
      if (tab) return onRefused(tab, data.error);
      if (promo && /promo code/i.test(data.error ?? '')) { setPromo(null); setPromoMsg(data.error); } // shown on the promo field
      else setError(data.error || 'Something went wrong. Please try again.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    }
    turnstile.reset();
    setPaying(false);
  }

  const total = promo ? promo.totalCentavos : pkg.priceCentavos;
  return (
    <form onSubmit={pay} noValidate className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className="focus:outline-none text-lg font-extrabold text-slate-900 font-display">Checkout</h2>
        <button type="button" onClick={onBack} className="min-h-11 text-xs font-bold text-slate-700 underline cursor-pointer">Back to editing</button>
      </div>
      <section aria-label="Order summary" className="rounded-2xl border border-slate-200 p-4 text-sm space-y-2 break-words">
        <h3 className="text-base font-extrabold text-slate-900 font-display">{designName}</h3>
        <p className="text-slate-600">{pkg.name} · one-time payment</p>
        {pkg.inclusions.length > 0 && <ul className="list-disc space-y-1 pl-5 text-slate-700">{pkg.inclusions.map((x) => <li key={x}>{x}</li>)}</ul>}
        <dl className="border-t border-slate-200 pt-2 space-y-1">
          {promo && (
            <>
              <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{peso(promo.subtotalCentavos)}</dd></div>
              <div className="flex justify-between gap-3 text-emerald-800"><dt className="min-w-0">Discount ({promo.code} · {promo.label})</dt><dd className="shrink-0">−{peso(promo.discountCentavos)}</dd></div>
            </>
          )}
          <div className="flex justify-between gap-3 font-extrabold text-slate-900"><dt>Total</dt><dd>{peso(total)}</dd></div>
        </dl>
      </section>
      <Field label="Your name *">
        <input className={inputCls} autoComplete="name" required maxLength={LIMITS.customerName} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Your email *" hint="We'll send your order updates, guest link and private manage link here.">
        <input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Mobile number (optional)">
        <input className={inputCls} type="tel" autoComplete="tel" maxLength={LIMITS.phone} value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <div className="space-y-2">
        {promo ? (
          <button type="button" onClick={() => { setPromo(null); setPromoMsg(''); }} className="min-h-11 text-xs font-bold text-slate-700 underline cursor-pointer">Remove promo code</button>
        ) : (
          <Field label="Promo code (optional)">
            <div className="flex gap-2">
              <input className={inputCls} autoCapitalize="characters" autoComplete="off" maxLength={30} value={promoInput} aria-describedby="promo-msg"
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyPromo(); } }} />
              <button type="button" onClick={applyPromo} disabled={promoBusy} className="shrink-0 px-5 rounded-full border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer">{promoBusy ? 'Checking…' : 'Apply'}</button>
            </div>
          </Field>
        )}
        <p id="promo-msg" role="status" className={promoMsg ? 'text-[13px] font-semibold text-red-700' : 'sr-only'}>{promoMsg}</p>
      </div>
      <label className="flex items-start gap-3 text-sm text-slate-700">
        <input type="checkbox" className="mt-1 h-4 w-4" checked={terms} onChange={(e) => setTerms(e.target.checked)} required />
        <span>
          I agree to the <a className="inline-block -my-3 py-3 underline font-semibold" href="/terms" target="_blank" rel="noopener">Terms</a>,{' '}
          <a className="inline-block -my-3 py-3 underline font-semibold" href="/refund-policy" target="_blank" rel="noopener">Refund Policy</a> and{' '}
          <a className="inline-block -my-3 py-3 underline font-semibold" href="/privacy" target="_blank" rel="noopener">Privacy Notice</a>
          <span className="sr-only"> (open in new tabs)</span>
        </span>
      </label>
      <div ref={turnstile.ref} className="min-h-[65px]" />
      {turnstile.error && <p role="alert" className="text-[13px] text-red-600">{turnstile.error}</p>}
      {error && <Alert>{error}</Alert>}
      <section aria-labelledby="ed-next" className="space-y-2">
        <h3 id="ed-next" className="text-base font-extrabold text-slate-900 font-display">What happens next</h3>
        <ol className="list-decimal space-y-1 pl-5 text-[13px] text-slate-700">{whatHappensNext(pkg.kind, isPromo).map((x) => <li key={x}>{x}</li>)}</ol>
      </section>
      <button type="submit" disabled={paying} className={`w-full inline-flex items-center justify-center px-6 py-3.5 rounded-full text-sm font-bold font-display text-white shadow-lg cursor-pointer disabled:opacity-60 ${btn}`}>
        {paying ? 'Placing order…' : `Place order · ${peso(total)}`}
      </button>
    </form>
  );
}
