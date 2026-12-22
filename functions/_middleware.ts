/// <reference types="@cloudflare/workers-types" />
// One address for search engines and shared links: page visits to the old pages.dev address move to the main domain.
// API calls stay put, so payment webhooks and pages already open keep working; preview deployments are untouched.
const OLD = 'jlc-it-solutions.pages.dev';
const MAIN = 'jlcitsolutions.com';

export const onRequest: PagesFunction = async ({ request, next }) => {
  const url = new URL(request.url);
  if (url.hostname === OLD && (request.method === 'GET' || request.method === 'HEAD') && !url.pathname.startsWith('/api/')) {
    url.hostname = MAIN;
    return Response.redirect(url.href, 301);
  }
  return next();
};
