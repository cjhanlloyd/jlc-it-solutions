// The storefront a promo page's guests see: product grid, cart bar, order form and the "order sent" screen.
import { useEffect, useRef, useState, type Dispatch, type FormEvent, type RefObject, type SetStateAction } from 'react';
import { PROMO_LIMITS } from '../../shared/promo-pages.ts';
import { SAMPLE_ITEMS, type ShopItem } from '../../shared/promo-samples.ts';
import { peso } from '../invitations/event-view';
import { useTurnstile } from '../invitations/turnstile';
import { addLine, cartTotals, qtyOf, setQty, type Line } from './cart';
import type { PromoView } from './PromoParts';
import ProductSheet from './ProductSheet';

// "Reserve now" books one, keeping a higher quantity already in the cart.
export const reserveQty = (current: number) => Math.max(1, current);
export type ShopView = 'grid' | 'strip' | 'deck' | 'list';
// Which product view each design uses; the other designs show the grid.
export const SHOP_VIEW: Partial<Record<string, ShopView>> = { flashsale: 'strip', menudrop: 'deck', bookslot: 'list' };
type Props = { slug: string; items: ShopItem[]; details: PromoView; orderingOpen: boolean; hasPromoCode: boolean; preview?: boolean; view?: ShopView };
type Sent = { reference: string; total: number; discount: number; pay: { label: string; accountName?: string; accountNumber: string }[]; payQr: string | null };

type Applied = { code: string; percentOff: number } | null;
// Kept in Shop so going back to the products and returning does not lose what the customer typed.
type FormValues = { name: string; phone: string; fulfilment: string; address: string; date: string; time: string; party: string; notes: string; code: string; applied: Applied; codeMsg: string };

const TAG = { new: 'New', bestseller: 'Bestseller', limited: 'Limited' } as const;
const OFFLINE = 'We could not reach the server. Please check your connection and try again.';

export const Price = ({ item }: { item: ShopItem }) => item.salePriceCentavos === null
  ? <span className="pr-price">{peso(item.priceCentavos)}</span>
  : <span className="pr-price"><s><span className="inv-sr">Was </span>{peso(item.priceCentavos)}</s> <strong><span className="inv-sr">Now </span>{peso(item.salePriceCentavos)}</strong></span>;

// A group named "Quantity of <product>", so the identical Add one / Remove one buttons are announced in context.
export function Stepper({ item, qty, onSet }: { item: ShopItem; qty: number; onSet: (qty: number) => void }) {
  return (
    <div role="group" aria-label={`Quantity of ${item.name}`} className="pr-step">
      <button type="button" aria-label="Remove one" disabled={qty === 0} onClick={() => onSet(qty - 1)}>−</button>
      <output>{qty}</output>
      <button type="button" aria-label="Add one" disabled={qty >= PROMO_LIMITS.qty} onClick={() => onSet(qty + 1)}>+</button>
    </div>
  );
}

