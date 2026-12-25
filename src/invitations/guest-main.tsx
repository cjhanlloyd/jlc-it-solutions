// Guest page entry (/i/<slug>). Kept apart from the main app: never import from src/components/ here.
import { lazy, StrictMode, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { LIMITS } from '../../shared/invitation-fields';
import type { InvitationStyle } from '../../shared/invitation-style';
import { occasionOf } from '../../shared/occasions';
import InvitationView from './InvitationView';
import MusicToggle, { type Music } from './MusicToggle';
import { Ornament, schemeVars, type Scheme } from './parts';
import { coverFor, effectiveScheme } from './style-render';
import OpeningStage from './openings/Stage';
import { useReveal } from './motion';
import type { LayoutKey } from './layouts';
import { seatOptions } from './customer-ui';
import { useTurnstile } from './turnstile';
import { eventOptions, type Extras } from '../../shared/extras';
import { viewEvents, type AttirePhoto, type EventData, type WishItem } from './event-view';
import GuestShare from './GuestShare';
import QrCode, { downloadQrPng } from './QrCode';
import Shop, { SHOP_VIEW } from '../promo/Shop';
import { bestDeal } from '../promo/cart';
import type { ShopItem } from '../../shared/promo-samples';

// Loaded only when a guest opens it, so invitations without the booth don't download it
const PhotoBooth = lazy(() => import('./booth/PhotoBooth'));

type Data =
  | { state: 'live'; layoutKey: string; colorScheme: Scheme; details: any; photos: string[]; giftQr?: string | null; style?: InvitationStyle; rsvpOpen: boolean; askKids?: boolean; productType?: string;
      tier?: 'standard' | 'premium'; intro?: boolean; music?: Music | null; guest?: Guest;
      extras?: Extras; attirePhotos?: AttirePhoto[]; giftItems?: WishItem[]; guestPhotos?: string[]; pass?: Pass;
      logo?: string; items?: ShopItem[]; orderingOpen?: boolean; hasPromoCode?: boolean; promoPercent?: number }
  | { state: 'expired'; title: string }
  | { state: 'missing' | 'offline' | 'loading' };

const NEUTRAL: Scheme = { primary: '#7a5752', accent: '#b8955a', background: '#faf7f2', text: '#3a3330' };
const slug = window.location.pathname.match(/^\/[ic]\/([^/]+)\/?$/)?.[1] ?? '';
// A personal guest link (?g=<token>): the server answers with the guest's name, seats and current reply
const guestToken = new URLSearchParams(window.location.search).get('g') ?? '';
type Guest = { name: string; seats: number; rsvp: { attending: boolean; partySize: number; kidsCount: number; message: string; events?: string[] | null } | null };

function RsvpForm({ askKids, productType, guest, onSent, options }: { askKids: boolean; productType?: string; guest?: Guest; onSent?: () => void; options: { id: string; label: string }[] }) {
  const [name, setName] = useState(guest?.name ?? '');
  const [attending, setAttending] = useState<boolean | null>(guest?.rsvp?.attending ?? null);
  // Seats may have been lowered since the reply, so the prefill is clamped to them
  const [partySize, setPartySize] = useState(() => Math.max(1, Math.min(guest?.rsvp?.attending ? guest.rsvp.partySize : 1, guest?.seats ?? LIMITS.partySizeMax)));
  const [kidsCount, setKidsCount] = useState(() => guest?.rsvp?.attending ? guest.rsvp.kidsCount : 0);
  const [message, setMessage] = useState(guest?.rsvp?.message ?? '');
  // Every event ticked, unless this guest already chose; events removed since then are dropped
  const [chosen, setChosen] = useState<string[]>(() => guest?.rsvp?.attending && guest.rsvp.events ? guest.rsvp.events : options.map((o) => o.id));
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const { ref: turnstileContainer, token: turnstileToken, error: turnstileError, reset: resetTurnstile } = useTurnstile();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (attending === null) return;
    if (attending && options.length && !chosen.length) return setError('Choose at least one event you will attend.');
    if (!turnstileToken) return setError('Please wait for the anti-spam check to finish, then send again.');
    setSending(true);
    setError('');
    try {
      const res = await fetch(`/api/invitations/i/${slug}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestName: name, attending, partySize: attending ? partySize : 1, ...(askKids ? { kidsCount: attending ? kidsCount : 0 } : {}), message, ...(attending && options.length ? { events: chosen } : {}), turnstileToken, ...(guest ? { guestToken } : {}) }),
      });
      if (res.ok) { onSent?.(); return setDone(true); }
      setError((await res.json().catch(() => null))?.error || 'Something went wrong. Please try again.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    } finally {
      setSending(false);
    }
    // A Turnstile token works once, so get a fresh one for the next try.
    resetTurnstile();
  }

  if (done) {
    return (
      <p className="rsvp-done" role="status">
        {attending ? 'Thank you! Your reply has been sent. We cannot wait to celebrate with you.' : 'Thank you for letting us know. You will be missed.'}
      </p>
    );
  }
  const seats = guest?.seats;
  return (
    <form className="rsvp" onSubmit={submit}>
      {guest && (
        <p className="rsvp-seats">
          We've saved {seats === 1 ? 'a seat for you' : `${seats} seats for you`}.
          {guest.rsvp && <> You replied: <strong>{guest.rsvp.attending ? (askKids ? `attending, ${guest.rsvp.partySize} ${guest.rsvp.partySize === 1 ? 'adult' : 'adults'}${guest.rsvp.kidsCount ? `, ${guest.rsvp.kidsCount} ${guest.rsvp.kidsCount === 1 ? 'kid' : 'kids'}` : ''}` : `attending, ${guest.rsvp.partySize} ${guest.rsvp.partySize === 1 ? 'guest' : 'guests'}`) : "can't make it"}</strong>. You can change your reply below.</>}
        </p>
      )}
      <div>
        <label htmlFor="rsvp-name">Your name</label>
        {guest
          ? <input id="rsvp-name" type="text" readOnly aria-describedby="rsvp-name-note" value={name} />
          : <input id="rsvp-name" type="text" required maxLength={LIMITS.rsvpName} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
        {guest && <p id="rsvp-name-note" className="rsvp-note">Replying as {guest.name}</p>}
      </div>
      <fieldset>
        <legend>Will you attend?</legend>
        <div className="rsvp-choices">
          <label className="rsvp-choice"><input type="radio" name="attending" required checked={attending === true} onChange={() => setAttending(true)} /> Joyfully accepts</label>
          <label className="rsvp-choice"><input type="radio" name="attending" checked={attending === false} onChange={() => setAttending(false)} /> Regretfully declines</label>
        </div>
      </fieldset>
      {attending && (
        <div>
          <label htmlFor="rsvp-party">{askKids ? 'Adults, including you' : 'Number of guests, including you'}</label>
          <select id="rsvp-party" value={partySize} onChange={(e) => setPartySize(Number(e.target.value))}>
            {seatOptions(1, LIMITS.partySizeMax, seats, askKids ? kidsCount : 0).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      )}
      {attending && options.length > 0 && (
        <fieldset>
          <legend>Which will you attend?</legend>
          <div className="rsvp-choices">
            {options.map((o) => (
              <label key={o.id} className="rsvp-choice"><input type="checkbox" checked={chosen.includes(o.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, o.id] : chosen.filter((id) => id !== o.id))} /> {o.label}</label>
            ))}
          </div>
        </fieldset>
      )}
      {attending && askKids && (
        <div>
          <label htmlFor="rsvp-kids">Kids</label>
          <select id="rsvp-kids" value={kidsCount} onChange={(e) => setKidsCount(Number(e.target.value))}>
            {seatOptions(0, LIMITS.kidsMax, seats, partySize).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="rsvp-message">{productType === 'wedding_invitation' ? 'Message for the couple' : 'Message for the celebrant'} <span className="rsvp-optional">(optional)</span></label>
        <textarea id="rsvp-message" rows={3} maxLength={LIMITS.rsvpMessage} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <div>
        <div ref={turnstileContainer} className="rsvp-turnstile" />
        {turnstileError && <p className="rsvp-error">{turnstileError}</p>}
      </div>
      {error && <p className="rsvp-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-solid" disabled={sending}>{sending ? 'Sending…' : 'Send reply'}</button>
    </form>
  );
}

type Pass = { url: string; name: string; partySize: number };
// The guest's QR entry pass: always black on white, whatever the colour scheme, so door phones scan it reliably.
function EntryPass({ pass }: { pass: Pass }) {
  return (
    <section aria-labelledby="pass-h" style={{ marginTop: '2rem', textAlign: 'center' }}>
      <h2 id="pass-h">Your entry pass</h2>
      <div style={{ display: 'inline-block', maxWidth: '100%', background: '#fff', color: '#111', borderRadius: 12, padding: 16 }}>
        <QrCode text={pass.url} label={`Entry pass QR code for ${pass.name}`} />
        <p style={{ margin: '8px 0 0', fontWeight: 700 }}>{pass.name}</p>
        <p style={{ margin: 0 }}>Party of {pass.partySize}</p>
      </div>
      <p>Show this at the entrance.</p>
      <button type="button" className="btn" onClick={() => downloadQrPng(pass.url, 'entry-pass.png')}>Save to your phone</button>
    </section>
  );
}

const OFFLINE = 'We could not reach the server. Please check your connection and try again.';
const post = (path: string, body: unknown) =>
  fetch(`/api/invitations/i/${slug}/gifts/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// "I'll give this": the guest's name (locked with a guest link) and Turnstile, in a native modal dialog.
function ReserveDialog({ item, guest, style, onClose, onReserved, onTaken }: {
  item: WishItem; guest?: Guest; style: CSSProperties; onClose: () => void; onReserved: () => void; onTaken: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(guest?.name ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const turnstile = useTurnstile();
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!turnstile.token) return setError('Please wait for the anti-spam check to finish, then try again.');
    setSending(true);
    setError('');
    try {
      const res = await post('reserve', { itemId: item.id, name, turnstileToken: turnstile.token, ...(guest ? { guestToken } : {}) });
      if (res.ok) return onReserved();
      const message = (await res.json().catch(() => null))?.error || 'Something went wrong. Please try again.';
      if (res.status === 409) return onTaken(message);
      setError(message);
    } catch {
      setError(OFFLINE);
    } finally {
      setSending(false);
    }
    turnstile.reset();
  }

  return (
    <dialog ref={dialog} className="inv inv-dialog" style={style} aria-labelledby="wish-dialog-h" onClose={onClose}>
      <form className="rsvp" onSubmit={submit}>
        <h2 id="wish-dialog-h">I'll give this</h2>
        <p className="inv-dialog-item">{item.name}</p>
        <div>
          <label htmlFor="wish-name">Your name</label>
          {guest
            ? <input id="wish-name" type="text" readOnly aria-describedby="wish-name-note" value={name} />
            : <input id="wish-name" type="text" required maxLength={80} autoComplete="name" aria-describedby="wish-name-note" value={name} onChange={(e) => setName(e.target.value)} />}
          <p id="wish-name-note" className="rsvp-note">{guest ? 'Only the hosts will see your name. You can undo this later from this link.' : 'Only the hosts will see your name.'}</p>
        </div>
        <div>
          <div ref={turnstile.ref} className="rsvp-turnstile" />
          {turnstile.error && <p className="rsvp-error">{turnstile.error}</p>}
        </div>
        {error && <p className="rsvp-error" role="alert">{error}</p>}
        <div className="inv-dialog-actions">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="btn btn-solid" disabled={sending}>{sending ? 'Saving…' : 'Confirm'}</button>
        </div>
      </form>
    </dialog>
  );
}

const Plain = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="inv plain" style={schemeVars(NEUTRAL)}>
    <div>
      <Ornament className="plain-orn" />
      <h1>{title}</h1>
      {children}
      <Ornament className="plain-orn" />
    </div>
  </main>
);

function Guest() {
  const [data, setData] = useState<Data>({ state: 'loading' });
  const audio = useRef<HTMLAudioElement>(null);
  const [opened, setOpened] = useState(false);
  const onDone = useCallback(() => setOpened(true), []);
  const page = useRef<HTMLDivElement>(null);
  // Sections rise in once the opening is gone (at once when there is none)
  useReveal(page, data.state === 'live' && (opened || !data.intro));
  const [reserving, setReserving] = useState<WishItem | null>(null);
  const [booth, setBooth] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [wishMessage, setWishMessage] = useState<{ id: number; text: string; error?: boolean } | null>(null);
  // Updates one wish list item in place and moves focus to its card, since the button the guest used is gone.
  const patchItem = (id: number, patch: Partial<WishItem>) => {
    setData((d) => d.state === 'live' ? { ...d, giftItems: d.giftItems?.map((it) => it.id === id ? { ...it, ...patch } : it) } : d);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-wish="${id}"]`)?.focus());
  };
  async function release(item: WishItem) {
    setBusyId(item.id);
    setWishMessage(null);
    try {
      const res = await post('release', { itemId: item.id, guestToken });
      if (res.ok) patchItem(item.id, { reserved: false, reservedByYou: undefined });
      else setWishMessage({ id: item.id, text: (await res.json().catch(() => null))?.error || 'Something went wrong. Please try again.', error: true });
    } catch {
      setWishMessage({ id: item.id, text: OFFLINE, error: true });
    } finally {
      setBusyId(null);
    }
  }
  // Once the opening is gone the invitation is no longer inert, so focus moves to its heading (the page itself without one).
  useEffect(() => {
    if (!opened) return;
    const target = document.querySelector<HTMLElement>('.inv-root main h1') ?? document.querySelector<HTMLElement>('.inv-root main');
    if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
  }, [opened]);
  // After a reply with a guest link the entry pass may now exist: refetch quietly, keeping the page as it is on failure
  const refreshGuest = () => {
    fetch(`/api/invitations/i/${slug}?g=${encodeURIComponent(guestToken)}`)
      .then(async (res) => { const b = res.ok ? await res.json() : null; if (b?.state === 'live') setData((d) => d.state === 'live' ? { ...d, pass: b.pass, guest: b.guest } : d); })
      .catch(() => {});
  };
  useEffect(() => {
    if (!slug) return setData({ state: 'missing' });
    fetch(`/api/invitations/i/${slug}${guestToken ? `?g=${encodeURIComponent(guestToken)}` : ''}`)
      .then(async (res) => setData(res.ok ? await res.json() : { state: 'missing' }))
      .catch(() => setData({ state: 'offline' }));
  }, []);

  switch (data.state) {
    case 'loading':
      return <main className="inv plain" style={schemeVars(NEUTRAL)}><p className="plain-loading" role="status">Opening your invitation…</p></main>;
    case 'live': {
      // Cover and music sit outside InvitationView, so studio and admin previews never show them
      const scheme = effectiveScheme(data.colorScheme, data.style ?? {});
      const promo = data.productType === 'promo_page';
      const card = data.intro ? occasionOf(data.productType)?.card(data.details) : undefined;
      const item = reserving;
      const premium = data.tier === 'premium'; // the server already strips these for Standard; this is the second guard
      const boothOn = premium && !!data.extras?.booth?.enabled;
      const photosOn = premium && !!data.extras?.guestPhotos?.enabled;
      const events: EventData = {
        ...viewEvents(data),
        onReserve: (it) => { setWishMessage(null); setReserving(it); }, onRelease: release, busyId, wishMessage,
        // Under the gallery: the photo booth button and the "Share your photos" form, each when it's switched on
        guestShare: boothOn || photosOn ? <>
          {boothOn && (
            <p className="inv-booth-cta">
              <button type="button" className="btn btn-solid inv-booth-open" onClick={() => setBooth(true)}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.6" /></svg>
                Photo booth
              </button>
            </p>
          )}
          {photosOn && <GuestShare slug={slug} guestName={data.guest?.name} guestToken={data.guest ? guestToken : undefined} />}
        </> : undefined,
      };
      const fonts = schemeVars(scheme, data.style) as Record<string, string>;
      const boothCard = occasionOf(data.productType)?.card(data.details);
      return (
        <>
          {card && <OpeningStage layoutKey={data.layoutKey as LayoutKey} card={card} scheme={scheme} style={data.style ?? {}} cover={coverFor(data.style, data.photos).cover?.url}
            age={typeof data.details?.age === 'number' ? data.details.age : undefined} greeting={data.guest?.name} mode={promo ? 'auto' : 'tap'}
            onOpen={() => audio.current?.play().catch(() => {})} onDone={onDone} />}
          {/* Behind the aria-modal cover the page is inert, so keyboard and screen readers cannot reach it */}
          <div ref={page} inert={!!card && !opened} aria-hidden={card && !opened ? true : undefined} data-opening={card && !opened ? '' : undefined}>
          <InvitationView layoutKey={data.layoutKey} tier={premium ? 'premium' : 'standard'} scheme={data.colorScheme} details={promo ? { ...data.details, logo: data.logo, ended: !data.orderingOpen, hasPromoCode: data.hasPromoCode, promoPercent: data.promoPercent, saleCount: (data.items ?? []).filter((i) => i.salePriceCentavos !== null && i.availability !== 'soldout').length, bestDeal: bestDeal(data.items ?? []) } : data.details} photos={data.photos} giftQr={data.giftQr ?? undefined} style={data.style} events={events}
            rsvpSlot={promo
              ? <Shop slug={slug} items={data.items ?? []} details={data.details} orderingOpen={!!data.orderingOpen} hasPromoCode={!!data.hasPromoCode} view={SHOP_VIEW[data.layoutKey]} />
              : <>
              {data.guest && <p className="rsvp-dear">Dear {data.guest.name},</p>}
              {data.rsvpOpen ? <RsvpForm options={eventOptions(data.extras?.events, occasionOf(data.productType)?.label ?? 'Event')} askKids={!!data.askKids} productType={data.productType} guest={data.guest} onSent={data.guest ? refreshGuest : undefined} /> : <p className="rsvp-closed">RSVPs are now closed. Thank you!</p>}
              {data.pass && <EntryPass pass={data.pass} />}
            </>} />
          {/* Every shared page, Standard and Premium, brings guests to the shop */}
          {(() => {
            const promo = data.productType === 'promo_page';
            const href = `${promo ? '/promo-pages' : '/designs'}?utm_source=shared_page&utm_medium=referral&utm_campaign=made_with_${promo ? 'promo' : 'invitation'}`;
            return (
              <aside className="inv-made-with" style={fonts as CSSProperties} aria-label="Made with JLC Solutions">
                <div>
                  <p>{promo ? 'Want a page like this for your business?' : 'Loved this invitation? Make your own.'}</p>
                  <p className="inv-made-with-sub">Made with JLC Solutions · from ₱299</p>
                </div>
                <a href={href}>{promo ? 'See Promo Page designs' : 'See invitation designs'}</a>
              </aside>
            );
          })()}
          {item && (
            <ReserveDialog item={item} guest={data.guest} style={schemeVars(scheme, data.style)} onClose={() => setReserving(null)}
              onReserved={() => {
                setReserving(null);
                patchItem(item.id, { reserved: true, reservedByYou: data.guest ? true : undefined });
                if (!data.guest) setWishMessage({ id: item.id, text: 'Thank you! The hosts will know this gift is from you.' });
              }}
              onTaken={(text) => { setReserving(null); patchItem(item.id, { reserved: true }); setWishMessage({ id: item.id, text, error: true }); }} />
          )}
          {booth && boothOn && (
            <Suspense fallback={null}>
              <PhotoBooth style={{ '--serif': fonts['--serif'], '--sans': fonts['--sans'] } as CSSProperties}
                colors={{ primary: scheme.primary, accent: scheme.accent, background: scheme.background, text: scheme.text }}
                card={{ headline: boothCard?.headline ?? '', kicker: boothCard?.kicker ?? '', dateLine: boothCard?.dateLine ?? '' }}
                defaultFrame={data.extras?.booth?.frame} slug={slug} canAdd={photosOn}
                guestName={data.guest?.name} guestToken={data.guest ? guestToken : undefined} onClose={() => setBooth(false)} />
            </Suspense>
          )}
          {data.music && <MusicToggle ref={audio} music={data.music} scheme={scheme} />}
          </div>
        </>
      );
    }
    case 'expired':
      return (
        <Plain title={data.title}>
          <p>This celebration has passed.</p>
          <p>Thank you for being part of their story.</p>
        </Plain>
      );
    case 'offline':
      return (
        <Plain title="We couldn't open this invitation">
          <p>Please check your connection and try again.</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button>
        </Plain>
      );
    default:
      return (
        <Plain title="Invitation not available">
          <p>This invitation link is not active. Please check the link with whoever shared it.</p>
        </Plain>
      );
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><Guest /></StrictMode>);
