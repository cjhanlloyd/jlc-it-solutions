/// <reference types="@cloudflare/workers-types" />
// Serves an invitation photo from R2, only while its invitation is live and lists the key.
import { decodeSegment, isPastExpiry } from '../../server/guest-invitation';
import { ifTable } from '../../server/item-photos';
import { r2Response } from '../../server/r2-response';
import { SECURITY_HEADERS } from '../../server/security-headers';

interface Env { DB: D1Database; PHOTOS: R2Bucket }

// no-store: a photo asked for before its invitation is live must not stay cached as missing once it goes live
const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const key = decodeSegment(new URL(request.url).pathname.slice('/photos/'.length));
  const id = key?.match(/^inv\/(\d+)\//)?.[1];
  if (!id) return NOT_FOUND();
  const inv = await env.DB.prepare('SELECT i.status, i.event_date, i.tier, i.photos, i.gift_qr, i.logo_key, i.music_key, d.product_type FROM invitations i JOIN products_designs d ON d.id = i.design_id WHERE i.id = ?').bind(Number(id)).first<any>();
  let photos: unknown = [];
  try { photos = JSON.parse(inv?.photos || '[]'); } catch { /* treated as no photos */ }
  if (inv?.status !== 'live' || isPastExpiry(inv.event_date, new Date(), inv.tier, inv.product_type)) return NOT_FOUND();
  const listed = Array.isArray(photos) && (photos.includes(key) || inv.gift_qr === key || inv.logo_key === key || inv.music_key === key);
  // A promo page's product photos, unless the product is hidden
  if (!listed && inv.product_type === 'promo_page' && (await env.DB.prepare("SELECT 1 FROM campaign_items WHERE invitation_id = ? AND photo_key = ? AND availability != 'hidden'").bind(Number(id), key).first()
    || await ifTable(() => env.DB.prepare("SELECT 1 FROM campaign_item_photos p JOIN campaign_items c ON c.id = p.item_id WHERE c.invitation_id = ? AND p.key = ? AND c.availability != 'hidden'").bind(Number(id), key).first(), null))) {
    return (await r2Response(env.PHOTOS, key, request, { ...SECURITY_HEADERS, 'Cache-Control': 'public, max-age=300' })) ?? NOT_FOUND();
  }
  // Attire and guest photos live in invitation_media; only approved ones are public
  if (!listed && !await env.DB.prepare("SELECT 1 FROM invitation_media WHERE invitation_id = ? AND r2_key = ? AND status = 'approved'").bind(Number(id), key).first()) return NOT_FOUND();
  // Short so a refunded or expired invitation's photos stop being served within minutes
  return (await r2Response(env.PHOTOS, key, request, { ...SECURITY_HEADERS, 'Cache-Control': 'public, max-age=300' })) ?? NOT_FOUND();
};

// Link-preview crawlers (Facebook, Messenger) check an image with HEAD first; without this, HEAD falls through to the site's HTML
export const onRequestHead: PagesFunction<Env> = async (ctx) => {
  const res = await onRequestGet(ctx);
  await res.body?.cancel();
  return new Response(null, { status: res.status, headers: res.headers });
};
