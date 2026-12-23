// The guided flow saves a step's panels when the customer leaves it. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { saveDirty, withTimeout } from '../src/invitations/features/step-save.ts';

const OFFLINE = 'We could not reach the server. Please check your connection and try again.';

test('saveDirty saves only dirty panels and reports failures without throwing', async () => {
  const calls = [];
  const reg = new Map([
    ['attire', { label: 'Attire', dirty: true, save: async () => { calls.push('attire'); return null; } }],
    ['gifts', { label: 'Gifts', dirty: false, save: async () => { calls.push('gifts'); return null; } }],
    ['events', { label: 'Program & livestream', dirty: true, save: async () => { throw new Error('offline'); } }],
    ['gallery', { label: 'Gallery', dirty: true, save: async () => 'Nope.' }],
  ]);
  const fails = await saveDirty(reg, ['attire', 'gifts', 'events', 'gallery', 'booth']);
  assert.deepEqual(calls, ['attire']);
  assert.deepEqual(fails, [{ label: 'Program & livestream', error: OFFLINE }, { label: 'Gallery', error: 'Nope.' }]);
});

test('withTimeout gives up after the time and never throws', async () => {
  assert.equal(await withTimeout(Promise.resolve('done'), 50, 'late'), 'done');
  assert.equal(await withTimeout(new Promise(() => {}), 20, 'late'), 'late');
  assert.equal(await withTimeout(Promise.reject(new Error('offline')), 50, 'late'), 'late');
});

globalThis.window ??= { location: { hostname: 'localhost' } };
const load = async (path) => {
  const outfile = fileURLToPath(new URL(`../node_modules/.cache/jlc-tests/step-save/${path.split('/').pop()}.mjs`, import.meta.url));
  await build({ entryPoints: [fileURLToPath(new URL(`../src/invitations/features/${path}.tsx`, import.meta.url))], bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outfile, logLevel: 'warning' });
  return (await import(pathToFileURL(outfile).href)).default;
};
const details = { dressCode: '', giftsNote: '', giftQr: null, set() {}, setGiftQr() {}, save: async () => ({ kind: 'success', text: '' }) };
const props = { api: async () => {}, extras: {}, onExtras() {}, photos: [], onPhotos() {}, items: [], onItems() {}, details, opts: { primary: '#000', accent: '#000', background: '#fff', text: '#000', headline: '', kicker: '', date: '' } };
test('auto hides the Save buttons and keeps the Add buttons', async () => {
  for (const [tab, save, kept] of [['AttireTab', ['Save attire'], 'Add a colour'], ['GiftsTab', ['Save gift note', 'Save cash gifts'], 'Add gift'], ['ScheduleTab', ['Save events'], 'Add an event'], ['GalleryTab', ['Save gallery'], 'Grid'], ['BoothTab', ['Save frame'], 'Turn on']]) {
    const Tab = await load(tab);
    const manual = renderToStaticMarkup(createElement(Tab, props)), auto = renderToStaticMarkup(createElement(Tab, { ...props, auto: true }));
    for (const s of save) assert.ok(manual.includes(s) && !auto.includes(s), `${tab}: ${s}`);
    assert.ok(auto.includes(kept), `${tab}: ${kept}`);
  }
});

// Panels post the whole extras object: with a shared getter, each save in a row keeps what the earlier ones stored
test('panels saved in a row each build on the previous result through getExtras', async () => {
  let latest = {}, n = 0;
  const posted = [];
  const registry = new Map();
  const api = async (path, init) => {
    const body = JSON.parse(init.body).extras;
    posted.push(body);
    return Response.json({ extras: { ...body, ['save' + ++n]: true } });
  };
  const shared = { ...props, api, registry, getExtras: () => latest, onExtras: (e) => { latest = e; } };
  const layoutEffect = React.useLayoutEffect;
  React.useLayoutEffect = (fn) => { fn(); }; // a server render runs no effects; this registers each panel's real save
  try {
    for (const tab of ['AttireTab', 'ScheduleTab', 'GalleryTab', 'BoothTab']) renderToStaticMarkup(createElement(await load(tab), shared));
  } finally { React.useLayoutEffect = layoutEffect; }
  for (const panel of registry.values()) panel.dirty = true;
  assert.deepEqual(await saveDirty(registry, ['attire', 'events', 'gallery', 'booth']), []);
  assert.deepEqual(Object.keys(posted[3]).filter((k) => k.startsWith('save')), ['save1', 'save2', 'save3']);
});
