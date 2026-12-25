/// <reference types="@cloudflare/workers-types" />
import { randomToken, sha256 } from '../../../server/crypto';
import { sendDraftEmail } from '../../../server/draft-email';
import { findManagedInvitation, isLive, manageWrite } from '../../../server/customer-session';
import { EMAIL_RE } from '../../../server/email';
import { decodeSegment, findGuestInvitation, todayUtc } from '../../../server/guest-invitation';
import { emailAndRotateToken } from '../../../server/invitation-links';
import { notify } from '../../../server/order-emails';
import { newReference } from '../../../server/orders';
import { activeProvider, loadPaymentSettings } from '../../../server/payments';
import { guestFeatures, guestGift, manageFeature, manageFeatures, photoError, putPhoto, PHOTO_RE, PREMIUM_KEYS } from '../../../server/event-features';
import { guestPass, manageCheckin, newCheckinCode } from '../../../server/checkin';
import { guestPhotoUpload, listGuestPhotos, mediaPreview, moderateGuestPhotos } from '../../../server/guest-photos';
import { turnstileError } from '../../../server/turnstile';
import { validateExtras } from '../../../shared/extras';
import { LIMITS, makeSlug, validateRsvp } from '../../../shared/invitation-fields';
import { checkRsvpEvents, currentRsvpEvents, eventOptions, rsvpEventsText, type EventOption } from '../../../shared/extras';
import { coverIndexToKey, deriveScheme, remapCover, validateStyle, type InvitationStyle } from '../../../shared/invitation-style';
import { audioType, mediaUrl } from '../../../server/media';
import { r2Response } from '../../../server/r2-response';
import { SECURITY_HEADERS } from '../../../server/security-headers';
import { occasionOf } from '../../../shared/occasions';
import { applyPromo, MESSAGE as PROMO_MESSAGE, normalizeCode, promoLabel } from '../../../shared/promo';
import { fromPrice, pickPackage, validatePackages, type Package } from '../../../shared/packages';
import { ifTable, withPhotos } from '../../../server/item-photos';
import { endDateError, itemView, PROMO_LIMITS, promoOpen } from '../../../shared/promo-pages';
import { photoLimit, tierOf, type Tier } from '../../../shared/tiers';

interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  TURNSTILE_SECRET_KEY?: string;
  JWT_SECRET?: string;
  PAYMONGO_SECRET_KEY?: string; // only when payment_settings.provider is 'paymongo'
}

const json = (data: unknown, status = 200) => Response.json(data, { status });
const parse = (s: string, fallback: unknown) => { try { return JSON.parse(s); } catch { return fallback; } };
// The RSVP choices of an invitation's current saved events
const optionsOf = (inv: any, mainLabel = 'Event') => eventOptions(parse(inv.extras, {})?.events, mainLabel);
const NOT_FOUND = () => json({ error: 'Invitation not found.' }, 404);
const NOT_LIVE = () => json({ error: 'Available once your invitation is live.' }, 409);
const pastDate = (o: { dateNoun: string }) => `The ${o.dateNoun} date cannot be in the past.`;
// A bad stored row must never block or misprice checkout: fall back to one Standard package at price_centavos.
function packagesOf(d: { id: number; packages: string; price_centavos: number }): Package[] {
  const v = validatePackages(parse(d.packages, null));
  if (v.ok === false) {
    console.error(`Design ${d.id} has invalid packages (${v.error}); using Standard.`);
    return [{ key: 'standard', name: 'Standard', priceCentavos: d.price_centavos, inclusions: [], kind: 'template' }];
  }
  return v.packages;
}
// Ids the customer may pick as music (Premium only; validateStyle checks the tier).
async function activeTrackIds(db: D1Database): Promise<number[]> {
  const { results } = await db.prepare('SELECT id FROM music_tracks WHERE active = 1').all<any>();
  return (results || []).map((r) => r.id);
}
// 'Custom' is the customer's own colours (style.colors); any other name must be one of the design's schemes.
function schemeFor(designSchemes: string, name: unknown, style: InvitationStyle): { scheme: object } | { error: string } {
  if (name === 'Custom') return style.colors ? { scheme: { name: 'Custom', ...deriveScheme(style.colors.primary, style.colors.accent) } } : { error: 'Please choose your custom colours.' };
  if (style.colors) return { error: 'Custom colours need the Custom color scheme.' };
  const scheme = (parse(designSchemes, []) as any[]).find((s) => s && s.name === name);
  return scheme ? { scheme } : { error: 'Please choose one of the design\'s color schemes.' };
}

export const onRequest: PagesFunction<Env> = (context) => manageWrite(context.env.DB, context.request, () => dispatch(context));

