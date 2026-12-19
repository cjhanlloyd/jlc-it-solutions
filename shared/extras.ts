// Per-invitation event features (attire, gallery layout, guest photos, cash gifts, photo booth, check-in).
// Dependency-free: used by the Cloudflare server and the React client.
import type { Tier } from './tiers.ts';
import { isSafeLink } from './links.ts';
import { LIMITS } from './invitation-fields.ts';

export const GALLERY_LAYOUTS = ['grid', 'masonry', 'carousel', 'polaroid'] as const;
export const BOOTH_FRAMES = ['classic', 'polaroid', 'film', 'floral'] as const;
export type GalleryLayout = typeof GALLERY_LAYOUTS[number];
export type BoothFrame = typeof BOOTH_FRAMES[number];
export type GiftMethod = { label: string; accountName?: string; accountNumber: string };
export type Extras = {
  attire?: { motif?: string; palette?: string[]; notes?: string };
  gallery?: { layout?: GalleryLayout };
  guestPhotos?: { enabled?: boolean };
  gifts?: { methods?: GiftMethod[] };
  booth?: { enabled?: boolean; frame?: BoothFrame };
  checkin?: { enabled?: boolean };
  events?: ExtraEvent[];
  livestream?: { url: string; note?: string };
};
export type ExtraEvent = { id: string; label: string; date: string; time?: string; venue: string; address?: string; mapUrl?: string };

export const EVENTS_MAX = 4;
export const LIVESTREAM_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch', 'zoom.us'];
// null when the link is an https URL on YouTube, Facebook or Zoom
export function livestreamUrlError(url: unknown): string | null {
  const bad = 'The livestream link must be an https link from YouTube, Facebook or Zoom.';
  if (typeof url !== 'string' || !isSafeLink(url) || !url.startsWith('https:')) return bad;
  let host: string;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return bad; }
  return LIVESTREAM_HOSTS.includes(host) || host.endsWith('.zoom.us') || host.endsWith('.facebook.com') ? null : bad;
}

export const ATTIRE_PHOTOS_MAX = 6;
export const GUEST_UPLOAD_PER_BATCH = 5;
export const GUEST_PHOTOS_MAX = 500;
export const GIFT_ITEMS_MAX = 50;
export const EXTRAS_LIMITS = { motif: 120, palette: 6, notes: 600, methods: 4, label: 30, accountName: 60, accountNumber: 40 };

const HEX_RE = /^#[0-9a-f]{6}$/i;
type R<T> = { v: T } | { error: string };
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

// Returns the object's fields after rejecting any key outside `allowed`
function group(x: unknown, name: string, allowed: string[]): R<Record<string, unknown>> {
  if (!isObj(x)) return { error: `${name} must be an object.` };
  const bad = Object.keys(x).find((k) => !allowed.includes(k));
  return bad ? { error: `Unknown setting: ${name}.${bad}.` } : { v: x };
}
function text(x: unknown, name: string, max: number, required = false): R<string> {
  if (typeof x !== 'string') return { error: `${name} must be text.` };
  const t = x.trim();
  if (required && !t) return { error: `${name} is required.` };
  return t.length > max ? { error: `${name} must be ${max} characters or fewer.` } : { v: t };
}
const flag = (x: unknown, name: string): R<boolean> => typeof x === 'boolean' ? { v: x } : { error: `${name} must be true or false.` };
const pick = <T extends string>(x: unknown, name: string, options: readonly T[]): R<T> =>
  options.includes(x as T) ? { v: x as T } : { error: `${name} must be one of: ${options.join(', ')}.` };

// Payment methods (label + account), shared by gift cash methods and promo pages.
export function validatePaymentMethods(m: unknown): R<GiftMethod[]> {
  const L = EXTRAS_LIMITS;
  if (!Array.isArray(m) || m.length > L.methods) return { error: `You can add up to ${L.methods} payment methods.` };
  const methods: GiftMethod[] = [];
  for (const x of m) {
    const mg = group(x, 'method', ['label', 'accountName', 'accountNumber']);
    if ('error' in mg) return mg;
    const label = text(mg.v.label, 'Method name', L.label, true); if ('error' in label) return label;
    const number = text(mg.v.accountNumber, 'Account number', L.accountNumber, true); if ('error' in number) return number;
    const method: GiftMethod = { label: label.v, accountNumber: number.v };
    if (mg.v.accountName !== undefined) { const n = text(mg.v.accountName, 'Account name', L.accountName); if ('error' in n) return n; method.accountName = n.v; }
    methods.push(method);
  }
  return { v: methods };
}

