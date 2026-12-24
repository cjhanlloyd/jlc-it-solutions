// Public site pages: per-page <title>/description/canonical/og tags in the HTML, real 404s, noindex on private pages, sitemap and robots. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequestGet: page } = await bundle('functions/[[path]].ts');
const { onRequestGet: sitemap } = await bundle('functions/sitemap.xml.ts');
const { onRequestGet: robots } = await bundle('functions/robots.txt.ts');
const SHELL = '<!doctype html><html><head><title>Digital Invitations | JLC Solutions</title>\n  <meta name="description" content="old" />\n</head><body></body></html>';
const SCHEME = JSON.stringify({ name: 'Blush', primary: '#b76e79', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' });

let db, fetched;
const x = (s, ...a) => db.exec.prepare(s).run(...a);
beforeEach(() => {
  db = makeD1(); fetched = [];
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type, description, preview_images)
    VALUES (1, 'garden-vows', 'Garden Vows', 'garden', 49900, '[${SCHEME}]', 1, 0, 'wedding_invitation', 'A garden wedding invitation & RSVP.', '["/media/design/a.jpg"]')`);
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type, description, preview_images)
    VALUES (2, 'old-one', 'Old One', 'classic', 49900, '[${SCHEME}]', 0, 0, 'wedding_invitation', '', '[]')`);
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type, description, preview_images)
    VALUES (3, 'sweet-18', 'Sweet 18', 'blush', 29900, '[${SCHEME}]', 1, 0, 'debut_invitation', '', '[]')`);
});
const ASSETS = { fetch: async (u) => { fetched.push(new URL(u.url ?? u).pathname); return new Response(SHELL, { headers: { 'Content-Type': 'text/html' } }); } };
const get = (path, fn = page) => fn({ request: new Request('https://site.test' + path), env: { DB: db, ASSETS }, params: {}, waitUntil() {} });
const meta = (html, attr, key) => html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)">`))?.[1];

test('a static page gets its own title, description and canonical', async () => {
  const res = await get('/promo-pages?utm_source=fb');
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /<title>Promo Pages for Small Businesses \| JLC Solutions<\/title>/);
  assert.match(meta(html, 'name', 'description'), /^A seasonal greeting page/);
  assert.match(html, /<link rel="canonical" href="https:\/\/site\.test\/promo-pages">/);
  assert.equal(meta(html, 'property', 'og:url'), 'https://site.test/promo-pages');
  assert.equal(meta(html, 'property', 'og:title'), 'Promo Pages for Small Businesses | JLC Solutions');
  assert.equal(meta(html, 'property', 'fb:app_id'), '1210210438620763');
  assert.equal((html.match(/name="description"/g) ?? []).length, 1, 'the shell description is replaced, not duplicated');
  assert.equal(meta(html, 'name', 'robots'), undefined);
});

test('a design page uses the design name, description and preview image, escaped', async () => {
  const html = await (await get('/designs/garden-vows')).text();
  assert.match(html, /<title>Garden Vows \| JLC Solutions<\/title>/);
  assert.equal(meta(html, 'name', 'description'), 'A garden wedding invitation &amp; RSVP.');
  assert.equal(meta(html, 'property', 'og:image'), 'https://site.test/media/design/a.jpg');
  assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image');
});

test('a design with no preview image uses its first sample photo', async () => {
  x(`UPDATE products_designs SET sample_photos = '["/media/design/s.jpg"]' WHERE id = 3`);
  const html = await (await get('/designs/sweet-18')).text();
  assert.equal(meta(html, 'property', 'og:image'), 'https://site.test/media/design/s.jpg');
});

test('a design with no description falls back to the occasion line', async () => {
  const html = await (await get('/designs/sweet-18')).text();
  assert.equal(meta(html, 'name', 'description'), 'Debut invitation design — personalise it, scan to pay, share one link.');
  assert.equal(meta(html, 'property', 'og:image'), 'https://site.test/og-image.png', 'no design photo: the brand image');
});

