// Extra events and the livestream link: validation, saving on any tier, the guest API, and the guest page sections. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { validateExtras, livestreamUrlError } = await bundle('shared/extras.ts');
const { onRequest: invitations } = await bundle('functions/api/invitations/[[path]].ts');

const EV = { id: 'civil1', label: 'Civil wedding', date: '2099-02-13', time: '09:00', venue: 'City Hall', address: 'Rizal Ave', mapUrl: 'https://maps.example.com/x' };
const LIVE = { url: 'https://youtu.be/abc', note: 'Opens 30 minutes early' };
const ok = (x, t = 'standard') => { const r = validateExtras(x, t); assert.ok(r.extras, JSON.stringify(r)); return r.extras; };
const bad = (x) => assert.ok(validateExtras(x, 'standard').error);

test('valid events and livestream round-trip', () => {
  assert.deepEqual(ok({ events: [EV, { id: 'party', label: 'After-party', date: '2099-02-14', venue: 'Bar' }], livestream: LIVE }).events.length, 2);
  assert.deepEqual(ok({ events: [EV], livestream: LIVE }), { events: [EV], livestream: LIVE });
});

test('bad events are rejected', () => {
  const ev = (o) => ({ events: [{ ...EV, ...o }] });
  bad({ events: Array.from({ length: 5 }, (_, i) => ({ ...EV, id: 'e' + i })) });
  ok({ events: Array.from({ length: 4 }, (_, i) => ({ ...EV, id: 'e' + i })) });
  bad({ events: [EV, EV] });
  bad(ev({ id: 'main' })); bad(ev({ id: 'Bad Id' })); bad(ev({ id: 'x'.repeat(13) }));
  bad(ev({ date: '14/02/2099' })); bad(ev({ time: '25:00' })); bad(ev({ label: '' })); bad(ev({ venue: '' }));
  bad(ev({ mapUrl: 'javascript:alert(1)' })); bad(ev({ address: 'a'.repeat(201) })); bad(ev({ extra: 1 }));
});

test('livestream links must be https on YouTube, Facebook or Zoom', () => {
  for (const u of ['https://youtu.be/abc', 'https://www.youtube.com/watch?v=1', 'https://fb.watch/x', 'https://us02web.zoom.us/j/1', 'https://zoom.us/j/1', 'https://web.facebook.com/x/videos/1', 'https://business.facebook.com/x/live']) assert.equal(livestreamUrlError(u), null, u);
  for (const u of ['javascript:alert(1)', 'http://youtube.com/x', 'https://evil.com/youtube.com', 'https://youtube.com.evil.com/x', 'https://notzoom.us/j/1', 'https://notfacebook.com/x', 'https://facebook.com.evil.com/x', 'https://youtube.com@evil.com/x', 5]) assert.ok(livestreamUrlError(u), String(u));
  bad({ livestream: { url: 'https://youtu.be/a', note: 'n'.repeat(121) } });
});

const hash = (s) => createHash('sha256').update(s).digest('hex');
const SCHEME = JSON.stringify({ name: 'Blush', primary: '#b76e79', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' });
let db;
beforeEach(() => {
  db = makeD1();
  const x = (s, ...a) => db.exec.prepare(s).run(...a);
  x(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type) VALUES (1, 'classic', 'Classic', 'classic', 99900, '[${SCHEME}]', 1, 0, 'wedding_invitation')`);
  x(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, extras)
    VALUES (1, 1, 's-1', ?, '{"partner1":"Maria","partner2":"Juan","eventDate":"2099-06-12"}', '[]', 'live', '2099-06-12', ?, 'standard', '{}')`, SCHEME, hash('mt-1'));
});
const call = (method, path, body, headers = {}) => invitations({
  request: new Request('https://shop.test' + path, { method, headers: { 'CF-Connecting-IP': '1.2.3.4', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }),
  env: { DB: db, PHOTOS: makeR2() }, waitUntil() {},
});

test('a Standard invitation saves both, and guests get them', async () => {
  const res = await call('POST', '/api/invitations/manage/extras', { extras: { events: [EV], livestream: LIVE } }, { 'X-Manage-Token': 'mt-1' });
  assert.equal(res.status, 200);
  const g = await (await call('GET', '/api/invitations/i/s-1')).json();
  assert.deepEqual(g.extras.events, [EV]);
  assert.deepEqual(g.extras.livestream, LIVE);
  const refused = await call('POST', '/api/invitations/manage/extras', { extras: { livestream: { url: 'https://evil.com/youtube.com' } } }, { 'X-Manage-Token': 'mt-1' });
  assert.equal(refused.status, 400);
});

const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/extras-events', import.meta.url));
await build({ entryPoints: [fileURLToPath(new URL('../src/invitations/layouts/Classic.tsx', import.meta.url))], bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir, outExtension: { '.js': '.mjs' }, logLevel: 'warning' });
const Classic = (await import(pathToFileURL(`${outdir}/Classic.mjs`).href)).default;
const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
const BASE = { partner1: 'Maria', partner2: 'Juan', eventDate: '2099-02-14', eventTime: '15:30', ceremony: { name: 'San Agustin', address: 'x', mapUrl: '' }, schedule: [] };
const render = (events) => renderToStaticMarkup(createElement(Classic, { details: BASE, scheme, photos: [], style: {}, events }));

test('the guest page lists other events and the livestream link', () => {
  const html = render({ extraEvents: [EV], livestream: LIVE });
  for (const s of ['>Other events<', 'Civil wedding', 'February 13, 2099', '9:00 AM', 'City Hall', 'href="https://maps.example.com/x"', 'Watch the livestream', 'href="https://youtu.be/abc"', 'Opens 30 minutes early', 'February 14, 2099, 3:30 PM Philippine time']) assert.ok(html.includes(s), s);
  assert.match(html, /<a href="https:\/\/youtu\.be\/abc"[^>]*target="_blank"[^>]*rel="noopener noreferrer"|<a href="https:\/\/youtu\.be\/abc"[^>]*rel="noopener noreferrer"[^>]*target="_blank"/);
  assert.doesNotMatch(render({}), /Other events|livestream/i);
  assert.ok(renderToStaticMarkup(createElement(Classic, { details: { ...BASE, eventTime: '' }, scheme, photos: [], style: {}, events: { livestream: LIVE } })).includes('February 14, 2099<'));
});
