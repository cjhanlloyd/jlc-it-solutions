// /i/<slug> link-preview tags state the cover image's type and size. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequestGet: page } = await bundle('functions/i/[slug].ts');
const SCHEME = JSON.stringify({ name: 'Blush', primary: '#b76e79', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' });
const SHELL = '<!doctype html><html><head><title>x</title><!--og-tags--></head><body></body></html>';
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x05, 0x7a, 0x04, 0x62, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 0, 0, 0, 0, 200, 8, 6]);

let db, r2;
const x = (s, ...a) => db.exec.prepare(s).run(...a);
beforeEach(() => {
  db = makeD1(); r2 = makeR2();
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type) VALUES (1, 'classic', 'Classic', 'classic', 99900, '[${SCHEME}]', 1, 0, 'wedding_invitation')`);
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type) VALUES (2, 'promo', 'Promo', 'classic', 99900, '[${SCHEME}]', 1, 0, 'promo_page')`);
  x(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, extras, logo_key)
    VALUES (1, 1, 'wed', ?, '{"partner1":"Maria","partner2":"Juan","eventDate":"2099-06-12"}', '["inv/1/0.jpg"]', 'live', '2099-06-12', 'h1', 'premium', '{}', NULL)`, SCHEME);
  x(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, extras, logo_key)
    VALUES (2, 2, 'shop', ?, '{"businessName":"Tita Cakes","eventDate":"2099-06-12"}', '[]', 'live', '2099-06-12', 'h2', 'standard', '{}', 'inv/2/logo.png')`, SCHEME);
});
const view = async (slug) => (await page({ request: new Request('https://shop.test/i/' + slug), env: { DB: db, PHOTOS: r2, ASSETS: { fetch: async () => new Response(SHELL) } }, params: { slug }, waitUntil() {} })).text();
const og = (html, p) => html.match(new RegExp(`<meta property="og:${p}" content="([^"]*)">`))?.[1];

test('a stored JPEG cover gets type, width and height tags', async () => {
  await r2.put('inv/1/0.jpg', JPEG);
  const html = await view('wed');
  assert.equal(og(html, 'image:type'), 'image/jpeg');
  assert.equal(og(html, 'image:width'), '1122');
  assert.equal(og(html, 'image:height'), '1402');
});

test('a logo-only promo page states the PNG logo size', async () => {
  await r2.put('inv/2/logo.png', PNG);
  const html = await view('shop');
  assert.equal(og(html, 'image'), 'https://shop.test/photos/inv/2/logo.png');
  assert.equal(og(html, 'image:type'), 'image/png');
  assert.equal(og(html, 'image:width'), '256');
  assert.equal(og(html, 'image:height'), '200');
});

test('a missing or unreadable object keeps og:image and drops the size tags', async () => {
  let html = await view('wed');
  assert.ok(og(html, 'image'));
  assert.equal(og(html, 'image:width'), undefined);
  await r2.put('inv/1/0.jpg', 'not an image');
  html = await view('wed');
  assert.ok(og(html, 'image'));
  assert.equal(og(html, 'image:type'), undefined);
  assert.equal(og(html, 'image:height'), undefined);
});

test('a ranged read that throws or returns null still gets the size tags from a plain read', async () => {
  await r2.put('inv/2/logo.png', PNG);
  for (const bad of [() => { throw new Error('range past end'); }, () => null]) {
    const real = r2.get.bind(r2);
    const fake = { ...r2, get: async (k, o) => (o ? bad() : real(k)) };
    const html = (await page({ request: new Request('https://shop.test/i/shop'), env: { DB: db, PHOTOS: fake, ASSETS: { fetch: async () => new Response(SHELL) } }, params: { slug: 'shop' }, waitUntil() {} })).text();
    const t = await html;
    assert.equal(og(t, 'image:width'), '256');
  }
});

test('share previews carry the page URL, site name and a large-image card', async () => {
  await r2.put('inv/1/0.jpg', JPEG);
  const html = await (await page({ request: new Request('https://shop.test/i/wed?fbclid=abc'), env: { DB: db, PHOTOS: r2, ASSETS: { fetch: async () => new Response(SHELL) } }, params: { slug: 'wed' } })).text();
  assert.equal(og(html, 'url'), 'https://shop.test/i/wed');
  assert.equal(og(html, 'site_name'), 'JLC Solutions');
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
});

// Facebook/Messenger check an image with HEAD before fetching it: HEAD must answer as the image, not the site's HTML
const { onRequestHead: photoHead } = await bundle('functions/photos/[[key]].ts');
const { onRequestHead: mediaHead } = await bundle('functions/media/[[key]].ts');
test('HEAD on a cover photo answers 200 image/jpeg with no body; an unlisted key is 404', async () => {
  await r2.put('inv/1/0.jpg', JPEG, { httpMetadata: { contentType: 'image/jpeg' } });
  const env = { DB: db, PHOTOS: r2 };
  const res = await photoHead({ request: new Request('https://shop.test/photos/inv/1/0.jpg', { method: 'HEAD' }), env });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'image/jpeg');
  assert.equal(res.body, null);
  assert.equal((await photoHead({ request: new Request('https://shop.test/photos/inv/1/9.jpg', { method: 'HEAD' }), env })).status, 404);
  await r2.put('media/designs/1700000000000-abcdefgh.jpg', JPEG, { httpMetadata: { contentType: 'image/jpeg' } });
  const m = await mediaHead({ request: new Request('https://shop.test/media/designs/1700000000000-abcdefgh.jpg', { method: 'HEAD' }), env });
  assert.equal(m.status, 200);
  assert.equal(m.body, null);
});

test('invitations and ended promos are kept out of search; a running promo is not', async () => {
  const noindex = (html) => html.includes('<meta name="robots" content="noindex">');
  assert.ok(noindex(await view('wed')));
  assert.ok(!noindex(await view('shop')));
  x(`UPDATE invitations SET details = '{"businessName":"Tita Cakes","eventDate":"2000-01-01"}' WHERE id = 2`);
  assert.ok(noindex(await view('shop')));
  assert.ok(noindex(await view('nope')));
});