test('a promo design with no photo shares its own card when one ships, else the brand image', async () => {
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type, description, preview_images)
    VALUES (4, 'flash-sale', 'Flash Sale', 'flash', 29900, '[${SCHEME}]', 1, 0, 'promo_page', '', '[]')`);
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type, description, preview_images)
    VALUES (5, 'no-card', 'No Card', 'flash', 29900, '[${SCHEME}]', 1, 0, 'promo_page', '', '[]')`);
  const withCards = { fetch: async (u) => { const path = new URL(u.url ?? u).pathname;
    return path === '/share/promo/flash-sale.jpg' ? new Response('x', { headers: { 'Content-Type': 'image/jpeg' } }) : new Response(SHELL, { headers: { 'Content-Type': 'text/html' } }); } };
  const at = async (path) => (await page({ request: new Request('https://site.test' + path), env: { DB: db, ASSETS: withCards }, params: {}, waitUntil() {} })).text();
  assert.equal(meta(await at('/designs/flash-sale'), 'property', 'og:image'), 'https://site.test/share/promo/flash-sale.jpg');
  assert.equal(meta(await at('/designs/no-card'), 'property', 'og:image'), 'https://site.test/og-image.png', 'a missing card serves the page shell, not an image');
});

test('pages without a design photo share the brand image', async () => {
  for (const p of ['/', '/promo-pages', '/wedding-invitations']) {
    const html = await (await get(p)).text();
    assert.equal(meta(html, 'property', 'og:image'), 'https://site.test/og-image.png', p);
    assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image', p);
  }
});

test('unknown pages and inactive or missing designs answer 404 and are noindexed', async () => {
  for (const p of ['/no-such-page', '/a/b/c', '/designs/old-one', '/designs/nope', '/designs/nope/customise']) {
    const res = await get(p);
    assert.equal(res.status, 404, p);
    assert.equal(meta(await res.text(), 'name', 'robots'), 'noindex', p);
  }
});

test('private and thin pages are noindexed but still served', async () => {
  for (const p of ['/track', '/account', '/manage', '/checkin', '/order/ABC123', '/designs/garden-vows/customise']) {
    const res = await get(p);
    assert.equal(res.status, 200, p);
    assert.equal(meta(await res.text(), 'name', 'robots'), 'noindex', p);
  }
});

test('legacy /invitations links redirect permanently, keeping the query', async () => {
  const res = await get('/invitations/garden-vows?utm_source=fb');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('Location'), 'https://site.test/designs/garden-vows/customise?utm_source=fb');
});

test('the security headers are kept and the shell comes from the site root', async () => {
  const res = await get('/about');
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
  assert.match(res.headers.get('Content-Type'), /text\/html/);
  assert.deepEqual(fetched, ['/']);
});

test('files and the admin and invitation shells pass straight through', async () => {
  for (const p of ['/assets/main.js', '/gtag.js', '/admin', '/invitation']) {
    fetched = [];
    await get(p);
    assert.deepEqual(fetched, [p], p);
  }
});

test('the sitemap lists the public pages and active designs only', async () => {
  const res = await get('/sitemap.xml', sitemap);
  const xml = await res.text();
  assert.match(res.headers.get('Content-Type'), /application\/xml/);
  for (const p of ['/', '/designs', '/wedding-invitations', '/debut-invitations', '/birthday-invitations', '/promo-pages', '/guides', '/guides/debut-invitation-wording', '/guides/wedding-invitation-wording', '/services', '/about', '/contact', '/reviews', '/designs/garden-vows', '/designs/sweet-18']) {
    assert.ok(xml.includes(`<loc>https://site.test${p === '/' ? '/' : p}</loc>`), p);
  }
  assert.ok(!xml.includes('old-one'));
  assert.ok(!xml.includes('/track') && !xml.includes('customise'));
});