async function dispatch(context: EventContext<Env, any, any>): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname.replace(/\/+$/, '')}`;
  try {
    if (route === 'GET /api/invitations/music') {
      const { results } = await env.DB.prepare('SELECT id, title, credit, category, r2_key FROM music_tracks WHERE active = 1 ORDER BY sort_order, id').all<any>();
      return json({ tracks: (results || []).map((t) => ({ id: t.id, title: t.title, credit: t.credit, category: t.category, url: mediaUrl(t.r2_key) })) });
    }
    if (route === 'GET /api/invitations/designs') {
      const { results } = await env.DB.prepare(
        // A default track is offered only while it is active, so a new draft never starts with a track the server would refuse
        'SELECT id, slug, name, product_type, layout_key, price_centavos, packages, color_schemes, preview_images, sample_photos, sample_details, description, featured, (SELECT m.id FROM music_tracks m WHERE m.id = products_designs.default_music AND m.active = 1) AS default_music FROM products_designs WHERE active = 1 ORDER BY sort_order, id',
      ).all<any>();
      return json({ designs: (results || []).filter((d) => occasionOf(d.product_type)).map((d) => {
        const packages = packagesOf(d);
        return {
          slug: d.slug, name: d.name, productType: d.product_type, layoutKey: d.layout_key,
          packages, fromPriceCentavos: fromPrice(packages), priceCentavos: fromPrice(packages), // priceCentavos: older clients
          colorSchemes: parse(d.color_schemes, []), previewImages: parse(d.preview_images, []), samplePhotos: parse(d.sample_photos, []), sampleDetails: parse(d.sample_details, {}),
          description: d.description, featured: !!d.featured, defaultMusic: d.default_music ?? null,
        };
      }) });
    }

    if (route === 'POST /api/invitations/promo') return await promoCheck(request, env);
    if (route === 'POST /api/invitations/checkout') return await checkout(context, url.origin);
    if (route === 'POST /api/invitations/draft') return await createDraft(context);
    if (route === 'POST /api/invitations/resend') return await resend(context, url.origin);

    const rsvpSlug = route.match(/^POST \/api\/invitations\/i\/([^/]+)\/rsvp$/)?.[1];
    if (rsvpSlug) {
      const slug = decodeSegment(rsvpSlug);
      return slug === null ? NOT_FOUND() : await rsvp(request, env, slug);
    }

    const giftRoute = route.match(/^POST \/api\/invitations\/i\/([^/]+)\/gifts\/(reserve|release)$/);
    if (giftRoute) {
      const slug = decodeSegment(giftRoute[1]);
      return slug === null ? NOT_FOUND() : await guestGift(giftRoute[2] as 'reserve' | 'release', slug, request, env);
    }
    const feature = route.match(/^POST \/api\/invitations\/manage\/(extras|attire|attire\/update|attire\/delete|gifts)$/)?.[1];
    if (feature) {
      const inv = await findManagedInvitation(env.DB, request);
      return inv ? await manageFeature(feature, request, env, inv) : NOT_FOUND();
    }
    const checkinSub = route.match(/^(GET|POST) \/api\/invitations\/manage\/checkin(?:\/(key|key\/revoke|mark))?$/);
    if (checkinSub && (checkinSub[2] ? checkinSub[1] === 'POST' : checkinSub[1] === 'GET')) {
      const inv = await findManagedInvitation(env.DB, request);
      if (!inv) return NOT_FOUND();
      if (checkinSub[2] && !isLive(inv)) return NOT_LIVE();
      return await manageCheckin(checkinSub[2] ?? '', request, env, inv);
    }
    const photoSlug = route.match(/^POST \/api\/invitations\/i\/([^/]+)\/photos$/)?.[1];
    if (photoSlug) {
      const slug = decodeSegment(photoSlug);
      return slug === null ? NOT_FOUND() : await guestPhotoUpload(slug, request, env);
    }
    const mediaId = route.match(/^GET \/api\/invitations\/manage\/media\/(\d{1,15})$/)?.[1];
    if (mediaId || route === 'GET /api/invitations/manage/guest-photos' || route === 'POST /api/invitations/manage/guest-photos') {
      const inv = await findManagedInvitation(env.DB, request);
      if (!inv) return NOT_FOUND();
      if (mediaId) return await mediaPreview(env, inv.id, Number(mediaId), request);
      if (!isLive(inv)) return NOT_LIVE();
      return request.method === 'GET' ? json(await listGuestPhotos(env.DB, inv.id)) : await moderateGuestPhotos(env, inv.id, await request.json().catch(() => ({})));
    }

    // The editor's images before the invitation is live (/photos/ serves live ones only)
    const fileKey = route.match(/^GET \/api\/invitations\/manage\/file\/(.+)$/)?.[1];
    if (fileKey) {
      const inv = await findManagedInvitation(env.DB, request);
      const key = decodeSegment(fileKey);
      if (!inv || !key?.startsWith(`inv/${inv.id}/`)) return NOT_FOUND();
      return (await r2Response(env.PHOTOS, key, request, { ...SECURITY_HEADERS, 'Cache-Control': 'private, no-store' })) ?? NOT_FOUND();
    }
    if (route === 'POST /api/invitations/manage/draft-email') {
      const inv = await findManagedInvitation(env.DB, request);
      return inv ? await sendDraftEmail(env.DB, request, inv, env.JWT_SECRET) : NOT_FOUND();
    }

    const guestSlug = route.match(/^GET \/api\/invitations\/i\/([^/]+)$/)?.[1];
    if (guestSlug) return await guest(env, decodeSegment(guestSlug), url.searchParams.get('g'), url.origin);

    if (route === 'GET /api/invitations/manage' || route === 'POST /api/invitations/manage' || route === 'GET /api/invitations/manage/rsvps.csv'
      || route === 'GET /api/invitations/manage/guests' || route === 'POST /api/invitations/manage/guests'
      || route === 'POST /api/invitations/manage/music' || route === 'POST /api/invitations/manage/music/remove') {
      const inv = await findManagedInvitation(env.DB, request);
      if (!inv) return route === 'GET /api/invitations/manage' && await publishedByOrderLink(env.DB, request) ? WENT_LIVE() : NOT_FOUND();
      if (!isLive(inv) && /\/(guests|rsvps\.csv)$/.test(route)) return NOT_LIVE();
      if (route.endsWith('/music')) return await uploadMusic(request, env, inv);
      if (route.endsWith('/music/remove')) return await removeMusic(env, inv);
      if (url.pathname.replace(/\/+$/, '').endsWith('/guests')) return request.method === 'POST' ? await manageGuests(request, env, inv) : await listGuests(env, inv);
      if (request.method === 'POST') return await manageEdit(request, env, inv);
      const { results } = await env.DB.prepare(
        'SELECT guest_name, attending, party_size, kids_count, message, created_at, guest_id, events FROM rsvps WHERE invitation_id = ? ORDER BY created_at, id',
      ).bind(inv.id).all<any>();
      const occasion = occasionOf(inv.product_type);
      // Only events that still exist; a reply naming a removed event just leaves it out
      const options = optionsOf(inv, occasion?.label);
      const rsvps = (results || []).map((r) => ({ guestName: r.guest_name, attending: !!r.attending, partySize: r.party_size, kidsCount: r.kids_count ?? 0, message: r.message ?? '', submitted: r.created_at, guestId: r.guest_id ?? null,
        ...(options.length ? { events: r.attending ? currentRsvpEvents(r.events, options) : null } : {}) }));
      if (url.pathname.endsWith('.csv')) return csv(rsvps, inv.slug, !!occasion?.askKids, options);
      return json({
        // What the editor needs to resume a draft (no draftForm once live: live saves write details only)
        stage: inv.stage, lock: inv.lock, packageKey: inv.package_key ?? null, draftForm: inv.stage === 'live' ? null : parse(inv.draft_form, null), designerNotes: inv.designer_notes ?? null, draftEmail: inv.draft_email ?? null,
        slug: inv.slug, status: inv.status, productType: inv.product_type, askKids: !!occasion?.askKids,
        title: occasion?.title(parse(inv.details, {})) ?? '', design: { slug: inv.design_slug, name: inv.design_name, layoutKey: inv.layout_key, colorSchemes: parse(inv.design_color_schemes, []) },
        // style.cover.photo is one of the photos keys
        colorScheme: parse(inv.color_scheme, {}), style: parse(inv.style, {}), details: parse(inv.details, {}), photos: parse(inv.photos, []), giftQr: inv.gift_qr ?? null, ...(inv.logo_key ? { logo: inv.logo_key } : {}), ...(inv.product_type === 'promo_page' ? { purchased: String(inv.created_at).slice(0, 10) } : {}), tier: tierOf(inv), customMusic: inv.music_key ? { key: inv.music_key, title: inv.music_title || 'Our song' } : null, rsvps, eventOptions: options, ...await manageFeatures(env.DB, inv),
      });
    }

    return json({ error: 'Not found.' }, 404);
  } catch (e) {
    console.error('invitations API error:', e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}

const WENT_LIVE = () => json({ error: 'Your invitation is live. Use the manage link we emailed you.', live: true }, 410);
// The order link stops opening the editor once delivered: tell its owner why instead of 404
async function publishedByOrderLink(db: D1Database, request: Request): Promise<boolean> {
  const reference = request.headers.get('X-Order-Reference');
  const token = request.headers.get('X-Order-Token');
  if (!reference || !token) return false;
  return !!await db.prepare(
    `SELECT 1 FROM orders o JOIN invitations i ON i.id = o.product_id
     WHERE o.reference = ? AND o.tracking_token_hash = ? AND o.status = 'delivered' AND i.status = 'live'`,
  ).bind(reference, await sha256(token)).first();
}

const logoError = (p: unknown): string | null =>
  typeof p !== 'string' || !PHOTO_RE.test(p) ? 'The logo must be a JPEG, PNG or WebP image.'
    : p.length > LIMITS.photoChars ? 'The logo is too large.' : null;
const giftQrError = (p: unknown): string | null =>
  typeof p !== 'string' || !PHOTO_RE.test(p) ? 'Gift QR code must be a JPEG, PNG or WebP image.'
    : p.length > LIMITS.photoChars ? 'The gift QR code is too large.' : null;

// draftForm and designer notes as createDraft and manageEdit store them; undefined means not sent.
function draftFields(rawForm: unknown, rawNotes: unknown, kind?: Package['kind']): { error: string } | { draftForm?: string; notes?: string } {
  const draftForm = rawForm === undefined ? undefined : JSON.stringify(rawForm);
  if (draftForm !== undefined && (!rawForm || typeof rawForm !== 'object' || Array.isArray(rawForm) || new TextEncoder().encode(draftForm).length > 32 * 1024)) return { error: 'The draft form is invalid or too large.' };
  if (rawNotes === undefined) return { draftForm };
  if (typeof rawNotes !== 'string' || rawNotes.length > 1500) return { error: 'Designer notes can be up to 1,500 characters.' };
  const notes = rawNotes.trim();
  if (notes && kind !== 'custom') return { error: 'Only custom packages have designer notes.' };
  return { draftForm, notes };
}

// The images a save carries. current: stored photo keys that may be kept (none for a new draft);
// keepOver: a downgraded draft may keep more photos than its tier allows (checkout refuses them).
function mediaError(photos: unknown, giftQr: unknown, logo: unknown, opts: { tier: Tier; isPromo: boolean; current?: string[]; keepOver?: boolean }): string | null {
  const { tier, isPromo, current, keepOver } = opts;
  if (!Array.isArray(photos)) return 'Photos must be a list.';
  const kept = keepOver && current && photos.length <= current.length && photos.every((p) => current.includes(p));
  if (photos.length > photoLimit(tier) && !kept) return `Too many photos (max ${photoLimit(tier)}).`;
  for (const p of photos) {
    if (current?.includes(p)) continue;
    if (current && typeof p === 'string' && !p.startsWith('data:')) return 'Unknown photo.';
    const err = photoError(p);
    if (err) return err;
  }
  // null removes and undefined keeps, so neither is checked
  return (giftQr == null ? null : giftQrError(giftQr))
    ?? (logo == null ? null : isPromo ? logoError(logo) : 'Only promo pages have a logo.');
}

// The promo row and its use count (orders not cancelled), applied to a price. The price always comes from the stored package.
async function checkPromo(db: D1Database, raw: unknown, price: number, now: Date, email = ''): Promise<{ ok: false; error: string } | { ok: true; promo: any; discountCentavos: number; totalCentavos: number }> {
  const code = normalizeCode(raw);
  const promo = code ? await db.prepare('SELECT * FROM promo_codes WHERE code = ?').bind(code).first<any>() : null;
  if (!promo) return { ok: false, error: PROMO_MESSAGE.unknown };
  const used = (await db.prepare("SELECT COUNT(*) AS n FROM orders WHERE promo_code = ? AND status != 'cancelled'").bind(code).first<any>())?.n ?? 0;
  const mine = email ? (await db.prepare("SELECT COUNT(*) AS n FROM orders WHERE promo_code = ? AND lower(customer_email) = ? AND status != 'cancelled'").bind(code, email).first<any>())?.n ?? 0 : 0;
  const r = applyPromo(promo, price, now, used, mine);
  return r.ok === false ? { ok: false, error: r.error } : { ok: true, promo, discountCentavos: r.discountCentavos, totalCentavos: r.totalCentavos };
}

// Body: { code, designSlug, packageKey }. 20 checks per IP per hour, counted in audit_logs like the resend limit.
async function promoCheck(request: Request, env: Env): Promise<Response> {
  const body: any = await request.json().catch(() => ({}));
  const message = `Promo code check from ${request.headers.get('CF-Connecting-IP') || 'unknown'}`;
  const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM audit_logs WHERE log_type = 'promo_check' AND message = ? AND timestamp > ?")
    .bind(message, new Date(Date.now() - 60 * 60 * 1000).toISOString()).first<any>();
  if ((recent?.count || 0) >= 20) return json({ error: 'Too many promo code checks. Please try again later.' }, 429);
  await env.DB.prepare("INSERT INTO audit_logs (timestamp, log_type, message) VALUES (?, 'promo_check', ?)").bind(new Date().toISOString(), message).run();

  const design = await env.DB.prepare('SELECT * FROM products_designs WHERE slug = ? AND active = 1').bind(String(body.designSlug ?? '')).first<any>();
  if (!design) return json({ error: 'That design is not available.' }, 400);
  const key = typeof body.packageKey === 'string' && body.packageKey.length <= 30 ? body.packageKey : undefined;
  const pkg = pickPackage(packagesOf(design), key)!;
  const r = await checkPromo(env.DB, body.code, pkg.priceCentavos, new Date(), String(body.email ?? '').trim().toLowerCase());
  if (r.ok === false) return json({ error: r.error }, 400);
  return json({ code: r.promo.code, discountCentavos: r.discountCentavos, totalCentavos: r.totalCentavos, subtotalCentavos: pkg.priceCentavos, label: promoLabel(r.promo.discount_type, r.promo.discount_value) });
}

// Body: { designSlug, packageKey?, turnstileToken, seed? }. A draft may be incomplete, so only what the seed carries is checked.
async function createDraft({ request, env }: EventContext<Env, any, any>): Promise<Response> {
  const body: any = (await request.json().catch(() => null)) || {};
  const spam = await turnstileError(request, env.TURNSTILE_SECRET_KEY, body.turnstileToken);
  if (spam) return spam;
  const bad = (error: string) => json({ error }, 400);

  const design = await env.DB.prepare('SELECT * FROM products_designs WHERE slug = ? AND active = 1').bind(String(body.designSlug ?? '')).first<any>();
  const occasion = design && occasionOf(design.product_type);
  if (!occasion) return bad('That design is not available.');
  const key = typeof body.packageKey === 'string' && body.packageKey.length <= 30 ? body.packageKey : undefined;
  const pkg = pickPackage(packagesOf(design), key)!; // packagesOf always has a template
  const tier: Tier = tierOf(pkg);
  const isPromo = occasion.productType === 'promo_page';

  const seed: any = body.seed ?? {};
  const isObject = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!isObject(seed)) return bad('The draft could not be read.');
  const fields = draftFields(seed.draftForm, seed.designerNotes ?? '', pkg.kind);
  if ('error' in fields) return bad(fields.error);
  const { draftForm = null, notes } = fields;
  const v = occasion.validateDetails(seed.details);
  const details = v.ok === false ? null : v.details;
  const photos: unknown = seed.photos ?? [];
  const giftQr: unknown = seed.giftQr ?? undefined;
  const logo: unknown = seed.logo ?? undefined;
  const imageError = mediaError(photos, giftQr, logo, { tier, isPromo });
  if (imageError) return bad(imageError);
  const ex = validateExtras(seed.extras ?? {}, tier);
  if ('error' in ex) return bad(ex.error);
  const list = photos as string[];
  const trackIds = await activeTrackIds(env.DB);
  // A Premium draft whose style the customer has not touched yet starts with the design's default track (if still active)
  const style = seed.style === undefined && tier === 'premium' && trackIds.includes(design.default_music) ? { music: design.default_music } : seed.style;
  const sv = validateStyle(style, { photoCount: list.length, tier, trackIds, hasCustomMusic: false });
  if ('error' in sv) return bad(sv.error);
  let scheme: object = (parse(design.color_schemes, []) as any[])[0] ?? {};
  if (seed.colorScheme !== undefined || sv.style.colors) {
    const sch = schemeFor(design.color_schemes, seed.colorScheme, sv.style);
    if ('error' in sch) return bad(sch.error);
    scheme = sch.scheme;
  }

  const token = randomToken();
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');
  const slug = makeSlug(details ? occasion.slugBase(details) : 'draft', suffix);
  // Row before photos, so the R2 keys can use the real invitation id
  const { meta } = await env.DB.prepare("INSERT INTO invitations (design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, extras, package_key, draft_form, designer_notes, updated_at) VALUES (?, ?, ?, ?, '[]', 'draft', ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(design.id, slug, JSON.stringify(scheme), JSON.stringify(details ?? {}), details?.eventDate ?? '', await sha256(token), tier, JSON.stringify(ex.extras), pkg.key, draftForm, notes || null, new Date().toISOString()).run();
  const id = meta.last_row_id;
  const keys: string[] = [];
  const extraKeys: string[] = [];
  const put = async (into: string[], n: number | string, p: unknown) => { const k = await putPhoto(env, id, n, p as string); into.push(k); return k; };
  try {
    for (const [n, p] of list.entries()) await put(keys, n, p);
    const giftKey = giftQr === undefined ? null : await put(extraKeys, 'gift', giftQr);
    const logoKey = logo === undefined ? null : await put(extraKeys, 'logo', logo);
    await env.DB.prepare('UPDATE invitations SET photos = ?, style = ?, gift_qr = ?, logo_key = ? WHERE id = ?')
      .bind(JSON.stringify(keys), JSON.stringify(coverIndexToKey(sv.style, keys)), giftKey, logoKey, id).run();
  } catch (e) {
    const doomed = [...keys, ...extraKeys];
    if (doomed.length) await env.PHOTOS.delete(doomed);
    await env.DB.prepare('DELETE FROM invitations WHERE id = ?').bind(id).run();
    throw e;
  }
  return json({ token, slug }, 201);
}

// Editor tab holding each extras group. Guest photos and the gallery have no tab name of their own in the refusal list.
const EXTRAS_TABS = [['attire', 'attire'], ['gallery', 'photos'], ['guestPhotos', 'photos'], ['gifts', 'gifts'], ['booth', 'booth'], ['checkin', 'checkin'], ['events', 'events'], ['livestream', 'events']] as const;

// Body: { draftToken, email, name, phone?, promoCode?, termsAccepted, turnstileToken }. Everything ordered comes from the
// stored draft, re-checked here against its real package; a refusal names the editor tab to fix.
async function checkout(context: EventContext<Env, any, any>, origin: string): Promise<Response> {
  const { request, env } = context;
  const settings = await loadPaymentSettings(env.DB);
  const provider = activeProvider(settings);
  if (provider.ready(settings)) return json({ error: 'Online ordering is paused while we update payment details. Please contact us.' }, 503);

  const body: any = (await request.json().catch(() => null)) || {};
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > LIMITS.customerName) return json({ error: `Please enter your name (up to ${LIMITS.customerName} characters).` }, 400);
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if ((body.phone != null && typeof body.phone !== 'string') || phone.length > LIMITS.phone) return json({ error: `The phone number is too long (max ${LIMITS.phone}).` }, 400);

  const spam = await turnstileError(request, env.TURNSTILE_SECRET_KEY, body.turnstileToken);
  if (spam) return spam;

  if (body.termsAccepted !== true) return json({ error: 'Please accept the terms to continue.' }, 400);

  const inv = await env.DB.prepare("SELECT * FROM invitations WHERE manage_token_hash = ? AND status IN ('draft', 'pending', 'live')")
    .bind(await sha256(String(body.draftToken ?? ''))).first<any>();
  if (!inv) return NOT_FOUND();
  const ORDERED = 'This invitation has already been ordered.';
  if (inv.status !== 'draft') return json({ error: ORDERED }, 409);

  const refuse = (tab: 'details' | 'design' | 'photos' | 'attire' | 'gifts' | 'events' | 'music' | 'booth' | 'checkin' | 'products', error: string) => json({ error, tab }, 400);
  const design = await env.DB.prepare('SELECT * FROM products_designs WHERE id = ? AND active = 1').bind(inv.design_id).first<any>();
  const occasion = design && occasionOf(design.product_type);
  if (!occasion) return refuse('design', 'That design is not available.');
  // Never pickPackage here: a removed package must not be swapped for another one at another price
  const pkg = packagesOf(design).find((p) => p.key === inv.package_key);
  if (!pkg) return refuse('design', 'That package is not available.');
  const custom = pkg.kind === 'custom';
  const notes = custom ? String(inv.designer_notes ?? '').trim() : '';
  if (custom && !notes) return refuse('details', "Please tell the designer what you'd like (up to 1,500 characters).");
  const tier: Tier = tierOf(pkg);

  const v = occasion.validateDetails(parse(inv.details, {}));
  if (v.ok === false) return refuse('details', v.error);
  const details = v.details;
  // Not in validateDetails: admin sample dates would go stale
  if (details.eventDate < todayUtc()) return refuse('details', pastDate(occasion));
  const isPromo = occasion.productType === 'promo_page';
  if (isPromo) { const e = endDateError(details.eventDate, todayUtc(), tier); if (e) return refuse('details', e); }
  if (isPromo) { // products kept from before a downgrade: the guest page would serve them all
    const items = (await env.DB.prepare('SELECT COUNT(*) AS n FROM campaign_items WHERE invitation_id = ?').bind(inv.id).first<any>())?.n ?? 0;
    if (items > PROMO_LIMITS.items[tier]) return refuse('products', `Too many products (max ${PROMO_LIMITS.items[tier]}).`);
    if (tier !== 'premium' && await ifTable(() => env.DB.prepare('SELECT 1 FROM campaign_item_photos p JOIN campaign_items c ON c.id = p.item_id WHERE c.invitation_id = ? LIMIT 1').bind(inv.id).first(), null)) {
      return refuse('products', 'Extra product photos are a Premium feature.');
    }
  }

  // The images themselves were checked when they were saved; only the count depends on the package
  const photos: string[] = parse(inv.photos, []) as string[];
  if (photos.length > photoLimit(tier)) return refuse('photos', `Too many photos (max ${photoLimit(tier)}).`);
  const extras: any = parse(inv.extras, {});
  // A switched-off Premium feature left from before a downgrade holds no Premium content
  if (tier !== 'premium') for (const k of PREMIUM_KEYS) if (extras[k] && extras[k].enabled !== true) delete extras[k];
  const ex = validateExtras(extras, tier);
  if ('error' in ex) {
    // The validator names no key, so ask it about one group at a time
    for (const [k, tab] of EXTRAS_TABS) {
      const one = validateExtras({ [k]: extras[k] }, tier);
      if ('error' in one) return refuse(tab, one.error);
    }
    return refuse('details', ex.error); // not one group's fault: a settings object no save could have stored
  }
  const sv = validateStyle(parse(inv.style, {}), { photoKeys: photos, tier, trackIds: await activeTrackIds(env.DB), hasCustomMusic: !!inv.music_key });
  if ('error' in sv) return refuse('design', sv.error);
  const sch = schemeFor(design.color_schemes, (parse(inv.color_scheme, {}) as any).name, sv.style);
  if ('error' in sch) return refuse('design', sch.error);

  const trackingToken = randomToken();
  const reference = newReference();
  const now = new Date();
  // Refused here for any code that is unknown, inactive, early, expired, used up or below its minimum; the client's amount is never read
  let promoCode: string | null = null;
  let discount = 0;
  if (body.promoCode != null && body.promoCode !== '') {
    const r = await checkPromo(env.DB, body.promoCode, pkg.priceCentavos, now, email);
    if (r.ok === false) return json({ error: r.error }, 400);
    promoCode = r.promo.code;
    discount = r.discountCentavos;
  }
  const total = pkg.priceCentavos - discount;
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');
  const slug = makeSlug(occasion.slugBase(details), suffix);
  // One transaction for customer, invitation, order and its first event. The invitation only moves if it is still
  // the draft validated above (status, updated_at) and the promo code has a use left; the order follows that change.
  // created_at becomes the purchase time: the promo end-date window counts from it.
  // shortcut: a reference collision (1 in ~887M per pair) fails the unique index → 500; retry if orders grow huge.
  const [, moved, ord] = await env.DB.batch([
    env.DB.prepare('INSERT INTO customers (email, name, phone) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET name = excluded.name, phone = COALESCE(excluded.phone, phone)')
      .bind(email, name, phone || null),
    env.DB.prepare("UPDATE invitations SET status = 'pending', slug = ?, color_scheme = ?, details = ?, event_date = ?, tier = ?, extras = ?, created_at = ?, updated_at = ? WHERE id = ? AND status = 'draft' AND updated_at IS ? AND (? IS NULL OR (SELECT max_uses FROM promo_codes WHERE code = ?) IS NULL OR (SELECT COUNT(*) FROM orders WHERE promo_code = ? AND status != 'cancelled') < (SELECT max_uses FROM promo_codes WHERE code = ?)) AND (? IS NULL OR (SELECT max_uses_per_customer FROM promo_codes WHERE code = ?) IS NULL OR (SELECT COUNT(*) FROM orders WHERE promo_code = ? AND lower(customer_email) = ? AND status != 'cancelled') < (SELECT max_uses_per_customer FROM promo_codes WHERE code = ?))")
      .bind(slug, JSON.stringify(sch.scheme), JSON.stringify(details), details.eventDate, tier, JSON.stringify(ex.extras), now.toISOString().slice(0, 19).replace('T', ' '), now.toISOString(), inv.id, inv.updated_at, promoCode, promoCode, promoCode, promoCode, promoCode, promoCode, promoCode, email, promoCode),
    env.DB.prepare("INSERT INTO orders (product_id, customer_email, amount_centavos, status, terms_accepted_at, reference, customer_id, provider, payment_deadline, tracking_token_hash, updated_at, package_key, package_name, package_kind, designer_notes, promo_code, discount_centavos) SELECT ?, ?, ?, 'pending_payment', ?, ?, (SELECT id FROM customers WHERE email = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0")
      .bind(inv.id, email, total, now.toISOString(), reference, email, provider.key,
        new Date(now.getTime() + settings.deadlineHours * 3_600_000).toISOString(), await sha256(trackingToken), now.toISOString(), pkg.key, pkg.name,
        custom ? 'custom' : 'template', custom ? notes : null, promoCode, discount),
    env.DB.prepare("INSERT INTO order_events (order_id, at, actor, kind, from_status, to_status, note, visible) SELECT last_insert_rowid(), ?, 'customer', 'status', NULL, 'pending_payment', 'Order placed', 1 WHERE changes() > 0")
      .bind(now.toISOString()),
  ]);
  if (!moved.meta.changes) { // nothing was ordered: say what got there first
    const cur = await env.DB.prepare('SELECT status, updated_at FROM invitations WHERE id = ?').bind(inv.id).first<any>();
    // a promo refusal says which limit was hit: re-check now that the other order is in
    const promoErr = promoCode ? await checkPromo(env.DB, promoCode, pkg.priceCentavos, now, email) : null;
    const error = cur?.status !== 'draft' ? ORDERED : cur.updated_at !== inv.updated_at ? 'Your draft changed while ordering. Please check it and try again.' : promoErr?.ok === false ? promoErr.error : PROMO_MESSAGE.used_up;
    return json({ error }, 409);
  }
  const orderId = ord.meta.last_row_id;

  let start;
  try {
    start = await provider.start({ id: orderId, reference, amountCentavos: total, email, itemName: isPromo ? `Promo Page: ${design.name}` : `${occasion.label} invitation: ${design.name}` }, { env, origin });
    if (start.kind === 'redirect') await env.DB.prepare('UPDATE orders SET paymongo_checkout_id = ? WHERE id = ?').bind(start.providerRef, orderId).run();
  } catch (e) {
    console.error('checkout failed:', e instanceof Error ? e.message : e);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM order_events WHERE order_id = ?').bind(orderId),
      env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(orderId),
      env.DB.prepare("UPDATE invitations SET status = 'draft', slug = ?, created_at = ? WHERE id = ?").bind(inv.slug, inv.created_at, inv.id),
    ]);
    return json({ error: 'We could not place your order. Please try again in a moment.' }, 502);
  }
  // Sequential so the customer's email goes first; notify never throws
  context.waitUntil((async () => {
    await notify(env.DB, request, orderId, 'placed', { trackingToken });
    await notify(env.DB, request, orderId, 'new_order');
  })());
  return json({ reference, trackingToken, ...(start.kind === 'redirect' ? { checkoutUrl: start.url } : {}) });
}

// Body: { details, photos, style?, colorScheme? }. photos is the full desired list; each entry is either one of this
// invitation's current R2 keys (kept) or a new image data URL (uploaded). Removed keys are deleted.
// style.cover.photo is an index into the new photos list or a kept key; without a style the stored cover follows its photo.
// colorScheme may switch between the design's schemes and 'Custom' (with style.colors).
// Before the invitation is live every field is optional and draftForm is stored; a draft may also change
// designSlug (same occasion), packageKey and designerNotes. Once ordered those are fixed.
async function manageEdit(request: Request, env: Env, inv: any): Promise<Response> {
  const body: any = await request.json().catch(() => ({}));
  const live = inv.stage === 'live', draft = inv.stage === 'draft';
  if (live && ['design', 'designSlug'].some((k) => k in body)) return json({ error: 'The design cannot be changed after payment.' }, 400);
  if (inv.stage === 'pending' && ['design', 'designSlug', 'packageKey', 'designerNotes'].some((k) => k in body)) return json({ error: 'The design, package and designer notes are fixed once you have ordered.' }, 409);

  const occasion = occasionOf(inv.product_type);
  if (!occasion) return NOT_FOUND();
  // A draft may move to another design of the same occasion, or another of its design's packages
  let design: any = null;
  let pkg: Package | undefined;
  const repick = draft && ('designSlug' in body || 'packageKey' in body);
  if (repick || (draft && 'designerNotes' in body)) {
    const slug = body.designSlug ?? inv.design_slug;
    design = slug === inv.design_slug
      ? await env.DB.prepare('SELECT * FROM products_designs WHERE id = ?').bind(inv.design_id).first<any>()
      : await env.DB.prepare('SELECT * FROM products_designs WHERE slug = ? AND active = 1 AND product_type = ?').bind(String(slug), inv.product_type).first<any>();
    if (!design) return json({ error: 'That design is not available.' }, 400);
    const packages = packagesOf(design);
    pkg = 'packageKey' in body ? packages.find((p) => p.key === body.packageKey) : pickPackage(packages, inv.package_key ?? undefined)!;
    if (!pkg) return json({ error: 'That package is not available.' }, 400);
  }
  const fields = draftFields(live ? undefined : body.draftForm, draft ? body.designerNotes : undefined, pkg?.kind);
  if ('error' in fields) return json({ error: fields.error }, 400);

  // A draft keeps only valid details (draftForm is the editor's source of truth) and checkout checks the dates.
  const old = parse(inv.details, {});
  let details = old;
  if (live || body.details !== undefined) {
    const v = occasion.validateDetails(body.details);
    if (v.ok === false) {
      if (!draft) return json({ error: v.error }, 400);
    } else details = v.details;
  }

  const tier: Tier = repick ? tierOf(pkg!) : tierOf(inv);
  const isPromo = occasion.productType === 'promo_page';
  if (!draft) {
    if (occasion.lockedFieldsChanged(old, details)) return json({ error: occasion.lockedMessage }, 400);
    // An unchanged past date (the wedding already happened) must not block other edits
    if (details.eventDate !== old.eventDate) {
      if (details.eventDate < todayUtc()) return json({ error: pastDate(occasion) }, 400);
      // The window counts from the purchase day, so the end date cannot be pushed out by editing
      const e = isPromo ? endDateError(details.eventDate, String(inv.created_at).slice(0, 10), tier) : null;
      if (e) return json({ error: e }, 400);
    }
  }
  const current: string[] = parse(inv.photos, []);
  // A live save sends the whole list; before that an absent list keeps the stored photos
  const photos: any = body.photos ?? (live ? [] : current);

  // giftQr: absent keeps the stored QR, null removes it, a data URL replaces it
  const giftQr: unknown = inv.gift_qr && body.giftQr === inv.gift_qr ? undefined : body.giftQr; // the stored key means keep

  // logo: absent keeps the stored logo, null removes it, a data URL replaces it
  const logo: unknown = inv.logo_key && body.logo === inv.logo_key ? undefined : body.logo;
  const imageError = mediaError(photos, giftQr, logo, { tier, isPromo, current, keepOver: draft });
  if (imageError) return json({ error: imageError }, 400);

  const stored: InvitationStyle = parse(inv.style, {});
  let style = stored;
  if (body.style !== undefined) {
    // A draft keeps Premium style after a downgrade (checkout refuses it), so it must still save
    const sv = validateStyle(body.style, { photoCount: photos.length, photoKeys: current.filter((k) => photos.includes(k)), tier: draft ? 'premium' : tier,
      // The unchanged stored track stays valid after it is deactivated or deleted (guests just get no music)
      trackIds: [...await activeTrackIds(env.DB), ...(typeof stored.music === 'number' ? [stored.music] : [])], hasCustomMusic: !!inv.music_key });
    if ('error' in sv) return json({ error: sv.error }, 400);
    style = sv.style;
  }
  let scheme: string = inv.color_scheme; // untouched unless the scheme name or custom colours change
  const name = 'colorScheme' in body ? body.colorScheme : parse(inv.color_scheme, {}).name;
  if ('colorScheme' in body || name === 'Custom' || style.colors) {
    const sch = schemeFor(design?.color_schemes ?? inv.design_color_schemes, name, style);
    if ('error' in sch) return json({ error: sch.error }, 400);
    scheme = JSON.stringify(sch.scheme);
  } else if (design && design.id !== inv.design_id) { // keep a same-named scheme, else the new design's first
    const list: any[] = parse(design.color_schemes, []);
    scheme = JSON.stringify(list.find((s) => s?.name === name) ?? list[0] ?? {});
  }

  const added: string[] = [];
  const keys: string[] = [];
  let giftKey: string | null = inv.gift_qr ?? null;
  let logoKey: string | null = inv.logo_key ?? null;
  try {
    // New photos get a time-based index so a deleted key is never reused (the photo route caches for a day)
    const base = Date.now() * 10;
    for (const [n, p] of (photos as string[]).entries()) {
      if (current.includes(p)) { keys.push(p); continue; }
      const key = await putPhoto(env, inv.id, base + n, p);
      added.push(key);
      keys.push(key);
    }
    if (giftQr === null) giftKey = null;
    else if (giftQr !== undefined) {
      // fresh key per replacement: the photo route caches, and a failed save must not touch the live object
      giftKey = await putPhoto(env, inv.id, `gift-${Date.now()}`, giftQr as string);
      added.push(giftKey);
    }
    if (logo === null) logoKey = null;
    else if (logo !== undefined) {
      logoKey = await putPhoto(env, inv.id, `logo-${Date.now()}`, logo as string);
      added.push(logoKey);
    }
    style = body.style !== undefined ? coverIndexToKey(style, keys) : remapCover(stored, current, keys);
    // Only what this save carried is written: the rest of the row may have changed since it was read
    const photosSent = live || body.photos != null; // a live save without photos removes them all
    const set: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (details !== old) Object.assign(set, { details: JSON.stringify(details), event_date: details.eventDate });
    if (photosSent) set.photos = JSON.stringify(keys);
    if (photosSent || body.style !== undefined) set.style = JSON.stringify(style); // the cover follows the photos
    if ('colorScheme' in body || body.style !== undefined || (design && design.id !== inv.design_id)) set.color_scheme = scheme;
    if (giftQr !== undefined) set.gift_qr = giftKey;
    if (logo !== undefined) set.logo_key = logoKey;
    if (fields.draftForm !== undefined) set.draft_form = fields.draftForm;
    if (fields.notes !== undefined) set.designer_notes = fields.notes || null;
    if (repick) Object.assign(set, { design_id: design.id, package_key: pkg!.key, tier });
    await env.DB.prepare(`UPDATE invitations SET ${Object.keys(set).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...Object.values(set), inv.id).run();
  } catch (e) {
    if (added.length) await env.PHOTOS.delete(added);
    throw e;
  }
  const removed = current.filter((k) => !keys.includes(k));
  if (inv.gift_qr && inv.gift_qr !== giftKey) removed.push(inv.gift_qr);
  if (inv.logo_key && inv.logo_key !== logoKey) removed.push(inv.logo_key);
  if (removed.length) await env.PHOTOS.delete(removed);
  return json({ ok: true, details, photos: keys, giftQr: giftKey, logo: logoKey, style });
}

