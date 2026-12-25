// Promo Page owner side: orders, status, CSV, insights, the new-order email. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { insightsOf, usesSummary } from '../shared/promo-pages.ts';

const { onRequest: promo } = await bundle('functions/api/promo/[[path]].ts');
const { onRequest: invitations } = await bundle('functions/api/invitations/[[path]].ts');

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/turnstile/v0/siteverify')) return Response.json({ success: new URLSearchParams(init.body).get('response') === 'good-token' });
  throw new Error('Unexpected fetch ' + url);
};

const DAY = 86_400_000;
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const hash = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'manage-token-1';
const details = { businessName: 'Kape', headline: 'Merry Christmas', eventDate: inDays(10), cta: 'order', fulfilment: ['pickup'], askDate: false };

let db, pending;
beforeEach(() => {
  db = makeD1();
  pending = [];
  globalThis.SMTP_SENT = [];
  db.exec.exec(`INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, active, sort_order, product_type) VALUES
    (1, 'noel', 'Noel', 'noel', 49900, '[]', 1, 0, 'promo_page'), (2, 'wed', 'Wed', 'classic', 49900, '[]', 1, 0, 'wedding_invitation')`);
  const inv = db.exec.prepare(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, status, event_date, manage_token_hash, tier) VALUES (?, ?, ?, '{}', ?, 'live', ?, ?, ?)`);
  inv.run(1, 1, 'kape', JSON.stringify(details), details.eventDate, hash(TOKEN), 'premium');
  inv.run(2, 2, 'wed', JSON.stringify({}), inDays(10), hash('wed-token'), 'standard');
  db.exec.exec("INSERT INTO orders (product_id, customer_email, amount_centavos, status, reference) VALUES (1, 'boss@kape.test', 49900, 'delivered', 'JLC-AAAAAA')");
  db.exec.exec("INSERT INTO campaign_items (id, invitation_id, name, price_centavos) VALUES (7, 1, 'Latte', 10000)");
});
const call = (method, path, body, token = TOKEN, fn = promo) => fn({ request: new Request('https://shop.test' + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: token ? { 'X-Manage-Token': token } : {} }), env: { DB: db, PHOTOS: makeR2(), TURNSTILE_SECRET_KEY: 'turnstile-secret' }, waitUntil: (p) => pending.push(p) });
const enableSmtp = () => db.exec.exec("INSERT INTO smtp_settings (id, host, port, senderName, senderEmail, enabled) VALUES ('default', 'smtp.x', 587, 'JLC', 'no-reply@jlc.test', 1)");
const placeOrder = async () => (await call('POST', '/api/promo/i/kape/order', { turnstileToken: 'good-token', name: 'Ana', phone: '0917 123 4567', fulfilment: 'pickup', lines: [{ itemId: 7, qty: 2 }] }, null)).json();

test('owner order endpoints answer 404 for a wrong token and for a non-promo invitation', async () => {
  for (const [m, p, b] of [['GET', '/orders'], ['GET', '/orders.csv'], ['GET', '/insights'], ['POST', '/orders/1/status', { status: 'paid' }]]) {
    assert.equal((await call(m, '/api/promo/manage' + p, b, 'wrong')).status, 404, p);
    assert.equal((await call(m, '/api/promo/manage' + p, b, 'wed-token')).status, 404, p);
  }
});

test('orders list newest first, status changes, CSV has the header and a row', async () => {
  const a = await placeOrder();
  const b = await placeOrder();
  const { orders } = await (await call('GET', '/api/promo/manage/orders')).json();
  assert.deepEqual(orders.map((o) => o.reference), [b.reference, a.reference]);
  assert.equal(orders[0].total, 20000);
  assert.equal(orders[0].phone, '639171234567');

  assert.equal((await call('POST', `/api/promo/manage/orders/${orders[0].id}/status`, { status: 'paid' })).status, 200);
  assert.equal((await call('POST', `/api/promo/manage/orders/${orders[0].id}/status`, { status: 'bogus' })).status, 400);
  assert.equal((await call('POST', '/api/promo/manage/orders/999/status', { status: 'paid' })).status, 404);
  assert.equal((await (await call('GET', '/api/promo/manage/orders')).json()).orders[0].status, 'paid');

  const res = await call('GET', '/api/promo/manage/orders.csv');
  assert.match(res.headers.get('Content-Type'), /text\/csv/);
  const [head, row] = (await res.text()).split('\r\n');
  assert.equal(head, 'Reference,Date,Name,Phone,Items,Fulfilment,Address,Preferred date,Preferred time,Party size,Notes,Subtotal,Discount,Total,Status');
  assert.ok(row.includes(`"${b.reference}"`) && row.includes('"2 x Latte"') && row.includes('"200.00"') && row.includes('"paid"'));
});

test('insights: totals, 30 days, per-product only on Premium', async () => {
  await call('POST', '/api/promo/i/kape/tap', { itemId: 7 }, null);
  db.exec.exec(`INSERT INTO campaign_stats (invitation_id, day, item_id, views) VALUES (1, '${inDays(0)}', 0, 4)`);
  await placeOrder();
  const i = await (await call('GET', '/api/promo/manage/insights')).json();
  assert.deepEqual(i.totals, { views: 4, taps: 1, orders: 1, requested: 1, conversion: 0.25 });
  assert.equal(i.days.length, 30);
  assert.deepEqual(i.days.at(-1), { day: inDays(0), views: 4, orders: 1 });
  assert.deepEqual(i.items, [{ itemId: 7, name: 'Latte', taps: 1, qty: 2 }]);
  db.exec.exec("UPDATE invitations SET tier = 'standard' WHERE id = 1");
  assert.deepEqual((await (await call('GET', '/api/promo/manage/insights')).json()).items, []);
});

test('insightsOf: conversion is orders over views, 0 with no views, cancelled orders excluded', () => {
  const o = (status) => ({ day: '2026-12-19', status, lines: [] });
  const r = insightsOf([{ day: '2026-12-19', itemId: 0, views: 10, taps: 0 }], [o('new'), o('cancelled')], {}, false, '2026-12-19');
  assert.deepEqual([r.totals.orders, r.totals.requested, r.totals.conversion, r.items], [1, 2, 0.1, []]);
  assert.equal(insightsOf([], [o('new')], {}, false, '2026-12-19').totals.conversion, 0);
});

test('a new order emails the business once, without the manage token', async () => {
  enableSmtp();
  const o = await placeOrder();
  await Promise.all(pending);
  const s = globalThis.SMTP_SENT.join('');
  assert.equal(pending.length, 1);
  assert.ok(s.includes(`Subject: New order ${o.reference} · ₱200`));
  assert.ok(s.includes('boss@kape.test') && s.includes('2 x Latte') && s.includes('Ana') && s.includes('639171234567'));
  assert.ok(!s.includes(TOKEN) && !s.includes('/manage#'));
});

test('no email when SMTP is off, and a refused order sends none', async () => {
  await placeOrder();
  await Promise.all(pending);
  assert.equal(globalThis.SMTP_SENT.join(''), '');
  enableSmtp();
  pending = [];
  await call('POST', '/api/promo/i/kape/order', { turnstileToken: 'bad', name: 'Ana' }, null);
  assert.equal(pending.length, 0);
});

test('a wedding manage GET still returns its invitation shape', async () => {
  const res = await call('GET', '/api/invitations/manage', undefined, 'wed-token', invitations);
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.productType, 'wedding_invitation');
  assert.deepEqual(j.rsvps, []);
  assert.ok(!('items' in j));
});

test('the preferred time reaches the Orders list, the CSV and the owner email', async () => {
  enableSmtp();
  const r = await (await call('POST', '/api/promo/i/kape/order', { turnstileToken: 'good-token', name: 'Ana', phone: '0917 123 4567', fulfilment: 'pickup', time: '14:30', lines: [{ itemId: 7, qty: 1 }] }, null)).json();
  await Promise.all(pending);
  assert.equal((await (await call('GET', '/api/promo/manage/orders')).json()).orders[0].time, '14:30');
  assert.ok((await (await call('GET', '/api/promo/manage/orders.csv')).text()).includes('"14:30"'));
  assert.ok(globalThis.SMTP_SENT.join('').includes('Preferred time: 14:30'), r.reference);
});

test('the manage GET gives a promo page its purchase day, so the form can show the real end-date window', async () => {
  const g = await (await call('GET', '/api/invitations/manage', undefined, TOKEN, invitations)).json();
  assert.equal(g.purchased, inDays(0));
  assert.equal((await (await call('GET', '/api/invitations/manage', undefined, 'wed-token', invitations)).json()).purchased, undefined);
});

test('Products tab: photo slots 2-4 appear for Premium only, in the order given', async () => {
  const outfile = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/promo-manage/ProductsTab.mjs', import.meta.url));
  await build({ entryPoints: [fileURLToPath(new URL('../src/promo/ProductsTab.tsx', import.meta.url))], bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outfile, logLevel: 'warning' });
  globalThis.window ??= { location: { hostname: 'localhost' } };
  const { ExtraPhotos } = await import(pathToFileURL(outfile).href);
  const props = { photos: ['/photos/a', '/photos/b'], onAdd() {}, onChange() {} };
  const std = renderToStaticMarkup(createElement(ExtraPhotos, { ...props, premium: false }));
  assert.ok(std.includes('Premium') && !std.includes('type="file"') && !std.includes('/photos/a'));
  const pre = renderToStaticMarkup(createElement(ExtraPhotos, { ...props, premium: true }));
  assert.ok(pre.indexOf('/photos/a') < pre.indexOf('/photos/b') && pre.includes('Photo 4') && pre.includes('Remove photo 2'));
  const full = renderToStaticMarkup(createElement(ExtraPhotos, { ...props, photos: ['/photos/a', '/photos/b', '/photos/c'], premium: true }));
  assert.ok(!full.includes('type="file"'));
});

test('usesSummary counts the code\'s orders, leaving out cancelled ones', () => {
  const o = (status, promoCode = 'XMAS10') => ({ status, promoCode });
  const orders = [o('new'), o('paid'), o('cancelled'), o('new', null), o('new', 'OLD')];
  assert.equal(usesSummary({ code: 'XMAS10', maxUses: 5 }, orders), 'Promo code XMAS10: 2 of 5 used · 3 left');
  assert.equal(usesSummary({ code: 'XMAS10' }, orders), 'Promo code XMAS10: 2 used (unlimited)');
  assert.equal(usesSummary({ code: 'XMAS10', maxUses: 1 }, orders), 'Promo code XMAS10: 2 of 1 used · 0 left');
});
