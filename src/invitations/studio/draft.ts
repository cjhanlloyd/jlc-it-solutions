// The studio draft kept in sessionStorage: details, style, chosen scheme, attire and contact info. Photos are too large to keep.
import { validateStyle, type InvitationStyle } from '../../../shared/invitation-style.ts';
import { savedFor } from '../forms/restore.ts';
import { validateExtras, type Extras, type GalleryLayout } from '../../../shared/extras.ts';
import { forTier, photoLimit, type Tier } from '../../../shared/tiers.ts';
import { clearSlug, loadMedia, withTimeout } from './media-store.ts';

export type Saved = { slug: string; draft: any; scheme: string; style: InvitationStyle; email: string; name?: string; phone?: string; hadPhotos: boolean; attire?: Extras['attire']; gallery?: GalleryLayout };

// hadPhotos stays set after a restore until photos are added again, so the re-add notice survives further refreshes.
export const serializeDraft = ({ photos, hadPhotos, ...rest }: Omit<Saved, 'hadPhotos'> & { photos: string[]; hadPhotos?: boolean }): string =>
  JSON.stringify({ ...rest, hadPhotos: photos.length > 0 || !!hadPhotos } satisfies Saved);

// Photos are never restored, so neither is the cover; a style that no longer validates restores as layout defaults, and invalid attire as none.
export function parseDraft(raw: string | null, slug: string): Saved | null {
  let saved: Saved | null;
  try { saved = savedFor(JSON.parse(raw || 'null'), slug); } catch { return null; }
  if (!saved) return null;
  const { cover: _c, ...style } = saved.style && typeof saved.style === 'object' ? saved.style : ({} as InvitationStyle);
  const v = validateStyle(style);
  const { attire, gallery, ...rest } = saved;
  const a = attire === undefined ? null : validateExtras({ attire }, 'standard');
  const g = gallery === undefined ? null : validateExtras({ gallery: { layout: gallery } }, 'standard');
  return { ...rest, style: 'error' in v ? {} : v.style, ...(a && 'extras' in a ? { attire: a.extras.attire } : {}), ...(g && 'extras' in g ? { gallery: g.extras.gallery?.layout } : {}) };
}

// One entry per design visited in this studio: the state is kept per occasion, so Back to an earlier design's URL
// restores the latest work rather than what was there before the switch.
export const draftEntries = (prefix: string, slugs: string[], state: Omit<Saved, 'slug' | 'hadPhotos'> & { photos: string[]; hadPhotos?: boolean }): [string, string][] =>
  slugs.map((slug) => [prefix + slug, serializeDraft({ ...state, slug })]);

// What the old customiser left in this browser, so the editor can offer to carry it over.
const KEY = 'jlc_inv_draft:'; // sessionStorage, + design slug
const session = (slug: string): string | null => { try { return sessionStorage.getItem(KEY + slug); } catch { return null; } };

export async function legacyDraft(slug: string) {
  // Some browsers never answer indexedDB.open; unread tells "no answer" apart from "nothing stored".
  const got = await withTimeout(loadMedia(slug).then((m) => ({ m })), 1500);
  const m = got?.m;
  const saved = parseDraft(session(slug), slug) ?? parseDraft(m?.draft ?? null, slug);
  if (!saved && !m) return null;
  return {
    draftForm: saved?.draft, scheme: saved?.scheme, style: saved?.style ?? {}, attire: saved?.attire, gallery: saved?.gallery,
    unread: !got, photos: m?.photos ?? [], giftQr: m?.giftQr ?? null, logo: m?.logo ?? null, cover: m?.cover,
  };
}
export type LegacyDraft = NonNullable<Awaited<ReturnType<typeof legacyDraft>>>;

// The old studio wrote the same work under every design visited; those copies go too.
export async function clearLegacy(slug: string): Promise<void> {
  try {
    const work = (raw: string | null) => { try { return JSON.stringify({ ...JSON.parse(raw!), slug: undefined }); } catch { return raw; } };
    const mine = work(session(slug));
    for (const k of Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i)!)) {
      if (k === KEY + slug || (k.startsWith(KEY) && work(sessionStorage.getItem(k)) === mine)) sessionStorage.removeItem(k);
    }
  } catch { /* private mode */ }
  await withTimeout(clearSlug(slug), 1500);
}

// The new draft's seed. level counts the server's refusals: 1 leaves out the design choices, 2 the images instead,
// 3 both, 4 everything, so the customer can always carry on. dropped names what stayed behind.
export function legacySeed(old: LegacyDraft, form: { toDraft(d?: any): any; check(d: any): { ok: boolean; details?: any } }, tier: Tier, level: number) {
  const dropped: string[] = [];
  const seed: Record<string, unknown> = {};
  if (old.draftForm) {
    if (level < 4) {
      seed.draftForm = form.toDraft(old.draftForm);
      const c = form.check(seed.draftForm);
      if (c.ok) seed.details = c.details;
    } else dropped.push('your details');
  }
  const photos = old.photos.slice(0, photoLimit(tier));
  const looks = level !== 1 && level < 3;
  const images = level < 2;
  if (looks) {
    const cover = images && old.cover && Number(old.cover.photo) < photos.length ? old.cover : undefined;
    // The old state holds no package, so Premium choices can meet a Standard draft.
    if (tier === 'standard' && (old.style.music !== undefined || old.style.intro !== undefined)) dropped.push('your music and opening animation (Premium only)');
    seed.style = forTier({ ...old.style, ...(cover ? { cover } : {}) }, tier);
    if (old.scheme && (old.scheme !== 'Custom' || old.style.colors)) seed.colorScheme = old.scheme;
    const attire = Object.fromEntries(Object.entries(old.attire ?? {}).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]).filter(([, v]) => v?.length));
    const extras: Extras = { ...(Object.keys(attire).length ? { attire } : {}), ...(old.gallery && old.gallery !== 'grid' ? { gallery: { layout: old.gallery } } : {}) };
    if (Object.keys(extras).length) seed.extras = extras;
  } else dropped.push('your design choices');
  if (images) {
    if (photos.length) seed.photos = photos;
    if (old.giftQr) seed.giftQr = old.giftQr;
    if (old.logo) seed.logo = old.logo;
    if (photos.length < old.photos.length) dropped.push('some photos');
  } else if (old.photos.length || old.giftQr || old.logo) dropped.push('your photos');
  if (old.unread) dropped.push('any photos this device did not give us in time'); // they stay in the browser
  return { seed, dropped };
}