export function validateExtras(input: unknown, tier: Tier): { extras: Extras } | { error: string } {
  const top = group(input, 'Settings', ['attire', 'gallery', 'guestPhotos', 'gifts', 'booth', 'checkin', 'events', 'livestream']);
  if ('error' in top) return top;
  const L = EXTRAS_LIMITS;
  const out: Record<string, any> = {};
  for (const [key, label] of [['guestPhotos', 'Guest photos'], ['booth', 'Photo booth'], ['checkin', 'Check-in']] as const) {
    if (top.v[key] !== undefined && tier !== 'premium') return { error: `${label} is a Premium feature.` };
  }

  if (top.v.attire !== undefined) {
    const g = group(top.v.attire, 'attire', ['motif', 'palette', 'notes']);
    if ('error' in g) return g;
    const a: Record<string, unknown> = {};
    if (g.v.motif !== undefined) { const r = text(g.v.motif, 'Motif', L.motif); if ('error' in r) return r; a.motif = r.v; }
    if (g.v.notes !== undefined) { const r = text(g.v.notes, 'Attire notes', L.notes); if ('error' in r) return r; a.notes = r.v; }
    if (g.v.palette !== undefined) {
      const p = g.v.palette;
      if (!Array.isArray(p) || p.length > L.palette) return { error: `Palette can have up to ${L.palette} colours.` };
      if (!p.every((c) => typeof c === 'string' && HEX_RE.test(c))) return { error: 'Palette colours must look like #d8a7b1.' };
      a.palette = p.map((c) => c.toLowerCase());
    }
    out.attire = a;
  }
  if (top.v.gallery !== undefined) {
    const g = group(top.v.gallery, 'gallery', ['layout']);
    if ('error' in g) return g;
    out.gallery = {};
    if (g.v.layout !== undefined) { const r = pick(g.v.layout, 'Gallery layout', GALLERY_LAYOUTS); if ('error' in r) return r; out.gallery.layout = r.v; }
  }
  for (const [key, label] of [['guestPhotos', 'Guest photos'], ['checkin', 'Check-in'], ['booth', 'Photo booth']] as const) {
    if (top.v[key] === undefined) continue;
    const g = group(top.v[key], key, key === 'booth' ? ['enabled', 'frame'] : ['enabled']);
    if ('error' in g) return g;
    out[key] = {};
    if (g.v.enabled !== undefined) { const r = flag(g.v.enabled, `${label} enabled`); if ('error' in r) return r; out[key].enabled = r.v; }
    if (key === 'booth' && g.v.frame !== undefined) { const r = pick(g.v.frame, 'Booth frame', BOOTH_FRAMES); if ('error' in r) return r; out[key].frame = r.v; }
  }
  if (top.v.gifts !== undefined) {
    const g = group(top.v.gifts, 'gifts', ['methods']);
    if ('error' in g) return g;
    out.gifts = {};
    if (g.v.methods !== undefined) {
      const r = validatePaymentMethods(g.v.methods); if ('error' in r) return r;
      out.gifts.methods = r.v;
    }
  }
  if (top.v.events !== undefined) {
    const list = top.v.events;
    if (!Array.isArray(list) || list.length > EVENTS_MAX) return { error: `You can add up to ${EVENTS_MAX} other events.` };
    const events: ExtraEvent[] = [];
    for (const x of list) {
      const g = group(x, 'event', ['id', 'label', 'date', 'time', 'venue', 'address', 'mapUrl']);
      if ('error' in g) return g;
      if (typeof g.v.id !== 'string' || !/^[a-z0-9]{1,12}$/.test(g.v.id) || g.v.id === 'main' || events.some((e) => e.id === g.v.id)) return { error: 'Each event needs its own short id.' };
      const label = text(g.v.label, 'Event name', 40, true); if ('error' in label) return label;
      const venue = text(g.v.venue, 'Venue', LIMITS.venueName, true); if ('error' in venue) return venue;
      if (typeof g.v.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(g.v.date) || Number.isNaN(Date.parse(g.v.date))) return { error: 'Event date must look like 2027-02-14.' };
      const e: ExtraEvent = { id: g.v.id, label: label.v, date: g.v.date, venue: venue.v };
      if (g.v.time !== undefined && g.v.time !== '') {
        if (typeof g.v.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(g.v.time)) return { error: 'Event time must look like 15:30.' };
        e.time = g.v.time;
      }
      if (g.v.address !== undefined) { const a = text(g.v.address, 'Event address', 200); if ('error' in a) return a; if (a.v) e.address = a.v; }
      if (g.v.mapUrl !== undefined && g.v.mapUrl !== '') {
        if (typeof g.v.mapUrl !== 'string' || g.v.mapUrl.length > LIMITS.mapUrl || !isSafeLink(g.v.mapUrl)) return { error: 'The map link must start with https://.' };
        e.mapUrl = g.v.mapUrl;
      }
      events.push(e);
    }
    out.events = events;
  }
  if (top.v.livestream !== undefined) {
    const g = group(top.v.livestream, 'livestream', ['url', 'note']);
    if ('error' in g) return g;
    const err = livestreamUrlError(g.v.url); if (err) return { error: err };
    out.livestream = { url: g.v.url };
    if (g.v.note !== undefined) { const n = text(g.v.note, 'Livestream note', 120); if ('error' in n) return n; if (n.v) out.livestream.note = n.v; }
  }
  return { extras: out as Extras };
}

