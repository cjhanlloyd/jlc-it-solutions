// Starting a saved draft from the editor: POST /api/invitations/draft. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequest } = await bundle('functions/api/invitations/[[path]].ts');
const { legacySeed } = await bundle('src/invitations/studio/draft.ts');

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) return Response.json({ success: new URLSearchParams(init.body).get('response') === 'good-token' });
  throw new Error('Unexpected fetch ' + url);
};

const hash = (s) => createHash('sha256').update(s).digest('hex');
const SCHEMES = JSON.stringify([{ name: 'Blush', primary: '#b76e79', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' }]);
const PACKAGES = JSON.stringify([
  { key: 'standard', name: 'Standard', priceCentavos: 99900, inclusions: [], kind: 'template' },
  { key: 'premium', name: 'Premium', priceCentavos: 199900, inclusions: [], kind: 'template', tier: 'premium' },
  { key: 'custom', name: 'Custom', priceCentavos: 499900, inclusions: [], kind: 'custom' },
]);
const PNG = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
const details = { partner1: 'Maria', partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } };

let db, r2;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  const add = db.exec.prepare(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, packages, color_schemes, active, sort_order, product_type)
    VALUES (?, ?, 'X', 'classic', 99900, ?, ?, ?, 0, 'wedding_invitation')`);
  add.run(1, 'classic', PACKAGES, SCHEMES, 1);
  add.run(2, 'hidden', PACKAGES, SCHEMES, 0);
});

const post = (body) => onRequest({
  request: new Request('https://shop.test/api/invitations/draft', { method: 'POST', body: JSON.stringify(body) }),
  env: { DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 's' }, waitUntil() {},
});
const start = (extra = {}) => post({ designSlug: 'classic', turnstileToken: 'good-token', ...extra });
const rows = () => db.exec.prepare('SELECT * FROM invitations').all();
const nothingLeft = () => assert.deepEqual([rows().length, r2.map.size], [0, 0]);

test('a bad anti-spam token or an inactive design creates nothing', async () => {
  assert.equal((await start({ turnstileToken: 'bad' })).status, 400);
  assert.equal((await start({ designSlug: 'hidden' })).status, 400);
  nothingLeft();
});

test('an empty draft takes the first colour scheme and a placeholder slug', async () => {
  const res = await start({ priceCentavos: 1, price: 1 });
  assert.equal(res.status, 201);
  const { token, slug } = await res.json();
  const [row] = rows();
  assert.deepEqual([row.status, row.manage_token_hash, row.tier, row.package_key, row.event_date, row.details, row.photos, row.style, row.slug],
    ['draft', hash(token), 'standard', 'standard', '', '{}', '[]', '{}', slug]);
  assert.equal(JSON.parse(row.color_scheme).name, 'Blush');
  assert.match(slug, /^draft-[a-z0-9]{6}$/);
  assert.ok(!Number.isNaN(Date.parse(row.updated_at)));
});

test('the seed is stored: photos in R2, cover by key, past dates kept', async () => {
  const res = await start({ packageKey: 'premium', seed: {
    draftForm: { step: 2 }, details: { ...details, eventDate: '2020-01-01' }, photos: [PNG, PNG], giftQr: PNG,
    style: { cover: { photo: 1, x: 50, y: 50, zoom: 1, tone: 'dark', strength: 0.3, fade: true } }, extras: { booth: {} },
  } });
  assert.equal(res.status, 201);
  const [row] = rows();
  assert.equal(row.tier, 'premium');
  assert.match(row.slug, /^maria-and-juan-/);
  assert.equal(row.event_date, '2020-01-01');
  assert.deepEqual(JSON.parse(row.draft_form), { step: 2 });
  assert.deepEqual(JSON.parse(row.photos), [`inv/${row.id}/0.png`, `inv/${row.id}/1.png`]);
  assert.equal(JSON.parse(row.style).cover.photo, `inv/${row.id}/1.png`);
  assert.equal(row.gift_qr, `inv/${row.id}/gift.png`);
  assert.equal(r2.map.size, 3);
});

test('incomplete details are stored empty, not refused', async () => {
  assert.equal((await start({ seed: { details: { partner1: 'Maria' } } })).status, 201);
  assert.deepEqual([rows()[0].details, rows()[0].event_date], ['{}', '']);
});

test('designer notes are kept for a custom package', async () => {
  assert.equal((await start({ packageKey: 'custom', seed: { designerNotes: ' Gold, please ' } })).status, 201);
  assert.equal(rows()[0].designer_notes, 'Gold, please');
});

test('an invalid seed field is refused and leaves nothing behind', async () => {
  for (const seed of [
    'nope', { draftForm: [1] }, { draftForm: { a: 'x'.repeat(33000) } }, { photos: 'x' }, { photos: [PNG, 'x'] }, { photos: Array(50).fill(PNG) },
    { giftQr: 'x' }, { logo: PNG }, { extras: { booth: {} } }, { style: { font: 'nope' } }, { colorScheme: 'Nope' }, { designerNotes: 'for a custom package only' },
  ]) {
    const res = await start({ seed });
    assert.equal(res.status, 400, JSON.stringify(seed).slice(0, 60));
    assert.ok((await res.json()).error);
  }
  nothingLeft();
});

test('a failed upload removes the row and the photos already stored', async (t) => {
  t.mock.method(console, 'error', () => {});
  const put = r2.put;
  r2.put = async (key, ...a) => { if (key.endsWith('/1.png')) throw new Error('R2 down'); return put(key, ...a); };
  assert.equal((await start({ seed: { photos: [PNG, PNG] } })).status, 500);
  nothingLeft();
});

test('the old customiser work, as the editor seeds it, is accepted', async () => {
  const cover = { photo: 0, x: 50, y: 40, zoom: 1, tone: 'dark', strength: 0.35, fade: false };
  const old = { draftForm: { partner1: 'Maria' }, scheme: 'Blush', style: { v: 1, font: 'modern', intro: false }, attire: { motif: 'Garden', palette: [], notes: '' }, gallery: 'masonry', photos: [PNG], giftQr: PNG, logo: null, cover };
  const { seed } = legacySeed(old, { toDraft: (d) => d, check: () => ({ ok: false }) }, 'standard', 0);
  assert.equal((await start({ seed })).status, 201);
  const [row] = rows();
  assert.deepEqual([JSON.parse(row.photos).length, JSON.parse(row.extras).gallery.layout, JSON.parse(row.style).font], [1, 'masonry', 'modern']);
});

test("a Premium draft starts with the design's active default track unless the seed carries a style", async () => {
  db.exec.prepare("INSERT INTO music_tracks (id, title, credit, r2_key, active) VALUES (5, 'Canon', '', 'media/music/a.mp3', 1), (6, 'Old', '', 'media/music/b.mp3', 0)").run();
  db.exec.prepare('UPDATE products_designs SET default_music = 5 WHERE id = 1').run();
  assert.equal((await start({ packageKey: 'premium' })).status, 201);
  assert.equal((await start({ packageKey: 'premium', seed: { style: {} } })).status, 201);
  assert.equal((await start({ packageKey: 'standard' })).status, 201);
  db.exec.prepare('UPDATE products_designs SET default_music = 6 WHERE id = 1').run();
  assert.equal((await start({ packageKey: 'premium' })).status, 201);
  assert.deepEqual(rows().map((r) => JSON.parse(r.style).music), [5, undefined, undefined, undefined]);
});
