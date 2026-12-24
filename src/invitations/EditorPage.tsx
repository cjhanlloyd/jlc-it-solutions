// The one editor, from the first change to the live invitation. What it allows depends on the invitation's stage:
// draft (everything, plus package and design), pending (ordered: names, design and package fixed) and live (as the manage page).
// /designs/<slug>/customise?package=<key>: a new draft is created on the first change (Turnstile), then the address becomes /edit#<token>.
// /edit#<token>: a saved draft (the token stays in the address so a reload resumes it). /edit?order=<REF>: from the order page.
// The manage page renders this for live invitations, passing its auth and the loaded data.
import React from 'react';
import { ArrowLeft } from 'lucide-react';
import InvitationView from './InvitationView';
import { Alert, Field, Link, inputCls, photoSrc, setLeaveGuard, setPrivateMedia, useInvitationFonts, useTurnstile } from './kit';
import { orderKey } from './TrackPage';
import ProductsTab from '../promo/ProductsTab';
import Shop, { SHOP_VIEW } from '../promo/Shop';
import { bestDeal } from '../promo/cart';
import { sampleItemsFor } from '../../shared/promo-samples';
import { formOf } from './forms';
import type { Scheme } from './parts';
import type { LayoutKey } from './layouts';
import { effectiveScheme, resolveCoverIndex } from './style-render';
import type { InvitationStyle } from '../../shared/invitation-style';
import DesignTab from './studio/DesignTab';
import PhotosTab from './studio/PhotosTab';
import PreviewFrame from './studio/PreviewFrame';
import PreviewOpening from './studio/PreviewOpening';
import { useTracks } from './studio/PremiumExtras';
import OwnMusic, { type CustomMusic } from './studio/OwnMusic';
import { switchTo } from './studio/review';
import { clearLegacy, legacyDraft, legacySeed, type LegacyDraft } from './studio/draft';
import AttireTab, { type AttirePhoto } from './features/AttireTab';
import GiftsTab, { type GiftItem } from './features/GiftsTab';
import ScheduleTab from './features/ScheduleTab';
import GalleryTab from './features/GalleryTab';
import GuestPhotosTab from './features/GuestPhotosTab';
import BoothTab from './features/BoothTab';
import CheckinTab from './features/CheckinTab';
import { postJson, saveDirty, withTimeout, type DetailsFields, type SaveRegistry } from './features/shared';
import { forTier, photoLimit, tierOf, type Tier } from '../../shared/tiers';
import { PROMO_LIMITS } from '../../shared/promo-pages';
import { repairedPackageKey, resolveOrderPackage } from '../../shared/packages';
import { occasionOf } from '../../shared/occasions';
import type { Extras } from '../../shared/extras';
import { viewEvents } from './event-view';
import { fetchDesigns, type Design } from '../site/designs-api';
import { track } from '../site/track';
import { useAutosave } from './editor/useAutosave';
import { editorTabs, goneError, LIVE_MSG, standardExtras, type Lock, type Stage, type TabId } from './editor/tabs';
import { editorSteps, stepOneMissing } from './editor/steps';
import PackageSwitch from './editor/PackageSwitch';
import GuestPreview, { DisabledRsvp } from './editor/GuestPreview';
import CheckoutStep from './editor/CheckoutStep';
import StepBar, { STEP_HEADING } from './editor/StepBar';
import StepNav from './editor/StepNav';
import ExtrasStep, { notSavedHint } from './editor/ExtrasStep';
import ReviewStep from './editor/ReviewStep';

type Rsvp = { guestName: string; attending: boolean; partySize: number; kidsCount: number; message: string; submitted: string; guestId?: number | null; events?: string[] | null };
export type Manage = {
  stage: Stage; lock: Lock; packageKey?: string | null; draftForm?: any; designerNotes?: string | null; draftEmail?: string | null;
  tier?: Tier; slug: string; productType: string; askKids: boolean; title: string; design: { slug?: string; name: string; layoutKey: string; colorSchemes?: Scheme[] };
  colorScheme: Scheme; style?: InvitationStyle; details: any; photos: string[]; giftQr?: string | null; logo?: string; purchased?: string; customMusic?: CustomMusic | null;
  rsvps: Rsvp[]; eventOptions?: { id: string; label: string }[]; extras?: Extras; attirePhotos?: AttirePhoto[]; giftItems?: GiftItem[]; guestPhotos?: string[];
};
type Auth = Record<string, string>;
type Changes = Record<string, unknown>;

const DRAFT_KEY = 'jlc_draft:'; // + design slug → draft token, so the design's customise page resumes the draft
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const remember = (slug: string, token: string | null) => { try { if (token) localStorage.setItem(DRAFT_KEY + slug, token); else localStorage.removeItem(DRAFT_KEY + slug); } catch { /* private mode */ } };
const recall = (slug: string) => { try { return localStorage.getItem(DRAFT_KEY + slug); } catch { return null; } };
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// The auth an /edit address carries; the token stays in the hash so a reload resumes the draft.
function authFromAddress(): Auth | null {
  const order = new URLSearchParams(window.location.search).get('order');
  if (order) {
    let token = '';
    try { token = sessionStorage.getItem(orderKey(order.toUpperCase())) ?? ''; } catch { /* private mode */ }
    return token ? { 'X-Order-Reference': order.toUpperCase(), 'X-Order-Token': token } : null;
  }
  let token = '';
  try { token = decodeURIComponent(window.location.hash.slice(1)); } catch { /* malformed */ }
  return token ? { 'X-Manage-Token': token } : null;
}

const EXTRAS_FAILED = 'We could not remove the Premium features (guest photos, photo booth, check-in) from your draft. Please try again.';
const SAVE_WAIT = 15_000; // ms a step waits for its saves before moving on