const MAX_MUSIC_BYTES = 8_000_000;
const AUDIO_TYPES = ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac'];
// Premium only. Raw body (not JSON); headers X-Music-Rights: yes and optional X-Music-Title (URI-encoded).
// The bytes decide the type. The new object is written first, then the row, then the old object goes.
async function uploadMusic(request: Request, env: Env, inv: any): Promise<Response> {
  if (tierOf(inv) !== 'premium') return json({ error: 'Your own music is a Premium feature.' }, 403);
  if (request.headers.get('X-Music-Rights') !== 'yes') return json({ error: 'Please confirm you have the right to use this music.' }, 400);
  let title = 'Our song';
  const rawTitle = request.headers.get('X-Music-Title');
  if (rawTitle !== null) {
    try { title = decodeURIComponent(rawTitle).trim(); } catch { title = ''; }
    if (!title || title.length > 80) return json({ error: 'Song title must be 1 to 80 characters.' }, 400);
  }
  if (!AUDIO_TYPES.includes((request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase())) return json({ error: 'Upload an MP3 or M4A file.' }, 400);
  const len = Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(len) || len <= 0) return json({ error: 'Upload an MP3 or M4A file.' }, 400);
  if (len > MAX_MUSIC_BYTES) return json({ error: 'The song must be 8 MB or smaller.' }, 400);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_MUSIC_BYTES) return json({ error: 'The song must be 8 MB or smaller.' }, 400);
  const type = audioType(bytes);
  if (!type) return json({ error: 'Upload an MP3 or M4A file.' }, 400);
  const key = `inv/${inv.id}/music-${Date.now()}.${type}`;
  await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: type === 'mp3' ? 'audio/mpeg' : 'audio/mp4' } });
  try {
    await env.DB.prepare('UPDATE invitations SET music_key = ?, music_title = ? WHERE id = ?').bind(key, title, inv.id).run();
  } catch (e) {
    await env.PHOTOS.delete(key);
    throw e;
  }
  if (inv.music_key) await env.PHOTOS.delete(inv.music_key);
  return json({ music: { key, title } });
}

