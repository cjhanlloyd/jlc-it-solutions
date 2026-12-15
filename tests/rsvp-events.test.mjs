// Per-event RSVP: the body, the stored value, the manage list, the CSV and the admin list. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';
import { eventOptions, currentRsvpEvents, rsvpEventsText } from '../shared/extras.ts';

const { onRequest: invitations } = await bundle('functions/api/invitations/[[path]].ts');

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) return Response.json({ success: new URLSearchParams(init.body).get('response') === 'good-token' });
  throw new Error('Unexpected fetch ' + url);
};

const hash = (s) => createHash('sha256').update(s).digest('hex');
const SCHEME = JSON.stringify({ name: 'Blush', primary: '#b76e79', accent: '#d4af37', background: '#fff8f6', text: '#3b2a2e' });
const details = { partner1: 'Maria', partner2: 'Juan', eventDate: '2027-06-12', ceremony: { name: 'St. Joseph' } };
const EV = [{ id: 'abc', label: 'Reception', date: '2027-06-12', venue: 'Hall' }, { id: 'def', label: 'After party', date: '2027-06-13', venue: 'Bar' }];

let db, r2;
beforeEach(() => {
  db = makeD1(); r2 = makeR2();
  db.exec.exec(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type)
    VALUES (1, 'classic', 'Classic', 'classic', 99900, '[${SCHEME}]', 1, 0, 'wedding_invitation');`);
  inv(1, EV); inv(2, []);
  db.exec.prepare("INSERT INTO invitation_guests (id, invitation_id, name, seats, token) VALUES (1, 1, 'Tita', 2, 'tok-tita')").run();
});
const inv = (id, events) => db.exec.prepare(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, tier, extras)
  VALUES (?, 1, ?, ?, ?, '[]', 'live', '2027-06-12', ?, 'premium', ?)`).run(id, `maria-${id}`, SCHEME, JSON.stringify(details), hash(`mt-${id}`), JSON.stringify({ events }));
const q = (s, ...a) => db.exec.prepare(s).all(...a).map((r) => ({ ...r }));
const call = (method, path, body, headers = {}) => invitations({
  request: new Request('https://shop.test' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
  env: { DB: db, PHOTOS: r2, TURNSTILE_SECRET_KEY: 'turnstile-secret' }, waitUntil() {},
});
const reply = (n, extra) => call('POST', `/api/invitations/i/maria-${n}/rsvp`, { guestName: 'Ana', attending: true, partySize: 1, message: '', turnstileToken: 'good-token', ...extra });
const stored = () => q('SELECT events FROM rsvps ORDER BY id').map((r) => r.events);

test('a Yes stores the chosen events', async () => {
  assert.equal((await reply(1, { events: ['main', 'abc'] })).status, 200);
  assert.deepEqual(stored().map((s) => JSON.parse(s)), [['main', 'abc']]);
});

test('unknown ids and an empty list on a Yes are rejected', async () => {
  for (const events of [['nope'], [], ['main', 'zzz'], 'main']) assert.equal((await reply(1, { events })).status, 400, JSON.stringify(events));
  assert.equal(stored().length, 0);
});

test('a No stores NULL, and an invitation without extra events ignores events', async () => {
  assert.equal((await reply(1, { attending: false, events: ['nope'] })).status, 200);
  assert.equal((await reply(2, { events: ['whatever'] })).status, 200);
  assert.deepEqual(stored(), [null, null]);
});

test('a personal-link guest over the seat limit still gets the seat error', async () => {
  const res = await reply(1, { partySize: 3, events: ['main'], guestToken: 'tok-tita' });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /up to 2 guests/);
  assert.equal((await reply(1, { partySize: 2, events: ['abc'], guestToken: 'tok-tita' })).status, 200);
});

test('the manage list and CSV show event names; old rows read All; removed events are left out', async () => {
  await reply(1, { events: ['main', 'abc'] });
  await reply(1, { guestName: 'Ben', events: ['def'] });
  db.exec.exec("INSERT INTO rsvps (invitation_id, guest_name, attending, party_size, kids_count, message) VALUES (1, 'Old', 1, 1, 0, '')");
  const M = { 'X-Manage-Token': 'mt-1' };
  let d = await (await call('GET', '/api/invitations/manage', undefined, M)).json();
  assert.deepEqual(d.rsvps.map((r) => r.events), [['main', 'abc'], ['def'], null]);
  let csv = await (await call('GET', '/api/invitations/manage/rsvps.csv', undefined, M)).text();
  assert.match(csv.split('\r\n')[0], /^Name,Attending,Party size,Events,Message,Submitted$/);
  assert.match(csv, /"Ana","Yes","1","Wedding, Reception"/);
  assert.match(csv, /"Old","Yes","1","All"/);
  // Remove "def" from the invitation: Ben's reply no longer names it
  db.exec.prepare('UPDATE invitations SET extras = ? WHERE id = 1').run(JSON.stringify({ events: [EV[0]] }));
  d = await (await call('GET', '/api/invitations/manage', undefined, M)).json();
  assert.deepEqual(d.rsvps.map((r) => r.events), [['main', 'abc'], [], null]);
  csv = await (await call('GET', '/api/invitations/manage/rsvps.csv', undefined, M)).text();
  assert.match(csv, /"Ben","Yes","1","",/);
  // A removed event id is also rejected on submit
  assert.equal((await reply(1, { events: ['def'] })).status, 400);
});

test('an invitation with no extra events exports exactly as before', async () => {
  await reply(2, {});
  const csv = await (await call('GET', '/api/invitations/manage/rsvps.csv', undefined, { 'X-Manage-Token': 'mt-2' })).text();
  assert.equal(csv.split('\r\n')[0], 'Name,Attending,Party size,Message,Submitted');
  const d = await (await call('GET', '/api/invitations/manage', undefined, { 'X-Manage-Token': 'mt-2' })).json();
  assert.deepEqual(d.eventOptions, []);
});

test('the guest API returns a personal-link guest\'s earlier choice', async () => {
  await reply(1, { partySize: 1, events: ['abc'], guestToken: 'tok-tita' });
  const d = await (await call('GET', '/api/invitations/i/maria-1?g=tok-tita')).json();
  assert.deepEqual(d.guest.rsvp.events, ['abc']);
});

test('helpers: null is All, removed ids drop out', () => {
  const o = eventOptions(EV, 'Wedding');
  assert.equal(rsvpEventsText(currentRsvpEvents(null, o), o), 'All');
  assert.equal(rsvpEventsText(currentRsvpEvents('["main","gone"]', o), o), 'Wedding');
  assert.deepEqual(currentRsvpEvents('["abc"]', []), null);
});

test('headcount per event: sums people, NULL counts for every event, kids kept apart', async () => {
  const { eventHeadcounts } = await import('../shared/extras.ts');
  const o = eventOptions(EV, 'Wedding');
  const rs = [
    { attending: true, partySize: 4, kidsCount: 1, events: ['abc'] },
    { attending: true, partySize: 2, kidsCount: 0, events: null },
    { attending: false, partySize: 1, kidsCount: 0, events: null },
  ];
  const h = Object.fromEntries(eventHeadcounts(rs, o).map((e) => [e.id, e]));
  assert.deepEqual([h.abc.adults, h.abc.kids, h.main.adults, h.main.kids, h.def.adults], [6, 1, 2, 0, 2]);
});
