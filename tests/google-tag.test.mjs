// public/gtag.js: consent defaults to denied, follows a stored choice, and the tag never loads on private-code pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { SECURITY_HEADERS } from '../server/security-headers.ts';

const src = readFileSync(new URL('../public/gtag.js', import.meta.url), 'utf8');

// fire: window events to dispatch after the script runs ('load' also runs the timer it sets)
function run(pathname, stored, fire = ['load']) {
  const added = [];
  const listeners = {};
  const timers = [];
  const window = {
    location: { pathname },
    localStorage: { getItem: () => stored },
    document: { createElement: () => ({}), head: { appendChild: (el) => added.push(el.src) } },
    addEventListener: (e, fn) => (listeners[e] ??= []).push(fn),
    removeEventListener: (e, fn) => { listeners[e] = (listeners[e] ?? []).filter((f) => f !== fn); },
  };
  vm.runInNewContext(src, { window, Date, setTimeout: (fn) => timers.push(fn) });
  for (const e of fire) for (const fn of listeners[e] ?? []) fn();
  timers.forEach((fn) => fn());
  const consent = window.dataLayer.find((a) => a[0] === 'consent')[2];
  return { added, consent };
}

test('no stored choice: analytics denied, tag loaded on public pages', () => {
  const r = run('/designs', null);
  assert.equal(r.consent.analytics_storage, 'denied');
  assert.equal(r.consent.ad_storage, 'denied');
  assert.deepEqual(r.added, ['https://www.googletagmanager.com/gtm.js?id=GTM-5NWDCP52']);
});

test('the tag waits for an interaction or the page load, and loads once', () => {
  assert.deepEqual(run('/designs', null, []).added, []);
  assert.deepEqual(run('/designs', null, ['scroll']).added, ['https://www.googletagmanager.com/gtm.js?id=GTM-5NWDCP52']);
  assert.equal(run('/designs', null, ['pointerdown', 'keydown', 'load']).added.length, 1);
});

test('stored consent grants analytics only', () => {
  const r = run('/', 'granted');
  assert.equal(r.consent.analytics_storage, 'granted');
  assert.equal(r.consent.ad_user_data, 'denied');
});

test('private-code pages never load the tag', () => {
  for (const p of ['/checkin', '/c/abc123', '/manage', '/order/JLC-ABC123']) assert.deepEqual(run(p, 'granted').added, [], p);
});

test('the CSP allows Google Tag Manager and analytics endpoints', () => {
  const csp = SECURITY_HEADERS['Content-Security-Policy'];
  assert.match(csp, /script-src [^;]*https:\/\/www\.googletagmanager\.com/);
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
});