test('robots.txt points at the sitemap on the same host and blocks private areas', async () => {
  const txt = await (await get('/robots.txt', robots)).text();
  assert.match(txt, /^Sitemap: https:\/\/site\.test\/sitemap\.xml$/m);
  for (const p of ['/api/', '/admin', '/manage', '/checkin', '/order/', '/account']) assert.match(txt, new RegExp(`^Disallow: ${p.replace(/\//g, '\\/')}$`, 'm'), p);
});

const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('a design page carries product data with its starting price and a breadcrumb', async () => {
  const [product, crumbs] = ld(await (await get('/designs/garden-vows')).text());
  assert.equal(product['@type'], 'Product');
  assert.equal(product.name, 'Garden Vows');
  assert.deepEqual(product.image, ['https://site.test/media/design/a.jpg']);
  assert.deepEqual(product.offers, { '@type': 'Offer', price: '499.00', priceCurrency: 'PHP', availability: 'https://schema.org/InStock', url: 'https://site.test/designs/garden-vows' });
  assert.equal(crumbs['@type'], 'BreadcrumbList');
  assert.deepEqual(crumbs.itemListElement.map((i) => i.item), ['https://site.test/', 'https://site.test/designs', 'https://site.test/designs/garden-vows']);
});

test('the starting price is the cheapest template package', async () => {
  x(`UPDATE products_designs SET packages = ? WHERE id = 1`, JSON.stringify([
    { key: 'standard', name: 'Standard', priceCentavos: 39900, inclusions: [], kind: 'template' },
    { key: 'premium', name: 'Premium', priceCentavos: 69900, inclusions: [], kind: 'template' },
  ]));
  assert.equal(ld(await (await get('/designs/garden-vows')).text())[0].offers.price, '399.00');
});

test('the homepage describes the business; private and missing pages carry no structured data', async () => {
  const types = ld(await (await get('/')).text()).map((d) => d['@type']);
  assert.deepEqual(types, ['Organization', 'WebSite']);
  for (const p of ['/designs/garden-vows/customise', '/designs/nope', '/track']) assert.deepEqual(ld(await (await get(p)).text()), [], p);
});

test('structured data cannot close its script tag', async () => {
  x(`UPDATE products_designs SET name = 'Vows </script><script>alert(1)</script>' WHERE id = 1`);
  const html = await (await get('/designs/garden-vows')).text();
  assert.ok(!html.includes('</script><script>alert'));
  assert.equal(ld(html)[0].name, 'Vows </script><script>alert(1)</script>');
});

test('occasion landing pages and guides carry their own title, description and canonical', async () => {
  for (const [path, title] of [['/debut-invitations', 'Digital Debut Invitations for an 18th Birthday'], ['/guides/wedding-invitation-wording', 'Wedding Invitation Wording in English and Tagalog'], ['/guides', 'Invitation Guides and Wording Samples']]) {
    const res = await get(path);
    const html = await res.text();
    assert.equal(res.status, 200, path);
    assert.match(html, new RegExp(`<title>${title} \\| JLC Solutions</title>`), path);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://site\\.test${path}">`), path);
    assert.equal(meta(html, 'name', 'robots'), undefined, path);
  }
  assert.match(meta(await (await get('/wedding-invitations')).text(), 'name', 'description'), /GCash/);
});

test('an unknown guide is a real 404', async () => {
  const res = await get('/guides/no-such-guide');
  assert.equal(res.status, 404);
  assert.equal(meta(await res.text(), 'name', 'robots'), 'noindex');
});

test('no _routes.json exclusion hides a design page from the page function', async () => {
  const { readFileSync } = await import('node:fs');
  const { exclude } = JSON.parse(readFileSync(new URL('../public/_routes.json', import.meta.url), 'utf8'));
  // Cloudflare's "/x/*" also matches "/x" itself
  const hides = (path) => exclude.some((p) => p === path || (p.endsWith('/*') && (path === p.slice(0, -2) || path.startsWith(p.slice(0, -1)))));
  for (const slug of ['debut', 'birthday', 'wedding']) assert.equal(hides(`/designs/${slug}`), false, `/designs/${slug} is excluded`);
});
