// /manage#<token>: the couple edits their invitation (the one editor) and sees RSVPs. The token lives only in memory and goes in a header.
// /manage?inv=<id>: the same page, reached from /account; the stored customer session authorises it instead.
import React from 'react';
import { ArrowLeft, Download, KeyRound } from 'lucide-react';
import { Alert, Field, Link, inputCls, useInvitationFonts, useTurnstile } from './kit';
import LinkBox, { primaryBtn } from './LinkBox';
import QrCode from './QrCode';
import GuestLinks from './GuestLinks';
import OrdersTab from '../promo/OrdersTab';
import InsightsTab from '../promo/InsightsTab';
import EditorPage, { type Manage } from './EditorPage';
import { readSession } from './customer-ui';
import { eventHeadcounts, rsvpEventsText } from '../../shared/extras';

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
  const [msg, setMsg] = React.useState('');
  const [section, setSection] = React.useState<SectionId>('edit');
  const api = React.useCallback((path: string, init?: RequestInit) => fetch(`/api/invitations/manage${path}`, { ...init, headers: { ...init?.headers, ...auth } }), [auth]);
  const promoApi = React.useCallback((path: string, init?: RequestInit) => fetch(`/api/promo/manage${path}`, { ...init, headers: { ...init?.headers, ...auth } }), [auth]);

  React.useEffect(() => {
    if (!auth) return;
    api('').then(async (res) => {
      if (res.status === 404) return setData('missing');
      if (!res.ok) return setData('offline');
      setData(await res.json());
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

  // A draft or ordered invitation opened here (its own token) is edited like on /edit; guests come once it is live
  if (data.stage !== 'live') return <EditorPage btn={btn} auth={auth} initial={data} />;
  const isPromo = data.productType === 'promo_page';
  const guestUrl = `${window.location.origin}/${isPromo ? 'c' : 'i'}/${data.slug}`;
  const kids = data.askKids;
  const yes = data.rsvps.filter((r) => r.attending);
  const evOpts = data.eventOptions ?? [];

  async function downloadCsv() {
    const res = await api('/rsvps.csv').catch(() => null);
    if (!res?.ok) return setMsg('Could not download the RSVPs. Please try again.');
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

        {msg && <Alert>{msg}</Alert>}
        {isPromo ? (
          <>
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

      {/* Stays mounted so unsaved typing survives a section switch */}
      <div id="mp-panel-edit" role="tabpanel" aria-labelledby="mp-tab-edit" hidden={section !== 'edit'}><EditorPage btn={btn} auth={auth} initial={data} /></div>
    </div>
  );
}

const SECTIONS = [{ id: 'edit', label: 'Edit invitation' }, { id: 'guests', label: 'Guests & RSVPs' }] as const;
const PROMO_SECTIONS = [{ id: 'edit', label: 'Edit page' }, { id: 'orders', label: 'Orders' }, { id: 'insights', label: 'Insights' }] as const;
type SectionId = (typeof SECTIONS | typeof PROMO_SECTIONS)[number]['id'];

// The manage page's areas as one tablist (arrow keys move between tabs)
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