// Per-event RSVP. The choices are the main event plus the invitation's CURRENT extra events.
export type EventOption = { id: string; label: string };
export const eventOptions = (events: ExtraEvent[] | undefined, mainLabel: string): EventOption[] =>
  events?.length ? [{ id: 'main', label: mainLabel }, ...events.map((e) => ({ id: e.id, label: e.label }))] : [];

/** The ids to store for a reply: null when events do not apply, an error text when the choice is bad. */
export function checkRsvpEvents(input: unknown, attending: boolean, options: EventOption[]): { ids: string[] | null } | { error: string } {
  if (!options.length || !attending || input === undefined || input === null) return { ids: null };
  const ok = Array.isArray(input) && input.length > 0 && input.length <= options.length && input.every((id) => options.some((o) => o.id === id));
  return ok ? { ids: options.filter((o) => (input as string[]).includes(o.id)).map((o) => o.id) } : { error: 'Choose at least one of the events you will attend.' };
}

/** Stored JSON (or null = every event) narrowed to events that still exist; null when the reply covers all of them or none apply. */
export function currentRsvpEvents(stored: string | null | undefined, options: EventOption[]): string[] | null {
  if (!stored || !options.length) return null;
  try {
    const ids = JSON.parse(stored);
    return Array.isArray(ids) ? options.filter((o) => ids.includes(o.id)).map((o) => o.id) : null;
  } catch { return null; }
}

/** Text for the manage list, CSV and admin view. Old replies (null) read "All". */
export const rsvpEventsText = (ids: string[] | null, options: EventOption[]): string =>
  ids === null ? 'All' : options.filter((o) => ids.includes(o.id)).map((o) => o.label).join(', ');

/** People attending each event: party sizes (and kids) of Yes replies; a null reply counts for every event. */
export const eventHeadcounts = (rsvps: { attending: boolean; partySize: number; kidsCount: number; events?: string[] | null }[], options: EventOption[]) =>
  options.map((o) => {
    const mine = rsvps.filter((r) => r.attending && (!r.events || r.events.includes(o.id)));
    return { ...o, adults: mine.reduce((n, r) => n + r.partySize, 0), kids: mine.reduce((n, r) => n + r.kidsCount, 0) };
  });
