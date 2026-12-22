/// <reference types="@cloudflare/workers-types" />
// /sitemap.xml: the public pages and every active design, on whichever host serves the site.
import { OCCASION_PAGES, GUIDES } from '../src/site/routes';
interface Env { DB: D1Database }

const PAGES = ['/', '/designs', ...Object.values(OCCASION_PAGES).map((o) => `/${o.path}`), '/promo-pages', '/guides', ...GUIDES.map((g) => `/guides/${g.slug}`),
  '/services', '/about', '/contact', '/reviews', '/terms', '/refund-policy', '/privacy'];

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const origin = new URL(request.url).origin;
  const { results } = await env.DB.prepare('SELECT slug FROM products_designs WHERE active = 1 ORDER BY sort_order, id').all<{ slug: string }>();
  const paths = [...PAGES, ...results.map((d) => `/designs/${encodeURIComponent(d.slug)}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    paths.map((p) => `  <url><loc>${origin}${p}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};
