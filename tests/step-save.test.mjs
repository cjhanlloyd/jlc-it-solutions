// The guided flow saves a step's panels when the customer leaves it. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { saveDirty } from '../src/invitations/features/step-save.ts';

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

// Panels post the whole extras object, so the next one must have re-rendered with the last one's result first
test('saveDirty lets the previous save re-render before calling the next panel', async () => {
  const seen = [];
  const reg = new Map();
  const gallery = (extras) => ({ label: 'Gallery', dirty: true, save: async () => { seen.push(extras); return null; } });
  reg.set('gallery', gallery('stale'));
  reg.set('attire', { label: 'Attire', dirty: true, save: async () => {
    const { port1, port2 } = new MessageChannel(); // how React schedules the render after a save
    port1.onmessage = () => { reg.set('gallery', gallery('fresh')); port1.close(); };
    port2.postMessage(null);
    return null;
  } });
  await saveDirty(reg, ['attire', 'gallery']);
  assert.deepEqual(seen, ['fresh']);
});

test('auto hides the Save buttons and keeps the Add buttons', async () => {
  globalThis.window ??= { location: { hostname: 'localhost' } };
  const load = async (path) => {
    const outfile = fileURLToPath(new URL(`../node_modules/.cache/jlc-tests/step-save/${path.split('/').pop()}.mjs`, import.meta.url));
    await build({ entryPoints: [fileURLToPath(new URL(`../src/invitations/features/${path}.tsx`, import.meta.url))], bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outfile, logLevel: 'warning' });
    return (await import(pathToFileURL(outfile).href)).default;
  };
  const details = { dressCode: '', giftsNote: '', giftQr: null, set() {}, setGiftQr() {}, save: async () => ({ kind: 'success', text: '' }) };
  const props = { api: async () => {}, extras: {}, onExtras() {}, photos: [], onPhotos() {}, items: [], onItems() {}, details, opts: { primary: '#000', accent: '#000', background: '#fff', text: '#000', headline: '', kicker: '', date: '' } };
  for (const [tab, save, kept] of [['AttireTab', ['Save attire'], 'Add a colour'], ['GiftsTab', ['Save gift note', 'Save cash gifts'], 'Add gift'], ['ScheduleTab', ['Save events'], 'Add an event'], ['GalleryTab', ['Save gallery'], 'Grid'], ['BoothTab', ['Save frame'], 'Turn on']]) {
    const Tab = await load(tab);
    const manual = renderToStaticMarkup(createElement(Tab, props)), auto = renderToStaticMarkup(createElement(Tab, { ...props, auto: true }));
    for (const s of save) assert.ok(manual.includes(s) && !auto.includes(s), `${tab}: ${s}`);
    assert.ok(auto.includes(kept), `${tab}: ${kept}`);
  }
});
