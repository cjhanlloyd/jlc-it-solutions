/// <reference types="@cloudflare/workers-types" />
// Public site pages: the app shell with this page's <title>, description, canonical and og tags in the HTML,
// so search engines and link previews see them without running the app. Unknown pages answer 404.
import { escapeHtml } from '../server/email';
import { SECURITY_HEADERS } from '../server/security-headers';
import { routeFor, PAGE_META, withSearch, type Route } from '../src/site/routes';
import { occasionLabel } from '../src/invitations/occasions';

interface Env { DB: D1Database; ASSETS: Fetcher }

// Private or thin pages: served as usual but kept out of search results
const NOINDEX = new Set<Route['page']>(['order', 'track', 'manage', 'account', 'checkin', 'pass', 'customise', 'notFound']);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  // Files and the other app shells are not site pages
  if (url.pathname.includes('.') || /^\/(assets|admin|invitation)(\/|$)/.test(url.pathname)) return env.ASSETS.fetch(request);

  const r = routeFor(url.pathname, '');
  if ('redirect' in r) return Response.redirect(new URL(withSearch(r.redirect, url.search), url.origin).href, 301);
  let route = r.route;
  let { title, description } = PAGE_META[route.page];
  let image = '';
  if (route.page === 'design' || route.page === 'customise') {
    const d = await env.DB.prepare('SELECT name, product_type, description, preview_images, sample_photos FROM products_designs WHERE slug = ? AND active = 1')
      .bind(route.slug).first<{ name: string; product_type: string; description: string | null; preview_images: string | null; sample_photos: string | null }>();
    if (!d) {
      route = { page: 'notFound' };
      ({ title, description } = PAGE_META.notFound);
    } else {
      title = route.page === 'design' ? `${d.name} | JLC Solutions` : `Customise ${d.name} | JLC Solutions`;
      description = d.description?.trim() || `${occasionLabel(d.product_type)} invitation design — personalise it, scan to pay, share one link.`;
      // the preview image, else the first sample photo (what the design's card shows)
      const first = (json: string | null) => { try { const a = JSON.parse(json || '[]'); return Array.isArray(a) && typeof a[0] === 'string' ? a[0] : ''; } catch { return ''; } };
      const shot = first(d.preview_images) || first(d.sample_photos);
      if (shot) image = new URL(shot, url.origin).href;
    }
  }

  const canonical = url.origin + url.pathname;
  const tags = [
    `<meta name="description" content="${escapeHtml(description)}">`,
    ...(NOINDEX.has(route.page) ? ['<meta name="robots" content="noindex">'] : [`<link rel="canonical" href="${escapeHtml(canonical)}">`]),
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="JLC Solutions">',
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    ...(image ? [`<meta property="og:image" content="${escapeHtml(image)}">`, '<meta name="twitter:card" content="summary_large_image">'] : []),
  ].join('\n  ');

  const asset = await env.ASSETS.fetch(new URL('/', request.url));
  if (!asset.ok) return new Response('Bad gateway', { status: 502 });
  // Function replacers, so a "$&" in a design name is not read as a replacement pattern
  const html = (await asset.text())
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => tags);
  return new Response(html, {
    status: route.page === 'notFound' ? 404 : 200,
    headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
  });
};