async function removeMusic(env: Env, inv: any): Promise<Response> {
  const style: InvitationStyle = parse(inv.style, {});
  if (style.music === 'custom') delete style.music;
  await env.DB.prepare('UPDATE invitations SET music_key = NULL, music_title = NULL, style = ? WHERE id = ?').bind(JSON.stringify(style), inv.id).run();
  if (inv.music_key) await env.PHOTOS.delete(inv.music_key).catch((e) => console.error('music delete failed:', e instanceof Error ? e.message : e));
  return json({ ok: true });
}

// Quotes every cell; a leading = + - @ gets a ' so spreadsheets do not run it as a formula.
function csv(rsvps: { guestName: string; attending: boolean; partySize: number; kidsCount: number; message: string; submitted: string; events?: string[] | null }[], slug: string, kids: boolean, options: EventOption[]): Response {
  const cell = (v: unknown) => {
    const s = String(v ?? '');
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  // The Events column exists only while the invitation lists extra events, so other exports stay as they were
  const lines = [(kids ? 'Name,Attending,Adults,Kids' : 'Name,Attending,Party size') + (options.length ? ',Events' : '') + ',Message,Submitted',
    ...rsvps.map((r) => [r.guestName, r.attending ? 'Yes' : 'No', r.partySize, ...(kids ? [r.kidsCount] : []), ...(options.length ? [r.attending ? rsvpEventsText(r.events ?? null, options) : ''] : []), r.message, r.submitted].map(cell).join(','))];
  return new Response(lines.join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="rsvps-${slug}.csv"` },
  });
}

const TOKEN_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
// 12 chars from 64 symbols: 256 % 64 === 0, so masking a byte has no modulo bias
const guestToken = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => TOKEN_CHARS[b & 63]).join('');

// Guests ordered by name (case-insensitive), then id. rsvp is null until the guest replies.
async function listGuests(env: Env, inv: any): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT g.id, g.name, g.seats, g.token, g.created_at, r.attending, r.party_size, r.kids_count, r.created_at AS submitted
     FROM invitation_guests g LEFT JOIN rsvps r ON r.guest_id = g.id AND r.invitation_id = g.invitation_id
     WHERE g.invitation_id = ? ORDER BY lower(g.name), g.id`,
  ).bind(inv.id).all<any>();
  return json({ guests: (results || []).map((g) => ({
    id: g.id, name: g.name, seats: g.seats, token: g.token, createdAt: g.created_at,
    rsvp: g.submitted == null ? null : { attending: !!g.attending, partySize: g.party_size, kidsCount: g.kids_count ?? 0, submitted: g.submitted },
  })) });
}

// Body: { action: 'add', name, seats } | { action: 'update', id, name?, seats? } | { action: 'delete', id }
async function manageGuests(request: Request, env: Env, inv: any): Promise<Response> {
  const body: any = await request.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim() : undefined;
  if (body.name !== undefined && (!name || name.length > 80)) return json({ error: 'Please enter the guest name (up to 80 characters).' }, 400);
  if (body.seats !== undefined && (!Number.isInteger(body.seats) || body.seats < 1 || body.seats > LIMITS.partySizeMax)) return json({ error: `Seats must be 1 to ${LIMITS.partySizeMax}.` }, 400);

  if (body.action === 'add') {
    if (name === undefined || body.seats === undefined) return json({ error: 'Please enter a name and the number of seats.' }, 400);
    for (let attempt = 0; ; attempt++) {
      const token = guestToken();
      try {
        // One statement, so the 300 cap holds under concurrent adds
        const ins = await env.DB.prepare(
          'INSERT INTO invitation_guests (invitation_id, token, name, seats, checkin_code) SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM invitation_guests WHERE invitation_id = ?) < 300',
        ).bind(inv.id, token, name, body.seats, newCheckinCode(), inv.id).run();
        if (!ins.meta.changes) return json({ error: 'You can add up to 300 guests.' }, 400);
        return json({ ok: true, id: ins.meta.last_row_id, token });
      } catch (e) {
        if (attempt > 0 || !/UNIQUE/i.test(String(e))) throw e; // a token clash is astronomically rare: retry once
      }
    }
  }
  const id = body.id;
  if (!Number.isInteger(id)) return json({ error: 'Guest not found.' }, 404);
  if (body.action === 'update') {
    if (name === undefined && body.seats === undefined) return json({ error: 'Nothing to change.' }, 400);
    const [up] = await env.DB.batch([
      env.DB.prepare('UPDATE invitation_guests SET name = COALESCE(?, name), seats = COALESCE(?, seats) WHERE id = ? AND invitation_id = ?')
        .bind(name ?? null, body.seats ?? null, id, inv.id),
      env.DB.prepare('UPDATE rsvps SET guest_name = COALESCE(?, guest_name) WHERE guest_id = ? AND invitation_id = ?').bind(name ?? null, id, inv.id),
    ]);
    return up.meta.changes ? json({ ok: true }) : json({ error: 'Guest not found.' }, 404);
  }
  if (body.action === 'delete') {
    // Their reply stays in the list as a general reply
    const [, del] = await env.DB.batch([
      env.DB.prepare('UPDATE rsvps SET guest_id = NULL WHERE guest_id = ? AND invitation_id = ?').bind(id, inv.id),
      env.DB.prepare('DELETE FROM invitation_guests WHERE id = ? AND invitation_id = ?').bind(id, inv.id),
    ]);
    return del.meta.changes ? json({ ok: true }) : json({ error: 'Guest not found.' }, 404);
  }
  return json({ error: 'Unknown action.' }, 400);
}

// Expired invitations show only the title: no details, photos or RSVP state.
// A ?g= token of one of this invitation's guests adds guest: { name, seats, rsvp }; any other token is ignored.
async function guest(env: Env, slug: string | null, token: string | null, origin: string): Promise<Response> {
  const inv = slug === null ? null : await findGuestInvitation(env.DB, slug);
  if (!inv) return NOT_FOUND();
  const occasion = occasionOf(inv.product_type);
  if (!occasion) return NOT_FOUND();
  const details = parse(inv.details, {});
  if (inv.status === 'expired') return json({ state: 'expired', title: occasion.title(details) });
  const keys: string[] = parse(inv.photos, []);
  // Guests get the cover as an index into photos (the keys stay server-side); a missing key drops the cover
  const { cover, ...style }: InvitationStyle = parse(inv.style, {});
  const coverIndex = cover ? keys.indexOf(cover.photo as string) : -1;
  const premium = tierOf(inv) === 'premium';
  // A deactivated or deleted track just means no music; the page still opens
  const track = premium && typeof style.music === 'number'
    ? await env.DB.prepare('SELECT r2_key, title, credit FROM music_tracks WHERE id = ? AND active = 1').bind(style.music).first<any>() : null;
  // Promo pages: the code itself stays server-side; each live visit counts as a view
  const promoPage = inv.product_type === 'promo_page';
  const { promoCode, ...promoDetails } = details;
  let items: unknown[] = [];
  if (promoPage) {
    items = await withPhotos(env.DB, inv.id, ((await env.DB.prepare("SELECT * FROM campaign_items WHERE invitation_id = ? AND availability != 'hidden' ORDER BY sort_order, id").bind(inv.id).all<any>()).results || []).map(itemView));
    await env.DB.prepare('INSERT INTO campaign_stats (invitation_id, day, item_id, views) VALUES (?, ?, 0, 1) ON CONFLICT (invitation_id, day, item_id) DO UPDATE SET views = views + 1').bind(inv.id, todayUtc()).run();
  }
  const g = token ? await env.DB.prepare(
    'SELECT g.id, g.name, g.seats, r.attending, r.party_size, r.kids_count, r.message, r.events FROM invitation_guests g LEFT JOIN rsvps r ON r.guest_id = g.id AND r.invitation_id = g.invitation_id WHERE g.token = ? AND g.invitation_id = ?',
  ).bind(token, inv.id).first<any>() : null;
  return json({
    ...(g ? { guest: { name: g.name, seats: g.seats, rsvp: g.attending == null ? null : { attending: !!g.attending, partySize: g.party_size, kidsCount: g.kids_count ?? 0, message: g.message ?? '', ...(optionsOf(inv, occasion.label).length ? { events: g.attending ? currentRsvpEvents(g.events, optionsOf(inv, occasion.label)) : null } : {}) } } } : {}),
    state: 'live', tier: tierOf(inv), intro: (premium || promoPage) && style.intro !== false, // promo pages open on both tiers
    music: premium && style.music === 'custom' ? (inv.music_key ? { url: `/photos/${inv.music_key}`, title: inv.music_title || 'Our song', credit: '' } : null)
      : track ? { url: mediaUrl(track.r2_key), title: track.title, credit: track.credit } : null, productType: inv.product_type, askKids: occasion.askKids, layoutKey: inv.layout_key, colorScheme: parse(inv.color_scheme, {}), details: promoPage ? promoDetails : details,
    photos: keys.map((k) => `/photos/${k}`),
    giftQr: inv.gift_qr ? `/photos/${inv.gift_qr}` : null,
    ...(inv.logo_key ? { logo: `/photos/${inv.logo_key}` } : {}),
    ...(promoPage ? { items, orderingOpen: promoOpen(details, new Date()), hasPromoCode: !!promoCode, ...(promoCode ? { promoPercent: promoCode.percentOff } : {}) } : {}),
    style: coverIndex < 0 ? style : { ...style, cover: { ...cover, photo: coverIndex } },
    // Same rule as the RSVP route below: open through the deadline day (UTC)
    rsvpOpen: !details.rsvpDeadline || todayUtc() <= details.rsvpDeadline,
    ...await guestFeatures(env.DB, inv, g?.id ?? null),
    ...(await guestPass(env.DB, inv, g, origin).then((pass) => pass ? { pass } : {})),
  });
}

async function rsvp(request: Request, env: Env, slug: string): Promise<Response> {
  const body: any = await request.json().catch(() => ({}));
  const spam = await turnstileError(request, env.TURNSTILE_SECRET_KEY, body.turnstileToken);
  if (spam) return spam;

  const inv = await env.DB.prepare("SELECT i.id, i.details, i.extras, d.product_type FROM invitations i JOIN products_designs d ON d.id = i.design_id WHERE i.slug = ? AND i.status = 'live'").bind(slug).first<any>();
  const occasion = occasionOf(inv?.product_type);
  if (!inv || !occasion) return NOT_FOUND();
  const deadline = parse(inv.details, {}).rsvpDeadline;
  if (deadline && todayUtc() > deadline) return json({ error: 'RSVPs are closed.' }, 400);

  // An unknown guestToken is a general RSVP (no error), like an unknown ?g= on the page
  const g = typeof body.guestToken === 'string' && body.guestToken
    ? await env.DB.prepare('SELECT id, name, seats FROM invitation_guests WHERE token = ? AND invitation_id = ?').bind(body.guestToken, inv.id).first<any>() : null;
  const v = validateRsvp({ guestName: g ? g.name : body.guestName, attending: body.attending, partySize: body.partySize, kidsCount: body.kidsCount, message: body.message }, { askKids: occasion.askKids });
  if (v.ok === false) return json({ error: v.error }, 400);
  const r = v.rsvp;
  if (g && r.partySize + r.kidsCount > g.seats) return json({ error: `You can reply for up to ${g.seats} guests in total.` }, 400);
  const ev = checkRsvpEvents(body.events, r.attending, optionsOf(inv, occasion.label));
  if ('error' in ev) return json({ error: ev.error }, 400);
  // One statement, so the 300 cap holds even with concurrent submissions. A guest's earlier reply is deleted in the
  // same batch (one reply per guest); it is gone before the count, so a replacement is never blocked by the cap.
  const [, ins] = await env.DB.batch([
    env.DB.prepare('DELETE FROM rsvps WHERE guest_id = ? AND invitation_id = ?').bind(g?.id ?? null, inv.id),
    env.DB.prepare(
      'INSERT INTO rsvps (invitation_id, guest_name, attending, party_size, kids_count, message, guest_id, events) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM rsvps WHERE invitation_id = ?) < 300',
    ).bind(inv.id, r.guestName, r.attending ? 1 : 0, r.partySize, r.kidsCount, r.message, g?.id ?? null, ev.ids ? JSON.stringify(ev.ids) : null, inv.id),
  ]);
  if (!ins.meta.changes) return json({ error: 'This invitation is no longer accepting RSVPs.' }, 400);
  return json({ ok: true });
}

// Always { ok: true } after Turnstile, so the response never reveals whether the email has orders.
async function resend(context: EventContext<Env, any, any>, origin: string): Promise<Response> {
  const { request, env } = context;
  const body: any = await request.json().catch(() => ({}));
  const spam = await turnstileError(request, env.TURNSTILE_SECRET_KEY, body.turnstileToken);
  if (spam) return spam;
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ ok: true });

  // Same pattern as the admin login lockout: 3 requests per email per hour, counted in audit_logs
  const message = `Invitation links resend requested for ${email}`;
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM audit_logs WHERE log_type = 'invitation_resend' AND message = ? AND timestamp > ?",
  ).bind(message, new Date(Date.now() - 60 * 60 * 1000).toISOString()).first<any>();
  if ((recent?.count || 0) >= 3) return json({ ok: true });
  await env.DB.prepare("INSERT INTO audit_logs (timestamp, log_type, message) VALUES (?, 'invitation_resend', ?)").bind(new Date().toISOString(), message).run();

  // In the background, so the response time does not reveal whether anything was sent either
  context.waitUntil((async () => {
    try {
      const { results } = await env.DB.prepare(
        "SELECT i.id, i.slug FROM orders o JOIN invitations i ON i.id = o.product_id WHERE o.customer_email = ? AND o.status = 'delivered' AND i.status = 'live'",
      ).bind(email).all<any>();
      if (!results?.length) return;
      const smtp: any = await env.DB.prepare("SELECT * FROM smtp_settings WHERE id = 'default'").first();
      // sendSmtpEmail silently skips when disabled; rotating then would lock the couple out
      if (!smtp?.enabled) return;
      for (const inv of results) {
        await emailAndRotateToken(env.DB, smtp, request, inv.id, (token) => ({
          to: email,
          subject: 'Your invitation links',
          // "Key: value" lines: the HTML builder keeps every URL there (plain paragraphs keep only the first)
          body: [
            'Here are the links to your invitation. Share the guest link with your guests. Use the manage link to edit your invitation and see RSVPs, and keep it private. Any earlier manage link no longer works. You can also sign in to My account with this email to manage your invitations and guest links.',
            '',
            `Guest link: ${origin}/i/${inv.slug}`,
            `Manage link: ${origin}/manage#${token}`,
            `My account: ${origin}/account`,
          ].join('\n'),
        }));
      }
    } catch (e) {
      console.error('Resend links failed:', e instanceof Error ? e.message : e);
    }
  })());
  return json({ ok: true });
}
