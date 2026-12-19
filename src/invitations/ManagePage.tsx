// /manage#<token>: the couple edits their invitation and sees RSVPs. The token lives only in memory and goes in a header.
// /manage?inv=<id>: the same page, reached from /account; the stored customer session authorises it instead.
import React from 'react';
import { ArrowLeft, Download, KeyRound } from 'lucide-react';
import InvitationView from './InvitationView';
import { Alert, Field, Link, PaneToggle, inputCls, photoSrc, useInvitationFonts, useTurnstile } from './kit';
import LinkBox, { primaryBtn } from './LinkBox';
import QrCode from './QrCode';
import GuestLinks from './GuestLinks';
import ProductsTab from '../promo/ProductsTab';
import OrdersTab from '../promo/OrdersTab';
import InsightsTab from '../promo/InsightsTab';
import EventFeatures from './features/EventFeatures';
import { readSession } from './customer-ui';
import { formOf } from './forms';
import type { Scheme } from './parts';
import { effectiveScheme, resolveCoverIndex } from './style-render';
import type { InvitationStyle } from '../../shared/invitation-style';
import DesignTab from './studio/DesignTab';
import PhotosTab from './studio/PhotosTab';
import PreviewFrame from './studio/PreviewFrame';
import { useTracks } from './studio/PremiumExtras';
import OwnMusic, { type CustomMusic } from './studio/OwnMusic';
import { photoLimit, type Tier } from '../../shared/tiers';
import { PROMO_LIMITS } from '../../shared/promo-pages';
import { eventHeadcounts, rsvpEventsText, type Extras } from '../../shared/extras';
import { viewEvents } from './event-view';
import type { AttirePhoto } from './features/AttireTab';
import type { GiftItem } from './features/GiftsTab';
import type { Msg } from './features/shared';

type Rsvp = { guestName: string; attending: boolean; partySize: number; kidsCount: number; message: string; submitted: string; guestId?: number | null; events?: string[] | null };
type Manage = { tier?: Tier; slug: string; productType: string; askKids: boolean; title: string; design: { name: string; layoutKey: string; colorSchemes?: Scheme[] }; colorScheme: Scheme; style?: InvitationStyle; details: any; photos: string[]; giftQr?: string | null; logo?: string; purchased?: string; customMusic?: CustomMusic | null; rsvps: Rsvp[]; eventOptions?: { id: string; label: string }[]; extras?: Extras; attirePhotos?: AttirePhoto[]; giftItems?: GiftItem[]; guestPhotos?: string[] };

// Read once and drop the fragment from the address bar and history right away.
let memoryToken: string | null = null;
function takeToken(): string {
  if (memoryToken === null) {
    memoryToken = decodeURIComponent(window.location.hash.slice(1));
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  return memoryToken;
}

function ResendForm({ btn }: { btn: string }) {
  const [email, setEmail] = React.useState('');
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = React.useState('');
  const turnstile = useTurnstile();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!turnstile.token) return setError('Please wait for the anti-spam check to finish, then try again.');
    setState('sending');
    setError('');
    try {
      const res = await fetch('/api/invitations/resend', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, turnstileToken: turnstile.token }) });
      if (res.ok) return setState('sent');
      setError((await res.json().catch(() => null))?.error || 'Something went wrong. Please try again.');
    } catch {
      setError('We could not reach the server. Please check your connection and try again.');
    }
    turnstile.reset();
    setState('idle');
  }
  if (state === 'sent') return <Alert kind="success">If that email has a live invitation, we've sent its links. Check your inbox (and spam folder) in a few minutes. Older manage links stop working.</Alert>;
  return (
    <form onSubmit={submit} className="space-y-4 text-left">
      <Field label="Email used at checkout">
        <input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <div ref={turnstile.ref} className="min-h-[65px]" />
      {turnstile.error && <p role="alert" className="text-xs text-red-600">{turnstile.error}</p>}
      {error && <Alert>{error}</Alert>}
      <button type="submit" disabled={state === 'sending'} className={`w-full px-6 py-3 rounded-full text-xs font-bold uppercase tracking-wider font-display text-white cursor-pointer disabled:opacity-60 ${btn}`}>
        {state === 'sending' ? 'Sending…' : 'Email me my links'}
      </button>
    </form>
  );
}