export default function Shop({ slug, items: given, details: d, orderingOpen, hasPromoCode, preview, view = 'grid' }: Props) {
  const items = preview && !given.length ? SAMPLE_ITEMS : given;
  const [lines, setLines] = useState<Line[]>([]);
  const [stage, setStage] = useState<'shop' | 'form'>('shop');
  const [open, setOpen] = useState<ShopItem | null>(null);
  const [limitNote, setLimitNote] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [form, setForm] = useState<FormValues>(() => ({ name: '', phone: '', fulfilment: d.fulfilment.length === 1 ? d.fulfilment[0] : '', address: '', date: '', time: '', party: '2', notes: '', code: '', applied: null, codeMsg: '' }));
  const tapped = useRef(new Set<number>());
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    document.getElementById('shop')?.scrollIntoView();
    heading.current?.focus({ preventScroll: true });
  }, [stage, sent]);

  if (!orderingOpen) return <p className="rsvp-closed">This promo has ended. Thank you!</p>;

  const tap = (id: number) => {
    if (preview || tapped.current.has(id)) return;
    tapped.current.add(id);
    fetch(`/api/promo/i/${slug}/tap`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: id }), keepalive: true }).catch(() => {});
  };
  const set = (id: number, qty: number) => {
    const next = setQty(lines, id, qty);
    setLimitNote(next === lines && qty > 0 && qtyOf(lines, id) === 0);
    setLines(next);
    if (qty > 0) tap(id);
    if (!next.length) setStage('shop');
  };
  const { count, subtotal } = cartTotals(items, lines);

  if (sent) return <Done sent={sent} business={d.businessName} />;
  if (stage === 'form') return <OrderForm slug={slug} items={items} lines={lines} set={set} form={form} setForm={setForm} details={d} hasPromoCode={hasPromoCode} preview={!!preview} heading={heading} onBack={() => setStage('shop')} onSent={(s) => { setSent(s); setLines([]); setStage('shop'); }} />;

  const list = (
      <ul className="pr-grid">
        {items.map((it) => (
          <li key={it.id} className={`pr-card${it.availability === 'soldout' ? ' pr-out' : it.tag === 'limited' && view === 'strip' ? ' fs-low' : ''}`}>
            <button type="button" className="pr-open" onClick={() => { tap(it.id); setOpen(it); }}>
              {it.photo ? <img src={it.photo} alt="" loading="lazy" decoding="async" /> : <span className="pr-noimg" aria-hidden="true" />}
              <span className="pr-name">{it.name}</span>
            </button>
            {(it.tag || it.mode === 'reserve') && <p className="pr-chips">{it.tag && <span className="pr-chip">{TAG[it.tag]}</span>}{it.mode === 'reserve' && <span className="pr-chip">Reserve</span>}</p>}
            <Price item={it} />
            {it.availability === 'soldout' ? <p className="pr-soldout">Sold out</p> : <Stepper item={it} qty={qtyOf(lines, it.id)} onSet={(q) => set(it.id, q)} />}
          </li>
        ))}
      </ul>
  );

  return (
    <div className="pr-shopbox pr-stage">
      <h2 className="pr-h" ref={heading} tabIndex={-1}>Our products</h2>
      {preview && <p className="pr-note">Preview with sample products. Your own products appear here once added.</p>}
      {!items.length && <p>No products are listed yet. Please check back soon.</p>}
      {view === 'deck' && items.length > 0 ? <Deck items={items} lines={lines} set={set} onOpen={(it) => { tap(it.id); setOpen(it); }} />
        : view === 'list' && items.length > 0 ? <List items={items} lines={lines} set={set} onOpen={(it) => { tap(it.id); setOpen(it); }} onReserve={(id) => { const q = reserveQty(qtyOf(lines, id)); set(id, q); if (setQty(lines, id, q) !== lines) setStage('form'); }} />
        : view !== 'strip' ? list : (
        <div className="pr-view pr-view-strip">
          {items.length > 0 && <div className="pr-marquee" aria-hidden="true"><div className="pr-marquee-run">{[0, 1].map((n) => items.map((it) => <span key={`${n}-${it.id}`}>{it.name}</span>))}</div></div>}
          {list}
        </div>
      )}
      {limitNote && <p className="rsvp-error" role="alert">You can order up to {PROMO_LIMITS.lines} different products at once.</p>}
      {count > 0 && <CartBar count={count} subtotal={subtotal} onOpen={() => setStage('form')} />}
      {open && <ProductSheet item={{ ...open, photos: open.photos ?? (open.photo ? [open.photo] : []) }} qty={qtyOf(lines, open.id)} onQty={(q) => set(open.id, q)} onClose={() => setOpen(null)} orderingOpen={orderingOpen} />}
    </div>
  );
}