// A design's empty draft, shaped like the manage GET
// A Premium draft starts with the design's default track; the server does the same when the first save carries no style
const defaultStyle = (d: Design, pkg: ReturnType<typeof resolveOrderPackage>): InvitationStyle => (tierOf(pkg) === 'premium' && d.defaultMusic ? { music: d.defaultMusic } : {});
const newDraft = (d: Design, packageKey: string | null): Manage => ({
  stage: 'draft', lock: 'none', packageKey: resolveOrderPackage(d.packages, packageKey ?? undefined)?.key ?? null, slug: '', productType: d.productType, askKids: false, title: '',
  design: { slug: d.slug, name: d.name, layoutKey: d.layoutKey, colorSchemes: d.colorSchemes }, colorScheme: d.colorSchemes[0], style: defaultStyle(d, resolveOrderPackage(d.packages, packageKey ?? undefined)), details: {}, photos: [], rsvps: [],
});

type Props = { btn: string; slug?: string; auth?: Auth | null; initial?: Manage };

export default function EditorPage({ btn, slug, auth: givenAuth, initial }: Props) {
  useInvitationFonts();
  const orderRef = new URLSearchParams(window.location.search).get('order')?.toUpperCase() ?? null;
  const authRef = React.useRef<Auth | null>(givenAuth !== undefined ? givenAuth : slug ? (recall(slug) ? { 'X-Manage-Token': recall(slug)! } : null) : authFromAddress());
  const [draftToken, setDraftToken] = React.useState(authRef.current?.['X-Manage-Token'] ?? '');
  const [designs, setDesigns] = React.useState<Design[] | null>(null);
  const [data, setData] = React.useState<Manage | null | 'missing' | 'offline' | 'live'>(null);
  const [draft, setDraft] = React.useState<any>(null);
  const [photos, setPhotos] = React.useState<string[]>([]);
  const [giftQr, setGiftQr] = React.useState<string | null>(null);
  const [logo, setLogo] = React.useState<string | null>(null);
  // style.cover.photo is an index into photos while editing; the server stores the photo key
  const [style, setStyle] = React.useState<InvitationStyle>({});
  const [scheme, setScheme] = React.useState('');
  const [customMusic, setCustomMusic] = React.useState<CustomMusic | null>(null);
  const [extras, setExtras] = React.useState<Extras>({});
  // Panels saved in one go each build on the extras the previous one stored, ahead of the next render
  const extrasRef = React.useRef<Extras>({});
  const onExtras = (e: Extras) => { extrasRef.current = e; setExtras(e); };
  const registry = React.useRef<SaveRegistry>(new Map()).current;
  const [attirePhotos, setAttirePhotos] = React.useState<AttirePhoto[]>([]);
  const [giftItems, setGiftItems] = React.useState<GiftItem[]>([]);
  const [notes, setNotes] = React.useState('');
  const [packageKey, setPackageKey] = React.useState<string | undefined>();
  const [designSlug, setDesignSlug] = React.useState('');
  const [at, setAt] = React.useState(0); // the current step; not stored, so a reload starts at step 1
  const [reached, setReached] = React.useState(0);
  const [guest, setGuest] = React.useState(false); // the full-screen guest preview
  const guestOpener = React.useRef<HTMLElement | null>(null); // recorded before leave() disables it, so closing can return focus
  const [busy, setBusy] = React.useState(false);
  const leaving = React.useRef(false);
  const [askMissing, setAskMissing] = React.useState(false); // step 1's Next was refused: list what is still missing
  const [failed, setFailed] = React.useState<string[]>([]); // labels of extras whose save failed on leaving step 3
  const [notice, setNotice] = React.useState('');
  const [positioning, setPositioning] = React.useState(false);
  const turnstile = useTurnstile({ interactionOnly: true }); // only for creating the draft
  const turnstileRef = React.useRef(turnstile);
  turnstileRef.current = turnstile;
  const keyOf = React.useRef(new Map<string, string[]>()); // data URL → the keys the server stored it under
  const [legacy, setLegacy] = React.useState<LegacyDraft | null>(null); // the old customiser's work, until the customer answers
  const [carry, setCarry] = React.useState<number | null>(null); // carrying it over: how many times the server refused it
  const carrying = React.useRef(false);

  const loaded = typeof data === 'object' && data !== null ? data : null;
  const stage = loaded?.stage;
  const stageRef = React.useRef(stage);
  stageRef.current = stage;
  const design = designs?.find((d) => d.slug === designSlug) ?? null;
  const pkg = design ? resolveOrderPackage(design.packages, packageKey) : null;
  const tier: Tier = stage === 'draft' && pkg ? tierOf(pkg) : loaded?.tier ?? 'standard';
  const tracks = useTracks(tier === 'premium' && loaded?.productType !== 'promo_page');

  // Private media for anything not live: fetched once per key with the editor's auth.
  const [, mediaLoaded] = React.useReducer((n: number) => n + 1, 0);
  const media = React.useRef(new Map<string, string>());
  const resolve = React.useCallback((key: string) => {
    const urls = media.current;
    const u = urls.get(key);
    if (u !== undefined) return u || BLANK;
    urls.set(key, '');
    fetch(`/api/invitations/manage/file/${key}`, { headers: authRef.current ?? {} })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      // The site's CSP allows data: images and blob: media only
      .then((b) => (b.type.startsWith('audio/') ? URL.createObjectURL(b)
        : new Promise<string>((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = no; fr.readAsDataURL(b); })))
      .then((u) => { urls.set(key, u); mediaLoaded(); }, () => {});
    return BLANK;
  }, []);
  setPrivateMedia(stage && stage !== 'live' ? resolve : null); // before the children render, so no /photos/ request is made for a draft
  React.useEffect(() => () => {
    setPrivateMedia(null);
    media.current.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u));
    media.current.clear(); // StrictMode runs this once on mount; a later render fetches again
  }, []);

  function adoptLoaded(d: Manage) {
    const form = formOf(d.productType);
    setData(d);
    setDraft(form ? form.toDraft(d.draftForm ?? d.details) : null);
    setPhotos(d.photos);
    setGiftQr(d.giftQr ?? null);
    setLogo(d.logo ?? null);
    setCustomMusic(d.customMusic ?? null);
    onExtras(d.extras ?? {});
    setAttirePhotos(d.attirePhotos ?? []);
    setGiftItems(d.giftItems ?? []);
    setStyle(resolveCoverIndex(d.style ?? {}, d.photos));
    setScheme(d.colorScheme?.name ?? '');
    setNotes(d.designerNotes ?? '');
    setPackageKey(d.packageKey ?? undefined);
    setDesignSlug(d.design.slug ?? '');
  }

  React.useEffect(() => {
    let alive = true;
    (async () => {
      let d: Manage | null = initial ?? null;
      if (!d && authRef.current) {
        const res = await fetch('/api/invitations/manage', { headers: authRef.current }).catch(() => null);
        if (!alive) return;
        if (!res) return setData('offline');
        if (res.status === 410) return setData('live');
        if (res.ok) d = await res.json();
        else if (res.status !== 404) return setData('offline');
        // The design's customise page only resumes an unordered draft; anything else starts afresh
        if (slug && d?.stage !== 'draft') { remember(slug, null); authRef.current = null; setDraftToken(''); d = null; }
        else if (!d) return setData('missing');
      }
      const all = initial ? null : await fetchDesigns().catch(() => null);
      if (!alive) return;
      if (!initial && !all) return setData('offline');
      setDesigns(all);
      if (!d) {
        const des = all!.find((x) => x.slug === slug);
        if (!des || !formOf(des.productType)) return setData('missing');
        document.title = `Customise ${des.name} | JLC Solutions`;
        d = newDraft(des, new URLSearchParams(window.location.search).get('package'));
        const old = await legacyDraft(slug!);
        if (!alive) return;
        setLegacy(old);
      }
      adoptLoaded(d);
    })();
    return () => { alive = false; };
  }, []);

  const form = loaded ? formOf(loaded.productType) : null;
  const isPromo = loaded?.productType === 'promo_page';
  const check = form && draft ? form.check(draft) : null;
  const schemes: Scheme[] = (stage === 'draft' && design ? design.colorSchemes : loaded?.design.colorSchemes?.length ? loaded.design.colorSchemes : loaded ? [loaded.colorScheme] : []) as Scheme[];
  const base = schemes.find((s) => s.name === scheme) ?? loaded?.colorScheme ?? schemes[0];
  const chosen = scheme === 'Custom' && style.colors && base ? { ...base, name: 'Custom' } : base;
  const editable = !!loaded && loaded.lock !== 'all' && !!draft && !legacy; // editing waits for the answer about earlier work

  // Every saved field as it is now; useAutosave sends the ones that changed
  const payload: Changes = {
    draftForm: draft, details: check?.ok ? check.details : undefined, colorScheme: chosen?.name, style, photos, giftQr, ...(isPromo ? { logo } : {}),
    ...(stage === 'draft' ? { designSlug, packageKey: pkg?.key, ...(pkg?.kind === 'custom' ? { designerNotes: notes } : {}) } : {}),
  };
  const latest = React.useRef(payload);
  latest.current = payload;
  const liveProblem = React.useRef('');
  liveProblem.current = check && check.ok === false ? `Please fix this first in Details: ${check.error}.` : '';

  // The server stored these data URLs under keys: use the keys from now on (never from a save that sent no photos).
  // A list per data URL, because the same picture may be added twice and gets a key each time.
  const mapList = (list: string[]) => {
    const seen = new Map<string, number>();
    return list.map((p) => {
      const n = seen.get(p) ?? 0;
      seen.set(p, n + 1);
      return keyOf.current.get(p)?.[n] ?? p;
    });
  };
  const one = (p: unknown) => (typeof p === 'string' ? keyOf.current.get(p)?.[0] ?? p : p);
  function adopt(sent: Changes, got: { photos?: string[]; giftQr?: string | null; logo?: string | null }) {
    const map = keyOf.current;
    if (Array.isArray(sent.photos) && Array.isArray(got.photos) && got.photos.length === sent.photos.length) {
      const seen = new Map<string, number>();
      (sent.photos as string[]).forEach((p, i) => {
        const n = seen.get(p) ?? 0;
        seen.set(p, n + 1);
        if (!p.startsWith('data:')) return;
        const keys = map.get(p) ?? [];
        keys[n] = got.photos![i];
        map.set(p, keys);
      });
    }
    if (typeof sent.giftQr === 'string' && sent.giftQr.startsWith('data:') && got.giftQr) map.set(sent.giftQr, [got.giftQr]);
    if (typeof sent.logo === 'string' && sent.logo.startsWith('data:') && got.logo) map.set(sent.logo, [got.logo]);
    const cur = latest.current;
    const patch: Changes = {};
    const nextPhotos = mapList(cur.photos as string[]);
    if (nextPhotos.some((p, i) => p !== (cur.photos as string[])[i])) { patch.photos = nextPhotos; setPhotos(nextPhotos); }
    if (one(cur.giftQr) !== cur.giftQr) { patch.giftQr = one(cur.giftQr); setGiftQr(patch.giftQr as string); }
    if (one(cur.logo) !== cur.logo) { patch.logo = one(cur.logo); setLogo(patch.logo as string); }
    autosave.settle(patch);
  }
  const known = (body: Changes) => ({
    ...body, ...(Array.isArray(body.photos) ? { photos: mapList(body.photos as string[]) } : {}),
    ...('giftQr' in body ? { giftQr: one(body.giftQr) } : {}), ...('logo' in body ? { logo: one(body.logo) } : {}),
  });

  function startDraft(token: string) {
    authRef.current = { 'X-Manage-Token': token };
    setDraftToken(token);
    if (slug) remember(slug, token);
    window.history.replaceState(window.history.state, '', `/edit#${encodeURIComponent(token)}`);
  }

  // The old customiser's work becomes a new draft. A refused seed is sent again without the refused part,
  // once the anti-spam widget has a fresh token; the browser copy goes only once all of it is on the server.
  React.useEffect(() => {
    if (carry === null || carrying.current || !turnstile.token || !legacy || !form || !pkg) return;
    carrying.current = true;
    const fail = (msg: string) => { setCarry(null); setNotice(msg); };
    (async () => {
      const { seed, dropped } = legacySeed(legacy, form, tier, carry);
      const res = await fetch('/api/invitations/draft', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnstileToken: turnstile.token, designSlug, packageKey: pkg.key, seed }),
      });
      turnstile.reset(); // single use
      const body = await res.json().catch(() => ({}));
      if (res.status === 400 && carry < 4 && !/anti-spam/i.test(body.error)) return setCarry(carry + 1);
      if (!res.ok) return fail(body.error || 'Something went wrong. Please try again.');
      startDraft(body.token);
      if (!dropped.length) await clearLegacy(slug!);
      const got = await fetch('/api/invitations/manage', { headers: authRef.current! }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!got) return window.location.reload(); // the address is the new draft's now
      adoptLoaded(got);
      setLegacy(null);
      setCarry(null);
      if (dropped.length) setNotice(`We could not bring over ${dropped.join(' and ')}. Please add them again.`);
    })().catch(() => fail('We could not reach the server. Please check your connection and try again.'))
      .finally(() => { carrying.current = false; });
  }, [carry, turnstile.token]);

  async function createDraft(changes: Changes): Promise<Response> {
    const token = turnstileRef.current.token;
    if (!token) return json(503, { error: 'Waiting for the anti-spam check…' });
    const cur = latest.current;
    const { designSlug: ds, packageKey: pk, ...seed }: Changes = { ...changes, ...('photos' in changes ? { style: cur.style } : {}) };
    const res = await fetch('/api/invitations/draft', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnstileToken: token, designSlug: ds ?? cur.designSlug, packageKey: pk ?? cur.packageKey, seed }),
    });
    turnstileRef.current.reset(); // single use
    if (!res.ok) return res;
    startDraft((await res.clone().json()).token);
    // The stored photo keys, so later saves keep them instead of uploading again
    const got = await fetch('/api/invitations/manage', { headers: authRef.current }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (got) { adopt(seed, got); setData((d) => (typeof d === 'object' && d ? { ...d, slug: got.slug } : d)); }
    return res;
  }

  async function save(changes: Changes): Promise<Response> {
    if (!authRef.current) return createDraft(changes);
    const cur = latest.current;
    let body: Changes;
    if (stage === 'live') {
      // A live save carries the whole invitation (a missing photo list would remove the photos)
      if (liveProblem.current) return json(400, { error: liveProblem.current });
      body = { details: cur.details, photos: cur.photos, giftQr: cur.giftQr, style: cur.style, colorScheme: cur.colorScheme, ...(isPromo ? { logo: cur.logo } : {}) };
    } else body = { ...changes, ...('photos' in changes ? { style: cur.style } : {}) }; // the cover index follows the photos
    const sent = known(body);
    const res = await fetch('/api/invitations/manage', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authRef.current }, body: JSON.stringify(sent) });
    if (res.ok) {
      const got = await res.clone().json().catch(() => ({}));
      adopt(body, 'photos' in sent ? got : { giftQr: got.giftQr, logo: got.logo });
    } else if (res.status === 404) return json(404, { error: goneError(stage) });
    return res;
  }

  const autosave = useAutosave(save, payload, { delayMs: 800, enabled: editable });

  // Feature panels with edits not stored yet (a draft saves them on leaving their step; afterwards their Save buttons do)
  const [dirty, setDirty] = React.useState<Partial<Record<TabId, boolean>>>({});
  const dirtyFor = (t: TabId) => (d: boolean) => setDirty((x) => (!!x[t] === d ? x : { ...x, [t]: d }));
  const unsaved = Object.values(dirty).some(Boolean) || autosave.state !== 'saved';
  React.useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
  // A draft whose stored package was removed shows the default one; it is in the autosave baseline, so send it here
  React.useEffect(() => {
    const key = stage === 'draft' && authRef.current ? repairedPackageKey(loaded?.packageKey, pkg) : null;
    if (key) autosave.change({ packageKey: key });
  }, [loaded]);
  // The site's own links (navbar, footer, "My invitations") ask too; on leaving, the last typing is saved if it can be
  const unsavedRef = React.useRef(unsaved);
  unsavedRef.current = unsaved;
  React.useEffect(() => {
    setLeaveGuard(() => !unsavedRef.current || window.confirm('Some changes are not saved yet. Leave anyway?'));
    return () => { setLeaveGuard(null); void autosave.flush(); };
  }, []);

  // Feature tabs call the API themselves. Their changes need a draft, so a write starts one; reads before then find nothing.
  const call = React.useCallback(async (prefix: string, path: string, init?: RequestInit) => {
    if (!authRef.current) {
      if (!init?.method || init.method === 'GET') return path === '/items' ? json(200, { items: [] }) : json(404, { error: 'Not found.' }); // no products yet
      autosave.change({});
      if (!await autosave.flush() || !authRef.current) return json(503, { error: 'Please wait a moment while we save your draft, then try again.' });
    }
    const res = await fetch(`${prefix}${path}`, { ...init, headers: { ...init?.headers, ...authRef.current } });
    return res.status === 404 && stageRef.current === 'pending' ? json(404, { error: LIVE_MSG }) : res;
  }, []);
  const api = React.useCallback((path: string, init?: RequestInit) => call('/api/invitations/manage', path, init), [call]);
  const promoApi = React.useCallback((path: string, init?: RequestInit) => call('/api/promo/manage', path, init), [call]);

  if (data === null) return <p className="py-24 text-center text-sm text-slate-500">Loading your invitation…</p>;
  if (data === 'offline') return <p className="py-24 px-4 text-center text-sm text-slate-600">We could not load your invitation. Please check your connection and reload.</p>;
  if (data === 'live') return <Message text={LIVE_MSG} href={orderRef ? `/order/${encodeURIComponent(orderRef)}` : '/manage'} link="Go to your order" />;
  if (data === 'missing') {
    return orderRef
      ? <Message text="Open the editor from the Edit your invitation button on your order page, using the link in your order email." href={`/order/${encodeURIComponent(orderRef)}`} link="Go to your order" />
      : <Message text={slug ? "That design isn't available." : "This link doesn't work. If you've ordered, open your invitation from the link in your email. Unordered drafts are deleted after 14 days without changes."} href="/designs" link="See all designs" />;
  }
  if (!form || !draft || !chosen || !check) return <p className="py-24 px-4 text-center text-sm text-slate-600">This invitation type can't be edited online yet. Please contact us.</p>;
  if (stage === 'draft' && (!design || !pkg)) return <Message text="This design can't be ordered online right now." href="/designs" link="See all designs" />;

  const d = data as Manage;
  const layoutKey = stage === 'draft' ? design!.layoutKey : d.design.layoutKey;
  const limit = photoLimit(tier);
  const out = forTier(style, tier);
  const tabs = editorTabs({ productType: d.productType, tier, stage: d.stage, lock: d.lock });
  const lockNames = d.lock !== 'none';
  const daysLeft = d.purchased ? Math.max(0, PROMO_LIMITS.endDays[tier] - Math.floor((Date.now() - Date.parse(d.purchased)) / 86_400_000)) : PROMO_LIMITS.endDays[tier];
  const fallback = form.toDraft(stage === 'draft' ? design!.sampleDetails : d.details);
  const previewDetails = isPromo ? { ...form.preview(draft, fallback), logo: logo ? photoSrc(logo) : undefined, ended: false, bestDeal: bestDeal(sampleItemsFor(layoutKey)) } : form.preview(draft, fallback);
  const events = { ...viewEvents({ extras, guestPhotos: d.guestPhotos }), attirePhotos: attirePhotos.map((p) => ({ url: photoSrc(p.key), caption: p.caption })), giftItems: giftItems.map((g) => ({ ...g, reserved: g.reservedAt != null })) };
  const sc = effectiveScheme(chosen, style);
  const card = occasionOf(d.productType)?.card(previewDetails ?? {});
  const boothOpts = { primary: sc.primary, accent: sc.accent, background: sc.background, text: sc.text, headline: card?.headline ?? '', kicker: card?.kicker ?? '', date: card?.dateLine ?? '' };
  const premiumPkg = design?.packages.find((p) => tierOf(p) === 'premium' && p.kind === pkg?.kind) ?? design?.packages.find((p) => tierOf(p) === 'premium');

  const draftStage = stage === 'draft';
  const steps = editorSteps({ productType: d.productType, tier, stage: d.stage, sellsPremium: draftStage && !!premiumPkg });
  const idx = Math.min(at, steps.length - 1);
  const cur = steps[idx];
  const extrasStep = steps.find((s) => s.id === 'extras')!;
  const labelOf = (t: TabId) => tabs.find((x) => x.id === t)?.label ?? t;
  // Unfinished extras: a half-typed entry only its own button saves, or a save that failed on leaving the step
  const notSaved = Object.fromEntries(extrasStep.tabs.filter((t) => dirty[t] && (!registry.get(t)?.dirty || failed.includes(labelOf(t))))
    .map((t) => [t, notSavedHint(t, !failed.includes(labelOf(t)))])) as Partial<Record<TabId, string>>;
  const nothingAdded = !isPromo && !Object.keys(extras).length && !giftItems.length && !attirePhotos.length && !customMusic && !draft.dressCode && !draft.giftsNote && !giftQr && !extrasStep.tabs.some((t) => dirty[t]);
  const missingNow = askMissing ? stepOneMissing(d.productType, draft, draftStage && pkg?.kind === 'custom', notes) : [];

  const show = (i: number, msg = '') => {
    setAt(i); setReached((r) => Math.max(r, i)); setNotice(msg); setAskMissing(false); setGuest(false);
    window.scrollTo({ top: 0 });
    setTimeout(() => document.getElementById(STEP_HEADING)?.focus(), 0);
  };
  const open = (t: TabId, msg = '') => {
    const i = steps.findIndex((s) => s.tabs.includes(t));
    show(i < 0 ? 0 : i, msg);
    setTimeout(() => { const card = document.getElementById(`ed-card-${t}`); if (card instanceof HTMLDetailsElement) card.open = true; }, 0);
  };
  // Leaving a step saves first: the details, and in a draft every extra on the step with edits (after ordering, extras keep
  // their Save buttons). It never stays put: a failed panel shows its own error, and Review lists it.
  // A slow save is given up on after SAVE_WAIT: the late panel keeps its own error and Review lists it as not saved.
  const leave = async (then: () => void | Promise<void>) => {
    if (leaving.current) return; // a fast double tap starts one leave, before busy re-renders
    leaving.current = true;
    setBusy(true);
    try {
      await withTimeout(autosave.flush(), SAVE_WAIT, false);
      if (draftStage) {
        const late = cur.tabs.flatMap((t) => (registry.get(t)?.dirty ? [{ label: registry.get(t)!.label, error: '' }] : []));
        const f = await withTimeout(saveDirty(registry, cur.tabs), SAVE_WAIT, late);
        if (cur.id === 'extras') setFailed(f.map((x) => x.label));
      }
      await then();
    } finally {
      leaving.current = false;
      setBusy(false);
    }
  };
  const openGuest = () => {
    guestOpener.current = document.activeElement as HTMLElement | null;
    void leave(() => setGuest(true));
  };
  const closeGuest = () => {
    setGuest(false);
    const el = guestOpener.current;
    setTimeout(() => (el?.isConnected && el !== document.body ? el : document.getElementById(STEP_HEADING))?.focus(), 0);
  };
  const goTo = (i: number) => {
    if (draftStage && cur.id === 'details' && i > idx && stepOneMissing(d.productType, draft, pkg?.kind === 'custom', notes).length) return setAskMissing(true);
    void leave(() => show(i));
  };
  // A Standard draft keeps no Premium extras. If removing them fails, the customer is told and checkout tries again.
  const dropPremiumExtras = async (): Promise<boolean> => {
    const clean = standardExtras(extrasRef.current);
    if (!clean) return true;
    const r = await postJson(api, '/extras', { extras: clean }).catch(() => null);
    const saved = r?.ok ? await r.json().then((b) => b.extras).catch(() => null) : null;
    if (saved) { onExtras(saved); return true; }
    setNotice(EXTRAS_FAILED);
    return false;
  };
  const switchPackage = (key: string) => {
    const next = design!.packages.find((p) => p.key === key);
    if (tier === 'premium' && tierOf(next) !== 'premium') {
      setStyle((s) => forTier(s, 'standard'));
      void dropPremiumExtras();
    }
    if (tier !== 'premium' && tierOf(next) === 'premium' && design!.defaultMusic) setStyle((s) => (s.music === undefined ? { ...s, music: design!.defaultMusic! } : s));
    setPackageKey(key);
  };
  const switchDesign = (to: Design) => {
    const next = switchTo(to, { packageKey: pkg!.key, scheme: chosen.name ?? '', style });
    // Music still on the old design's default follows the new design's default
    if (tier === 'premium' && style.music !== undefined && style.music === design?.defaultMusic) setStyle(({ music: _m, ...s }) => (to.defaultMusic ? { ...s, music: to.defaultMusic } : s));
    setDesignSlug(to.slug);
    setPackageKey(next.packageKey);
    setScheme(next.scheme);
  };
  // What must be right before the order can be placed; the server checks again and names the tab if not
  const checkoutProblem = (): [TabId, string] | null =>
    check.ok === false ? ['details', `Please fix this first: ${check.error}.`]
      : pkg?.kind === 'custom' && !notes.trim() ? ['details', 'Please add notes for the designer.']
        : photos.length > limit ? ['photos', `Standard takes up to ${limit} photos: remove ${photos.length - limit} to continue.`] : null;
  // Review → Checkout. Checkout reads the saved draft, so it waits for the draft (and the Premium extras' removal) to be saved.
  const toCheckout = () => leave(async () => {
    const p = checkoutProblem();
    if (p) return open(...p);
    if (!await withTimeout(autosave.flush(), SAVE_WAIT, false) || !authRef.current) return setNotice(`We could not save your draft yet: ${autosave.message || 'please try again'}.`);
    if (tier !== 'premium' && !await dropPremiumExtras()) return;
    show(steps.length - 1);
  });

  const details: DetailsFields = {
    dressCode: draft.dressCode ?? '', giftsNote: draft.giftsNote ?? '', giftQr,
    set: (p) => setDraft((x: any) => ({ ...x, ...p })), setGiftQr,
    save: async () => (await autosave.flush() ? { kind: 'success', text: 'Saved.' } : { kind: 'error', text: autosave.message || 'Not saved yet. Please try again.' }),
  };
  const saveLine = autosave.state === 'saving' ? 'Saving…'
    : autosave.state === 'error' ? `Not saved — ${autosave.message}`
      : !authRef.current ? 'Your work is saved as you go.' : stage === 'live' ? 'Saved. Your guests see changes right away.' : 'Saved';
  // Every panel gets the registry; only a draft drops their Save buttons (auto), since only a draft saves them on leaving
  const feature = { api, extras, getExtras: () => extrasRef.current, onExtras, registry, auto: draftStage };
  const body = (t: TabId): React.ReactNode => {
    switch (t) {
      case 'details': return <>
        <form.Form draft={draft} onChange={setDraft} lockNames={lockNames} {...(isPromo ? { logo, onLogo: setLogo, qr: giftQr, onQr: setGiftQr, maxDays: draftStage ? PROMO_LIMITS.endDays[tier] : daysLeft } : {})} />
        {pkg?.kind === 'custom' && draftStage && (
          <div className="space-y-1 border-t border-slate-200 pt-6">
            <label htmlFor="designer-notes" className="block text-sm font-extrabold text-slate-900 font-display">Notes for the designer *</label>
            <textarea id="designer-notes" rows={5} maxLength={1500} required aria-describedby="designer-notes-hint" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
            <p id="designer-notes-hint" className="flex justify-between gap-3 text-[13px] text-slate-600"><span>Tell us your ideas: colours, style, wording, anything we should know.</span><span>{notes.length}/1500</span></p>
          </div>
        )}
        {draftStage && <EmailLink api={api} initial={d.draftEmail ?? ''} />}
      </>;
      case 'design': return <DesignTab designs={draftStage ? designs!.filter((x) => x.productType === d.productType) : undefined} slug={designSlug} packageKey={pkg?.key} onSwitch={draftStage ? switchDesign : undefined}
        schemes={schemes} scheme={chosen.name ?? ''} onScheme={setScheme} style={style} onStyle={setStyle} active={cur.id === 'look'} tier={isPromo ? undefined : tier} tracks={tracks} occasion={d.productType.split('_')[0]}
        customMusic={customMusic && { title: customMusic.title, url: photoSrc(customMusic.key) }}
        opening={<PreviewOpening enabled={isPromo || tier === 'premium'} promo={isPromo} productType={d.productType} layoutKey={layoutKey as LayoutKey} scheme={sc} style={out} photos={photos.map(photoSrc)} details={previewDetails} />} />;
      case 'photos': return <PhotosTab limit={limit} photos={photos} onPhotos={setPhotos} style={style} onStyle={setStyle} primary={sc.primary} />;
      case 'products': return <ProductsTab api={promoApi} tier={tier} onDirty={dirtyFor('products')} registry={registry} auto={draftStage} />;
      case 'attire': return <AttireTab {...feature} photos={attirePhotos} onPhotos={setAttirePhotos} details={details} onDirty={dirtyFor('attire')} />;
      case 'gifts': return <GiftsTab {...feature} items={giftItems} onItems={setGiftItems} details={details} onDirty={dirtyFor('gifts')} />;
      case 'events': return <ScheduleTab {...feature} onDirty={dirtyFor('events')} />;
      case 'gallery': return <GalleryTab {...feature} onDirty={dirtyFor('gallery')} />;
      case 'music': return <OwnMusic api={api} current={customMusic} onDirty={dirtyFor('music')} registry={registry} auto={draftStage}
        onChange={(m) => { setCustomMusic(m); if (!m) setStyle((st) => { const { music, ...rest } = st; return music === 'custom' ? rest : st; }); }} />;
      case 'guest-photos': return <GuestPhotosTab api={api} extras={extras} getExtras={feature.getExtras} onExtras={onExtras} />;
      case 'booth': return <BoothTab {...feature} opts={boothOpts} onDirty={dirtyFor('booth')} />;
      case 'checkin': return <CheckinTab api={api} extras={extras} getExtras={feature.getExtras} onExtras={onExtras} active={cur.id === 'extras'} />;
    }
  };
  const invitation = (rsvp: boolean) => (
    <InvitationView layoutKey={layoutKey} scheme={chosen} details={previewDetails} photos={photos.map(photoSrc)} style={out} giftQr={giftQr ? photoSrc(giftQr) : undefined}
      events={{ ...events, ...(rsvp && tier === 'premium' && extras.guestPhotos?.enabled ? { guestShare: <p className="text-center text-sm">Guests share their photos here once your invitation is live.</p> } : {}) }}
      rsvpSlot={isPromo ? <Shop slug="preview" items={sampleItemsFor(layoutKey)} details={form.preview(draft, fallback)} orderingOpen hasPromoCode={false} preview view={SHOP_VIEW[layoutKey]} /> : rsvp ? <DisabledRsvp /> : undefined} />
  );
  const nav = cur.id === 'review' ? { nextLabel: 'Checkout', onNext: toCheckout }
    : cur.id === 'extras' && !draftStage ? { nextLabel: 'Preview as a guest', onNext: openGuest }
      : { nextLabel: cur.id === 'extras' && nothingAdded ? 'Skip' : 'Next', onNext: () => goTo(idx + 1) };
  const wide = cur.id === 'review'; // the guest preview is inline, full width

  return (
    <div className={`bg-slate-50 select-text ${cur.id === 'checkout' ? '' : 'pb-28 lg:pb-0'}`}>
      <div className={`max-w-7xl mx-auto ${wide ? 'lg:max-w-3xl' : 'lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-8'} lg:px-8 lg:py-8`}>
        <div className="min-w-0 bg-white lg:rounded-3xl lg:border lg:border-slate-200 p-5 sm:p-8 space-y-6">
          {stage !== 'live' && (
            <div className="space-y-3">
              {draftStage && design && cur.id !== 'checkout' && (
                <Link href={`/designs/${encodeURIComponent(design.slug)}`} className="inline-flex min-h-11 items-center text-sm font-bold text-slate-600 hover:text-slate-900"><ArrowLeft className="h-3.5 w-3.5 mr-1" /> Back to design</Link>
              )}
              <h1 className="text-2xl font-extrabold text-slate-900 font-display">{draftStage ? design!.name : d.title || d.design.name}</h1>
              {stage === 'pending' && (
                <Alert kind="info">Your order is placed. You can keep editing while we check your payment; the names, design and package are now fixed. <Link href={orderRef ? `/order/${encodeURIComponent(orderRef)}` : '/track'} className="font-semibold underline">See your order</Link></Alert>
              )}
            </div>
          )}
          {d.lock === 'all' && <Alert kind="info">Your designer is working on this invitation. Request changes from your order page.</Alert>}
          {editable && (
            <div className="flex flex-wrap items-center gap-3 text-xs" role="status">
              <span className={autosave.state === 'error' ? 'font-semibold text-red-700' : 'text-slate-600'}>{saveLine}</span>
              {autosave.state === 'error' && <button type="button" onClick={autosave.retry} className="font-bold text-slate-900 underline cursor-pointer">Retry</button>}
            </div>
          )}
          {legacy && (
            <Alert kind="info">
              <p>We found your earlier work. Continue with it?</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={carry !== null || !turnstile.token} onClick={() => { setNotice(''); setCarry(0); }} className="min-h-11 rounded-full bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-60 cursor-pointer">{carry !== null ? 'Bringing it over…' : 'Yes, continue'}</button>
                <button type="button" disabled={carry !== null} onClick={() => { void clearLegacy(slug!); setLegacy(null); setNotice(''); }} className="min-h-11 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 disabled:opacity-60 cursor-pointer">No, start fresh</button>
              </div>
            </Alert>
          )}
          {!authRef.current && <div>
            {turnstile.asking && <p className="mb-2 text-[13px] text-slate-700">Quick security check: tick the box so we can save your work.</p>}
            <div ref={turnstile.ref} />
          </div>}
          {turnstile.error && !authRef.current && <p role="alert" className="text-[13px] text-red-600">{turnstile.error}</p>}

          <StepBar steps={steps} current={idx} done={draftStage ? Math.min(reached, steps.length - 2) : steps.length - 1} onJump={goTo} />
          {missingNow.length > 0 && (
            <Alert>
              <p className="font-semibold">Please fill in:</p>
              <ul className="mt-1 space-y-1">
                {missingNow.map((m) => <li key={m.fieldId}><button type="button" onClick={() => document.getElementById(m.fieldId)?.focus()} className="min-h-11 text-left font-semibold underline cursor-pointer">{m.label}</button></li>)}
              </ul>
            </Alert>
          )}
          {notice && <Alert>{notice}</Alert>}

          {cur.id === 'checkout' && authRef.current && (
            <CheckoutStep draftToken={draftToken} designSlug={design!.slug} designName={design!.name} pkg={pkg!} isPromo={isPromo} email={d.draftEmail ?? ''} btn={btn} flush={() => withTimeout(autosave.flush(), SAVE_WAIT, false)}
              onBack={() => show(idx - 1)} onRefused={open}
              onOrdered={() => { if (slug) remember(slug, null); remember(design!.slug, null); track('begin_checkout', design!, pkg!.priceCentavos); }} />
          )}
          {cur.id === 'review' && (
            <ReviewStep preview={invitation(true)} packages={design!.packages} pkg={pkg!} onPackage={switchPackage} promo={isPromo}
              steps={steps.slice(0, 3)} onStep={goTo} notSaved={Object.entries(notSaved).map(([t, hint]) => [labelOf(t as TabId), hint!])} onExtras={() => goTo(steps.indexOf(extrasStep))} />
          )}
          {/* Every step's panels stay mounted, so nothing typed is lost between steps */}
          <fieldset disabled={!editable} className="min-w-0">
            <div hidden={cur.id !== 'details'} className="space-y-6">{body('details')}</div>
            <div hidden={cur.id !== 'look'} className="space-y-6">
              {draftStage && <PackageSwitch packages={design!.packages} value={pkg!.key} onChange={switchPackage} promo={isPromo} />}
              {body('design')}
              {body('photos')}
            </div>
            <div hidden={cur.id !== 'extras'}>
              <ExtrasStep tabs={extrasStep.tabs.map((t) => tabs.find((x) => x.id === t)!)} tier={tier} panel={body} notSaved={notSaved}
                upgrade={draftStage && premiumPkg && pkg ? { more: premiumPkg.priceCentavos - pkg.priceCentavos, onUpgrade: () => switchPackage(premiumPkg.key) } : undefined} />
            </div>
          </fieldset>
          {cur.id !== 'checkout' && (
            <StepNav btn={btn} busy={busy} onBack={idx > 0 ? () => goTo(idx - 1) : undefined} onPreview={wide || nav.onNext === openGuest ? undefined : openGuest} {...nav} />
          )}
        </div>

        {!wide && (
          <section aria-label="Live preview" className={`${cur.id === 'look' ? 'block' : 'hidden'} lg:block min-w-0`}>
            <div className="lg:sticky lg:top-28 lg:h-[calc(100vh-8rem)] lg:overflow-y-auto lg:rounded-3xl lg:border lg:border-slate-200 bg-white">
              {style.cover && editable && (
                <div className="flex justify-center pt-3">
                  <button type="button" aria-pressed={positioning} onClick={() => setPositioning((p) => !p)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${positioning ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                    {positioning ? 'Done positioning' : 'Position cover'}
                  </button>
                </div>
              )}
              {/* The drag handle blocks scrolling, so it is only there while positioning. */}
              <PreviewFrame cover={style.cover} onFocus={positioning ? (f) => style.cover && setStyle({ ...style, cover: { ...style.cover, ...f } }) : undefined}>
                {invitation(false)}
              </PreviewFrame>
            </div>
          </section>
        )}
      </div>
      {guest && (
        <GuestPreview onClose={closeGuest}>
          {invitation(true)}
        </GuestPreview>
      )}
    </div>
  );
}

function Message({ text, href, link }: { text: string; href: string; link: string }) {
  return (
    <div className="max-w-md mx-auto py-24 px-4 text-center space-y-4">
      <p className="text-slate-700">{text}</p>
      <Link href={href} className="text-sm font-bold text-slate-900 underline">{link}</Link>
    </div>
  );
}

// "Email me a link to continue": the draft's link, for another device. The address pre-fills checkout.
function EmailLink({ api, initial }: { api: (path: string, init?: RequestInit) => Promise<Response>; initial: string }) {
  const [email, setEmail] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const res = await postJson(api, '/draft-email', { email });
      const b = await res.json().catch(() => ({}));
      setMsg(res.ok ? { kind: 'success', text: 'Sent. Open the link in that email to continue on any device.' }
        : { kind: 'error', text: res.status === 429 ? 'We sent you a link a few minutes ago. Please check your inbox, or try again in 10 minutes.' : b.error || 'Something went wrong. Please try again.' });
    } catch { setMsg({ kind: 'error', text: 'We could not reach the server. Please check your connection and try again.' }); }
    setBusy(false);
  }
  return (
    <form onSubmit={send} className="space-y-3 border-t border-slate-200 pt-6">
      <Field label="Email me a link to continue (optional)" hint="Finish on another device. We may send one reminder a day later. Unordered drafts are deleted after 14 days without changes.">
        <div className="flex gap-2">
          <input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={busy} className="shrink-0 px-5 rounded-full border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer">{busy ? 'Sending…' : 'Send'}</button>
        </div>
      </Field>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </form>
  );
}