export default function ManagePage({ btn }: { btn: string }) {
  useInvitationFonts();
  const token = takeToken();
  const invId = new URLSearchParams(window.location.search).get('inv');
  // Session mode: every manage request carries the customer token and the invitation id instead of a manage token
  const [auth] = React.useState<Record<string, string> | null>(() => {
    if (!invId) return token ? { 'X-Manage-Token': token } : null;
    const session = readSession();
    return session ? { 'X-Customer-Token': session.token, 'X-Invitation-Id': invId } : null;
  });
  const [data, setData] = React.useState<Manage | null | 'missing' | 'offline'>(auth ? null : 'missing');
  const [draft, setDraft] = React.useState<any>(null);
  const [photos, setPhotos] = React.useState<string[]>([]);
  const [giftQr, setGiftQr] = React.useState<string | null>(null); // stored key or a new data URL
  const [logo, setLogo] = React.useState<string | null>(null); // promo pages: stored key or a new data URL
  // style.cover.photo is kept as an index into photos while editing; the server stores it as the photo key.
  const [style, setStyle] = React.useState<InvitationStyle>({});
  const [scheme, setScheme] = React.useState('');
  const [customMusic, setCustomMusic] = React.useState<CustomMusic | null>(null);
  // Event features live here so the preview shows the tabs' saved changes
  const [extras, setExtras] = React.useState<Extras>({});
  const [attirePhotos, setAttirePhotos] = React.useState<AttirePhoto[]>([]);
  const [giftItems, setGiftItems] = React.useState<GiftItem[]>([]);
  const [msg, setMsg] = React.useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [positioning, setPositioning] = React.useState(false);
  const [view, setView] = React.useState<'edit' | 'preview'>('edit');
  const [section, setSection] = React.useState<SectionId>('edit');

  const tracks = useTracks(typeof data === 'object' && data?.tier === 'premium');
  const api = React.useCallback((path: string, init?: RequestInit) => fetch(`/api/invitations/manage${path}`, { ...init, headers: { ...init?.headers, ...auth } }), [auth]);

  const promoApi = React.useCallback((path: string, init?: RequestInit) => fetch(`/api/promo/manage${path}`, { ...init, headers: { ...init?.headers, ...auth } }), [auth]);

  React.useEffect(() => {
    if (!auth) return;
    api('').then(async (res) => {
      if (res.status === 404) return setData('missing');
      if (!res.ok) return setData('offline');
      const d: Manage = await res.json();
      setData(d);
      setDraft(formOf(d.productType)?.toDraft(d.details) ?? null);
      setPhotos(d.photos);
      setGiftQr(d.giftQr ?? null);
      setLogo(d.logo ?? null);
      setCustomMusic(d.customMusic ?? null);
      setExtras(d.extras ?? {});
      setAttirePhotos(d.attirePhotos ?? []);
      setGiftItems(d.giftItems ?? []);
      setStyle(resolveCoverIndex(d.style ?? {}, d.photos));
      setScheme(d.colorScheme.name ?? '');
    }).catch(() => setData('offline'));
  }, []);

  if (data === null) return <p className="py-24 text-center text-sm text-slate-500">Loading your invitation…</p>;
  if (data === 'offline') return <p className="py-24 px-4 text-center text-sm text-slate-600">We could not load your invitation. Please check your connection and open your manage link again.</p>;
  if (data === 'missing' && invId) {
    return (
      <div className="bg-ivory py-20 px-4 select-text font-sans text-ink">
        <div className="max-w-md mx-auto rounded-card border border-gold-light bg-white shadow-card p-8 text-center space-y-4">
          <h1 className="font-serif text-3xl font-semibold leading-tight">Please sign in to manage this invitation</h1>
          <div className="mx-auto h-px w-16 bg-gold" aria-hidden="true" />
          <p className="text-sm text-ink/80">Your session may have ended, or this invitation isn't on your account or isn't live. Sign in with the email you ordered with to see your invitations.</p>
          <Link href="/account" className={primaryBtn}>Sign in</Link>
        </div>
      </div>
    );
  }
  if (data === 'missing') {
    return (
      <div className="bg-slate-50 py-20 px-4 select-text">
        <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 bg-slate-100 text-slate-700 rounded-full flex items-center justify-center mx-auto"><KeyRound className="h-6 w-6" /></div>
            <h1 className="text-xl font-extrabold text-slate-900 font-display">This manage link doesn't work</h1>
            <p className="text-sm text-slate-600">It may be an older link (each new email replaces the previous one), or the invitation is no longer live. Enter the email you used at checkout and we'll send fresh links.</p>
          </div>
          <ResendForm btn={btn} />
          <p className="text-center text-sm text-slate-600">Or <Link href="/account" className="font-semibold text-slate-900 underline">sign in to your account</Link> with the same email.</p>
        </div>
      </div>
    );
  }

  const form = formOf(data.productType);
  if (!form || !draft) return <p className="py-24 px-4 text-center text-sm text-slate-600">This invitation type can't be edited online yet. Please contact us.</p>;
  const isPromo = data.productType === 'promo_page';
  const guestUrl = `${window.location.origin}/${isPromo ? 'c' : 'i'}/${data.slug}`;
  const check = form.check(draft);
  // The end-date window counts from the purchase day (the server's rule), so the hint shows what is left of it
  const daysLeft = data.purchased ? Math.max(0, PROMO_LIMITS.endDays[data.tier === 'premium' ? 'premium' : 'standard'] - Math.floor((Date.now() - Date.parse(data.purchased)) / 86_400_000)) : PROMO_LIMITS.endDays.standard;
  const kids = data.askKids;
  const yes = data.rsvps.filter((r) => r.attending);
  const evOpts = data.eventOptions ?? [];
  const schemes = data.design.colorSchemes?.length ? data.design.colorSchemes : [data.colorScheme];
  const chosen = scheme === 'Custom' && style.colors ? { ...data.colorScheme, name: 'Custom' } : schemes.find((s) => s.name === scheme) ?? data.colorScheme;

  // Saves the details, photos, gift QR, design and scheme. The Attire & motif and Gifts tabs pass tabOnly: they save just the
  // dress code, gift note and QR on top of the last saved invitation, so unsaved Edit details changes stay unsaved.
  async function saveEdits(tabOnly = false): Promise<Msg> {
    if (!tabOnly && check.ok === false) return { kind: 'error', text: `Please fix this first in Edit details: ${check.error}.` };
    const gift = giftQr === null || giftQr?.startsWith('data:') ? { giftQr } : {};
    const logoPart = isPromo && (logo === null || logo.startsWith('data:')) ? { logo } : {}; // a stored key means keep
    // Without style the server keeps the stored one; photos must be the saved keys or they would be removed
    const payload = tabOnly
      ? { details: { ...data!.details, dressCode: draft.dressCode, giftsNote: draft.giftsNote }, photos: data!.photos, ...gift }
      : { details: check.ok ? check.details : draft, photos, ...gift, ...logoPart, style, ...(chosen.name !== data!.colorScheme.name ? { colorScheme: chosen.name } : {}) };
    try {
      const res = await api('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        const saved = form!.toDraft(body.details);
        setDraft(tabOnly ? { ...draft, dressCode: saved.dressCode, giftsNote: saved.giftsNote } : saved);
        setGiftQr(body.giftQr ?? null);
        if (isPromo) setLogo(body.logo ?? null);
        if (!tabOnly) {
          setPhotos(body.photos);
          setStyle(resolveCoverIndex(body.style ?? {}, body.photos));
        }
        setData({ ...data!, details: body.details, photos: body.photos, giftQr: body.giftQr, ...(isPromo ? { logo: body.logo ?? undefined } : {}), ...(tabOnly ? {} : { colorScheme: chosen, style: body.style }) });
        return { kind: 'success', text: 'Saved. Your guests see the changes right away.' };
      }
      return { kind: 'error', text: res.status === 404 ? (invId ? 'We could not save: please sign in again from My account, then try again.' : 'This manage link no longer works. Request fresh links from this page after reloading.') : body.error || 'Something went wrong. Please try again.' };
    } catch {
      return { kind: 'error', text: 'We could not reach the server. Please check your connection and try again.' };
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setMsg(await saveEdits());
    setSaving(false);
  }

  async function downloadCsv() {
    const res = await api('/rsvps.csv').catch(() => null);
    if (!res?.ok) return setMsg({ kind: 'error', text: 'Could not download the RSVPs. Please try again.' });
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `rsvps-${data && typeof data === 'object' ? data.slug : 'invitation'}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="bg-slate-50 select-text">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 space-y-4">
          {invId && (
            <Link href="/account" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My invitations
            </Link>
          )}
          <div>
            <p className="text-[10px] uppercase font-extrabold tracking-widest text-slate-600 font-mono">Manage your {isPromo ? 'promo page' : 'invitation'} · {data.design.name}</p>
            <h1 className="text-2xl font-extrabold text-slate-900 font-display">{data.title}</h1>
          </div>
          <LinkBox url={guestUrl} title={data.title} label={isPromo ? 'Your promo page link' : undefined} />
          {isPromo && <QrCode text={guestUrl} label="QR code for your promo page link" download="promo-page-qr.png" />}
          <p className="text-xs text-slate-600">{isPromo ? "Share this link with your customers. Keep this manage page's link private: anyone with it can edit your page." : invId ? 'Share this link with all your guests, or give each guest their own link in Guests & RSVPs.' : "Share the guest link. Keep this manage page's link private: anyone with it can edit your invitation."}</p>
        </div>

        <SectionTabs sections={isPromo ? PROMO_SECTIONS : SECTIONS} section={section} setSection={setSection} />

        {isPromo ? (
          <>
            <div id="mp-panel-products" role="tabpanel" aria-labelledby="mp-tab-products" hidden={section !== 'products'}><ProductsTab api={promoApi} tier={data.tier === 'premium' ? 'premium' : 'standard'} /></div>
            <div id="mp-panel-orders" role="tabpanel" aria-labelledby="mp-tab-orders" hidden={section !== 'orders'}><OrdersTab api={promoApi} slug={data.slug} /></div>
            <div id="mp-panel-insights" role="tabpanel" aria-labelledby="mp-tab-insights" hidden={section !== 'insights'}><InsightsTab api={promoApi} premium={data.tier === 'premium'} /></div>
          </>
        ) : (
        <div id="mp-panel-guests" role="tabpanel" aria-labelledby="mp-tab-guests" hidden={section !== 'guests'} className="space-y-6">
        <GuestLinks api={api} slug={data.slug} />

        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 space-y-4" aria-labelledby="rsvp-h">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="rsvp-h" className="text-lg font-extrabold text-slate-900 font-display">
              RSVPs <span className="text-sm font-normal text-slate-500">· {yes.length} attending ({kids ? `${yes.reduce((n, r) => n + r.partySize, 0)} adults, ${yes.reduce((n, r) => n + r.kidsCount, 0)} kids` : `${yes.reduce((n, r) => n + r.partySize, 0)} guests`}) · {data.rsvps.length - yes.length} declined</span>
            </h2>
            <button type="button" onClick={downloadCsv} disabled={!data.rsvps.length} className="inline-flex items-center px-4 py-2 rounded-full border border-slate-300 text-xs font-bold uppercase tracking-wider font-display text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50">
              <Download className="h-4 w-4 mr-1.5" /> Download CSV
            </button>
          </div>
          {evOpts.length > 0 && yes.length > 0 && (
            <p className="text-sm text-slate-700">{eventHeadcounts(yes, evOpts).map((o) => `${o.label}: ${kids ? `${o.adults} adults, ${o.kids} kids` : `${o.adults} guests`}`).join(' · ')}</p>
          )}
          {data.rsvps.length === 0 ? <p className="text-sm text-slate-500">No RSVPs yet. They'll appear here as guests respond.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-[10px] uppercase tracking-widest text-slate-600 font-mono">
                  <tr><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Attending</th><th className="py-2 pr-4">{kids ? 'Adults' : 'Party'}</th>{kids && <th className="py-2 pr-4">Kids</th>}{evOpts.length > 0 && <th className="py-2 pr-4">Events</th>}<th className="py-2 pr-4">Message</th><th className="py-2">Received</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rsvps.map((r, i) => (
                    <tr key={i} className="align-top">
                      <td className="py-2 pr-4 font-semibold text-slate-900">{r.guestName}{r.guestId != null && <span className="ml-2 inline-block rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-800 whitespace-nowrap">Guest link</span>}</td>
                      <td className="py-2 pr-4">{r.attending ? 'Yes' : 'No'}</td>
                      <td className="py-2 pr-4">{r.attending ? r.partySize : '–'}</td>
                      {kids && <td className="py-2 pr-4">{r.attending ? r.kidsCount : '–'}</td>}
                      {evOpts.length > 0 && <td className="py-2 pr-4">{r.attending ? rsvpEventsText(r.events ?? null, evOpts) : '–'}</td>}
                      <td className="py-2 pr-4 text-slate-600 whitespace-pre-line min-w-48">{r.message}</td>
                      <td className="py-2 text-slate-500 whitespace-nowrap">{new Date(r.submitted).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </div>
        )}
      </div>

      {/* Edit invitation and Event features share the live preview; panels stay mounted so unsaved typing survives a tab switch */}
      <div hidden={isPromo ? section !== 'edit' : section === 'guests'}>
      <PaneToggle view={view} setView={setView} />
      <div className="max-w-7xl mx-auto lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-8 lg:px-8 lg:pb-8">
        <div className={`${view === 'edit' ? 'block' : 'hidden'} lg:block`}>
        {!isPromo && <div id="mp-panel-features" role="tabpanel" aria-labelledby="mp-tab-features" hidden={section !== 'features'}>
          <EventFeatures api={api} initial={data} extras={extras} onExtras={setExtras} attirePhotos={attirePhotos} onAttirePhotos={setAttirePhotos} giftItems={giftItems} onGiftItems={setGiftItems}
            details={{ dressCode: draft.dressCode ?? '', giftsNote: draft.giftsNote ?? '', giftQr, set: (p) => setDraft({ ...draft, ...p }), setGiftQr, save: () => saveEdits(true) }} />
        </div>}
        <div id="mp-panel-edit" role="tabpanel" aria-labelledby="mp-tab-edit" hidden={section !== 'edit'}>
        <form onSubmit={save} noValidate className="bg-white lg:rounded-3xl lg:border lg:border-slate-200 p-5 sm:p-8 space-y-6">
          <h2 className="text-lg font-extrabold text-slate-900 font-display">Edit details</h2>
          <form.Form draft={draft} onChange={setDraft} lockNames {...(isPromo ? { logo, onLogo: setLogo, qr: giftQr, onQr: setGiftQr, maxDays: daysLeft } : {})} />
          <section aria-label="Design" className="border-t border-slate-200 pt-6">
            <DesignTab schemes={schemes} scheme={chosen.name ?? ''} onScheme={setScheme} style={style} onStyle={setStyle} active tier={data.tier === 'premium' ? 'premium' : undefined} tracks={tracks}
              customMusic={customMusic && { title: customMusic.title, url: `/photos/${customMusic.key}` }}
              ownMusic={data.tier === 'premium' ? <OwnMusic api={api} current={customMusic} onChange={(m) => { setCustomMusic(m); if (!m) setStyle((st) => { const { music, ...rest } = st; return music === 'custom' ? rest : st; }); }} /> : undefined} />
          </section>
          <section aria-label="Photos and cover" className="border-t border-slate-200 pt-6">
            <PhotosTab limit={photoLimit(data.tier ?? 'standard')} photos={photos} onPhotos={setPhotos} style={style} onStyle={setStyle} primary={effectiveScheme(chosen, style).primary} />
          </section>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <button type="submit" disabled={saving} className={`w-full px-6 py-3.5 rounded-full text-sm font-bold uppercase tracking-wider font-display text-white shadow-lg cursor-pointer disabled:opacity-60 ${btn}`}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </form>
        </div>
        </div>
        <section aria-label="Live preview" className={`${view === 'preview' ? 'block' : 'hidden'} lg:block`}>
          <div className="lg:sticky lg:top-28 lg:h-[calc(100vh-8rem)] lg:overflow-y-auto lg:rounded-3xl lg:border lg:border-slate-200 bg-white">
            {style.cover && (
              <div className="flex justify-center pt-3">
                <button type="button" aria-pressed={positioning} onClick={() => setPositioning((p) => !p)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${positioning ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                  {positioning ? 'Done positioning' : 'Position cover'}
                </button>
              </div>
            )}
            {/* The drag handle blocks scrolling, so it is only there while positioning. */}
            <PreviewFrame cover={style.cover} onFocus={positioning ? (f) => style.cover && setStyle({ ...style, cover: { ...style.cover, ...f } }) : undefined}>
              <InvitationView layoutKey={data.design.layoutKey} scheme={chosen} details={isPromo ? { ...form.preview(draft, form.toDraft(data.details)), logo: logo ? photoSrc(logo) : undefined } : form.preview(draft, form.toDraft(data.details))} photos={photos.map(photoSrc)} style={style} giftQr={giftQr ? photoSrc(giftQr) : undefined}
                events={{ ...viewEvents({ extras, guestPhotos: data.guestPhotos }), attirePhotos: attirePhotos.map((p) => ({ url: photoSrc(p.key), caption: p.caption })), giftItems: giftItems.map((g) => ({ ...g, reserved: g.reservedAt != null })) }} />
            </PreviewFrame>
          </div>
        </section>
      </div>
      </div>
    </div>
  );
}

const SECTIONS = [{ id: 'edit', label: 'Edit invitation' }, { id: 'features', label: 'Event features' }, { id: 'guests', label: 'Guests & RSVPs' }] as const;
const PROMO_SECTIONS = [{ id: 'edit', label: 'Edit page' }, { id: 'products', label: 'Products' }, { id: 'orders', label: 'Orders' }, { id: 'insights', label: 'Insights' }] as const;
type SectionId = (typeof SECTIONS | typeof PROMO_SECTIONS)[number]['id'];

// The manage page's three areas as one tablist (arrow keys move between tabs)
function SectionTabs({ sections, section, setSection }: { sections: readonly { id: SectionId; label: string }[]; section: SectionId; setSection: (s: SectionId) => void }) {
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const next = sections[(sections.findIndex((t) => t.id === section) + d + sections.length) % sections.length].id;
    setSection(next);
    document.getElementById(`mp-tab-${next}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Manage your invitation" onKeyDown={onKey} className="flex flex-wrap gap-2">
      {sections.map((t) => (
        <button key={t.id} id={`mp-tab-${t.id}`} role="tab" type="button" aria-selected={section === t.id} aria-controls={`mp-panel-${t.id}`} tabIndex={section === t.id ? 0 : -1} onClick={() => setSection(t.id)}
          className={`min-h-11 rounded-full px-5 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${section === t.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-100'}`}>{t.label}</button>
      ))}
    </div>
  );
}