// A swipeable row of flip cards. Quantity and "Details" sit outside the flip button, so ordering never needs a flip.
// Previous/Next stay enabled at the ends (scrolling there does nothing) so a focused button is never disabled under the user.
function Deck({ items, lines, set, onOpen }: { items: ShopItem[]; lines: Line[]; set: (id: number, qty: number) => void; onOpen: (it: ShopItem) => void }) {
  const track = useRef<HTMLUListElement>(null);
  const [back, setBack] = useState<number[]>([]);
  const go = (dir: number) => {
    const t = track.current, li = t?.firstElementChild as HTMLElement | null;
    if (t && li) t.scrollBy({ left: dir * (li.offsetWidth + 12), behavior: matchMedia('(prefers-reduced-motion: no-preference)').matches ? 'smooth' : 'auto' });
  };
  return (
    <div className="pr-deck" role="region" aria-label="Products" aria-roledescription="carousel">
      <ul className="pr-deck-track" ref={track}>
        {items.map((it) => { const flipped = back.includes(it.id); return (
          <li key={it.id} className={`pr-card${it.availability === 'soldout' ? ' pr-out' : ''}`}>
            <button type="button" className="pr-flip" aria-pressed={flipped} onClick={() => setBack(flipped ? back.filter((b) => b !== it.id) : [...back, it.id])}>
              <span className="pr-face pr-front" aria-hidden={flipped}>
                {it.photo ? <img src={it.photo} alt="" loading="lazy" decoding="async" /> : <span className="pr-noimg" aria-hidden="true" />}
                <span className="pr-name">{it.name}</span>
              </span>
              <span className="pr-face pr-back" aria-hidden={!flipped}>
                <span className="pr-name">{it.name}</span>
                <Price item={it} />
                <span className="pr-desc">{it.description}</span>
              </span>
            </button>
            {it.availability === 'soldout' ? <p className="pr-soldout">Sold out</p> : <Stepper item={it} qty={qtyOf(lines, it.id)} onSet={(q) => set(it.id, q)} />}
            <button type="button" className="btn pr-details" onClick={() => onOpen(it)}>Details<span className="inv-sr"> of {it.name}</span></button>
          </li>
        ); })}
      </ul>
      <div className="pr-deck-nav-row">
        <button type="button" className="pr-deck-nav" aria-label="Previous product" onClick={() => go(-1)}>‹</button>
        <button type="button" className="pr-deck-nav" aria-label="Next product" onClick={() => go(1)}>›</button>
      </div>
    </div>
  );
}

// One row per service: reserve-mode items book straight into the order form; order-mode items keep the stepper.
function List({ items, lines, set, onOpen, onReserve }: { items: ShopItem[]; lines: Line[]; set: (id: number, qty: number) => void; onOpen: (it: ShopItem) => void; onReserve: (id: number) => void }) {
  return (
    <ul className="pr-list">
      {items.map((it) => (
        <li key={it.id} className={`pr-row${it.availability === 'soldout' ? ' pr-out' : ''}`}>
          <button type="button" className="pr-open" onClick={() => onOpen(it)}><span className="pr-name">{it.name}</span></button>
          <span className="pr-desc">{it.description}</span>
          <Price item={it} />
          {it.availability === 'soldout' ? <p className="pr-soldout">Sold out</p>
            : it.mode === 'reserve' ? <button type="button" className="btn btn-solid" onClick={() => onReserve(it.id)}>Reserve now<span className="inv-sr"> {it.name}</span></button>
            : <Stepper item={it} qty={qtyOf(lines, it.id)} onSet={(q) => set(it.id, q)} />}
        </li>
      ))}
    </ul>
  );
}

// The count sits in a polite live region; the inner span remounts per count so it bumps without re-announcing twice.
export function CartBar({ count, subtotal, onOpen }: { count: number; subtotal: number; onOpen: () => void }) {
  return (
    <button type="button" className="btn btn-solid pr-bar" onClick={onOpen}>
      <span aria-live="polite" aria-atomic="true"><span className="pr-bump" key={count}>{count} {count === 1 ? 'item' : 'items'}</span></span> · {peso(subtotal)} · Review order
    </button>
  );
}

