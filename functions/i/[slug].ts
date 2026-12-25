/// <reference types="@cloudflare/workers-types" />
// Guest page: serves invitation.html with link-preview tags (<title>, og:*) for this invitation.
import { escapeHtml } from '../../server/email';
import { decodeSegment, findGuestInvitation } from '../../server/guest-invitation';
import { occasionOf } from '../../shared/occasions';
import { imageSize } from '../../server/image-size';
import { SECURITY_HEADERS } from '../../server/security-headers';
import { promoOpen } from '../../shared/promo-pages';

interface Env { DB: D1Database; PHOTOS: R2Bucket; ASSETS: Fetcher }

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const slug = decodeSegment(url.pathname.match(/^\/[ic]\/([^/]+)\/?$/)?.[1] ?? '');
  const inv = slug ? await findGuestInvitation(env.DB, slug) : null;
  const occasion = inv ? occasionOf(inv.product_type) : null;
  const name = occasion ? occasion.title(JSON.parse(inv.details)) : '';

  let title = 'Invitation not available', description = 'This invitation is not available.', image = '', size: ReturnType<typeof imageSize> = null;
  if (occasion && inv?.status === 'live') {
    // UTC so the date cannot shift a day; e.g. "June 12, 2027"
    const when = new Date(`${inv.event_date}T00:00:00Z`);
    const day = isNaN(when.getTime()) ? '' : when.toLocaleDateString('en-US', { timeZone: 'UTC', dateStyle: 'long' });
    const promo = inv.product_type === 'promo_page';
    title = promo ? name : `${name} — ${day || 'Invitation'}`;
    description = promo ? `${JSON.parse(inv.details).message?.split('\n')[0] || 'See our products and send your order.'}${day ? ` Until ${day}.` : ''}`
      : inv.product_type === 'wedding_invitation' ? `You're invited to the wedding of ${name}.` : `You're invited to ${name}.`;
    const keys: string[] = JSON.parse(inv.photos || '[]');
    const cover = JSON.parse(inv.style || '{}').cover?.photo;
    const shown = keys.includes(cover) ? cover : keys[0];
    const shownKey = shown || inv.logo_key; // promo pages with no photo preview with their logo
    if (shownKey) {
      image = `${url.origin}/photos/${shownKey}`;
      // A failed read only drops the size tags
      try {
        // a range past the end of a small object (a logo) can fail on R2: read it whole then
        const o = await env.PHOTOS.get(shownKey, { range: { offset: 0, length: 65536 } }).catch(() => null) ?? await env.PHOTOS.get(shownKey);
        if (o) size = imageSize(new Uint8Array(await o.arrayBuffer()));
      } catch { /* no size tags */ }
    }
  } else if (occasion) {
    const promo = inv.product_type === 'promo_page';
    title = `${name} — ${promo ? 'promo has ended' : 'celebration has passed'}`;
    description = promo ? 'This promo has ended.' : 'This celebration has already passed.';
  }

  // Only a running promo page may be found in search; invitations carry guests' names, dates and venues
  const searchable = inv?.status === 'live' && inv.product_type === 'promo_page' && promoOpen(JSON.parse(inv.details), new Date());
  const tags = [
    ...(searchable ? [] : ['<meta name="robots" content="noindex">']),
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="JLC Solutions">`,
    `<meta property="fb:app_id" content="1210210438620763">`,
    `<meta property="og:url" content="${escapeHtml(url.origin + url.pathname)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    ...(image ? [`<meta property="og:image" content="${escapeHtml(image)}">`, `<meta property="og:image:alt" content="${escapeHtml(title)}">`, `<meta name="twitter:card" content="summary_large_image">`] : []),
    ...(image && size ? [`<meta property="og:image:type" content="${size.type}">`, `<meta property="og:image:width" content="${size.width}">`, `<meta property="og:image:height" content="${size.height}">`] : []),
  ].join('\n    ');
  // Pages answers /invitation.html with a 308 to /invitation, so ask for the final path
  const asset = await env.ASSETS.fetch(new URL('/invitation', request.url));
  if (!asset.ok) return new Response('Bad gateway', { status: 502 });
  const shell = await asset.text();
  // Function replacers, so a "$&" in a name is not read as a replacement pattern
  const html = shell
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace('<!--og-tags-->', () => tags);
  return new Response(html, { status: inv ? 200 : 404, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });
};
