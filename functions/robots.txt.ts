/// <reference types="@cloudflare/workers-types" />
// /robots.txt with the sitemap on whichever host serves the site.
export const onRequestGet: PagesFunction = async ({ request }) => {
  const origin = new URL(request.url).origin;
  const txt = ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /admin', 'Disallow: /manage', 'Disallow: /checkin', 'Disallow: /order/', 'Disallow: /account', '',
    `Sitemap: ${origin}/sitemap.xml`, ''].join('\n');
  return new Response(txt, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};