function Done({ sent, business }: { sent: Sent; business: string }) {
  return (
    <div className="pr-done pr-stage" role="status">
      <h2 className="pr-h" tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })}>Order sent to {business}</h2>
      <p>Your reference: <strong>{sent.reference}</strong></p>
      {sent.discount > 0 && <p>Promo code discount: <strong>−{peso(sent.discount)}</strong></p>}
      <p>Total: <strong>{peso(sent.total)}</strong></p>
      <p>{business} will contact you to confirm. Please keep your reference.</p>
      {(sent.pay.length > 0 || sent.payQr) && (
        <>
          <h3>How to pay {business}</h3>
          {sent.payQr && <img className="pr-payqr" src={sent.payQr} alt="Payment QR code" />}
          <ul className="inv-cash">{sent.pay.map((m, i) => <li key={i}><strong>{m.label}</strong>{m.accountName && <> · {m.accountName}</>} · {m.accountNumber}</li>)}</ul>
        </>
      )}
    </div>
  );
}

export function OrderForm({ slug, items, lines, set, form, setForm, details: d, hasPromoCode, preview, heading, onBack, onSent }: {
  slug: string; items: ShopItem[]; lines: Line[]; set: (id: number, qty: number) => void; form: FormValues; setForm: Dispatch<SetStateAction<FormValues>>; details: PromoView; hasPromoCode: boolean; preview: boolean;
  heading: RefObject<HTMLHeadingElement | null>; onBack: () => void; onSent: (s: Sent) => void;
}) {
  const reserve = lines.some((l) => items.find((i) => i.id === l.itemId)?.mode === 'reserve');
  const { name, phone, fulfilment, address, date, time, party, notes, applied, codeMsg } = form;
  const codeInput = form.code;
  // Functional update, so fields typed while Apply is in flight are not overwritten
  const up = (patch: Partial<FormValues>) => setForm((f) => ({ ...f, ...patch }));
  const setName = (name: string) => up({ name }), setPhone = (phone: string) => up({ phone }), setFulfilment = (fulfilment: string) => up({ fulfilment }),
    setAddress = (address: string) => up({ address }), setDate = (date: string) => up({ date }), setTime = (time: string) => up({ time }),
    setParty = (party: string) => up({ party }), setNotes = (notes: string) => up({ notes });
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const turnstile = useTurnstile();
  const { subtotal } = cartTotals(items, lines);
  const discount = applied ? Math.floor(subtotal * applied.percentOff / 100) : 0;

  async function apply() {
    up({ codeMsg: '' });
    try {
      const res = await fetch(`/api/promo/i/${slug}/code`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: codeInput }) });
      const body = await res.json().catch(() => null);
      if (res.ok) up({ applied: { code: codeInput, percentOff: body.percentOff }, codeMsg: `Code applied: ${body.percentOff}% off.${body.usesLeft ? ` Only ${body.usesLeft} left!` : ''}` });
      else up({ applied: null, codeMsg: body?.error || 'Something went wrong. Please try again.' });
    } catch { up({ codeMsg: OFFLINE }); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (preview) return;
    if (!reserve && !fulfilment) return setError('Please choose delivery or pickup.');
    if (!turnstile.token) return setError('Please wait for the anti-spam check to finish, then send again.');
    setSending(true);
    setError('');
    try {
      const res = await fetch(`/api/promo/i/${slug}/order`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turnstileToken: turnstile.token, name, phone, lines, fulfilment: reserve ? 'reserve' : fulfilment, notes,
          ...(!reserve && fulfilment === 'delivery' ? { address } : {}),
          ...(reserve || d.askDate ? { date, time } : {}),
          ...(reserve ? { partySize: Number(party) } : {}),
          ...(codeInput.trim() ? { code: codeInput } : {}), // an unapplied code is checked by the server too
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok) return onSent({ ...body, discount: subtotal - body.total });
      setError(body?.error || 'Something went wrong. Please try again.');
    } catch { setError(OFFLINE); }
    finally { setSending(false); }
    turnstile.reset(); // a token works once
  }

  const today = new Date().toISOString().slice(0, 10);
  return (
    <form className="rsvp pr-form pr-stage" onSubmit={submit}>
      <h2 className="pr-h" ref={heading} tabIndex={-1}>Your order</h2>
      <ul className="pr-lines">
        {lines.map((l) => { const it = items.find((i) => i.id === l.itemId)!; return (
          <li key={l.itemId}><span className="pr-name">{it.name}</span><Stepper item={it} qty={l.qty} onSet={(q) => set(it.id, q)} /><span>{peso((it.salePriceCentavos ?? it.priceCentavos) * l.qty)}</span></li>
        ); })}
      </ul>
      <p className="pr-totals">
        {discount > 0 && <><span>Subtotal {peso(subtotal)}</span><br /><span>Promo code {applied!.percentOff}% off −{peso(discount)}</span><br /></>}
        <strong>Total {peso(subtotal - discount)}</strong>
      </p>
      <button type="button" className="btn" onClick={onBack}>Back to products</button>

      <div><label htmlFor="pr-name">Your name</label><input id="pr-name" type="text" required maxLength={PROMO_LIMITS.name} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div><label htmlFor="pr-phone">Mobile number</label><input id="pr-phone" type="tel" required maxLength={20} autoComplete="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      {reserve ? (
        <>
          <p className="pr-note">Your order includes a reservation, so please tell us when you are coming.</p>
          <div><label htmlFor="pr-date">Reservation date</label><input id="pr-date" type="date" required min={today} value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label htmlFor="pr-time">Time <span className="rsvp-optional">(optional)</span></label><input id="pr-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
          <div><label htmlFor="pr-party">Number of guests</label><input id="pr-party" type="number" required min={1} max={PROMO_LIMITS.partyMax} inputMode="numeric" value={party} onChange={(e) => setParty(e.target.value)} /></div>
        </>
      ) : (
        <>
          <fieldset>
            <legend>How would you like to receive it?</legend>
            <div className="rsvp-choices">
              {d.fulfilment.map((f) => <label key={f} className="rsvp-choice"><input type="radio" name="pr-fulfil" required checked={fulfilment === f} onChange={() => setFulfilment(f)} /> {f === 'delivery' ? 'Delivery' : 'Pickup'}</label>)}
            </div>
          </fieldset>
          {fulfilment === 'delivery' && <div><label htmlFor="pr-address">Delivery address</label><textarea id="pr-address" rows={3} required maxLength={300} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} /></div>}
          {d.askDate && (
            <>
              <div><label htmlFor="pr-date">Preferred date <span className="rsvp-optional">(optional)</span></label><input id="pr-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} /></div>
              <div><label htmlFor="pr-time">Preferred time <span className="rsvp-optional">(optional)</span></label><input id="pr-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
            </>
          )}
        </>
      )}
      <div><label htmlFor="pr-notes">Notes <span className="rsvp-optional">(optional)</span></label><textarea id="pr-notes" rows={3} maxLength={PROMO_LIMITS.notes} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      {hasPromoCode && (
        <div>
          <label htmlFor="pr-code">Promo code <span className="rsvp-optional">(optional)</span></label>
          <div className="pr-code">
            <input id="pr-code" type="text" maxLength={20} autoComplete="off" aria-describedby="pr-code-msg" value={codeInput} onChange={(e) => up({ code: e.target.value, applied: null, codeMsg: '' })} />
            <button type="button" className="btn" disabled={!codeInput.trim()} onClick={apply}>Apply</button>
          </div>
          <p id="pr-code-msg" className="rsvp-note" role="status">{codeMsg}</p>
        </div>
      )}
      {!preview && <div><div ref={turnstile.ref} className="rsvp-turnstile" />{turnstile.error && <p className="rsvp-error">{turnstile.error}</p>}</div>}
      {error && <p className="rsvp-error" role="alert">{error}</p>}
      {preview && <p className="pr-note">Preview only: orders cannot be sent from here.</p>}
      <button type="submit" className="btn btn-solid" disabled={sending || preview}>{sending ? 'Sending…' : d.askDate || reserve ? 'Send request' : 'Send order'}</button>
    </form>
  );
}
