import { test } from 'node:test';
import assert from 'node:assert/strict';
import { switchTo } from '../src/invitations/studio/review.ts';
import { followCover } from '../src/invitations/studio/cover.ts';
import { serializeDraft, parseDraft } from '../src/invitations/studio/draft.ts';

const pkg = (key, kind = 'template', priceCentavos = 99900) => ({ key, name: key, priceCentavos, inclusions: [], kind });
const scheme = (name) => ({ name, primary: '#111111', accent: '#222222', background: '#ffffff', text: '#000000' });
const to = { slug: 'garden', packages: [pkg('basic'), pkg('premium'), pkg('custom', 'custom')], colorSchemes: [scheme('Sage'), scheme('Blush')] };
const COVER = { photo: 1, x: 20, y: 70, zoom: 1.5, tone: 'dark', strength: 0.5, fade: true };

test('switching keeps the package key when the new design has it, else uses its first template package', () => {
  assert.equal(switchTo(to, { packageKey: 'premium', scheme: 'Sage', style: {} }).url, '/designs/garden/customise?package=premium');
  assert.equal(switchTo(to, { packageKey: 'custom', scheme: 'Sage', style: {} }).url, '/designs/garden/customise?package=custom');
  assert.equal(switchTo(to, { packageKey: 'deluxe', scheme: 'Sage', style: {} }).url, '/designs/garden/customise?package=basic');
  assert.equal(switchTo(to, { packageKey: undefined, scheme: 'Sage', style: {} }).url, '/designs/garden/customise?package=basic');
  assert.equal(switchTo({ ...to, slug: 'a b' }, { packageKey: 'basic', scheme: '', style: {} }).url, '/designs/a%20b/customise?package=basic');
});

test('switching keeps a same-named scheme, keeps Custom with its colours, else uses the first scheme', () => {
  assert.equal(switchTo(to, { packageKey: 'basic', scheme: 'Blush', style: {} }).scheme, 'Blush');
  assert.equal(switchTo(to, { packageKey: 'basic', scheme: 'Navy', style: {} }).scheme, 'Sage');
  const colors = { primary: '#7a1f3d', accent: '#d4af37' };
  assert.equal(switchTo(to, { packageKey: 'basic', scheme: 'Custom', style: { v: 1, colors } }).scheme, 'Custom');
  assert.equal(switchTo(to, { packageKey: 'basic', scheme: 'Custom', style: {} }).scheme, 'Sage');
});

test('adding photos at the end never moves the cover, so a photo add only needs to update photos', () => {
  const style = { v: 1, font: 'modern', cover: COVER };
  assert.deepEqual(followCover(style, ['a', 'b'], ['a', 'b', 'c', 'd']), style);
});

test('the photo notice flag survives autosaves until photos are added', () => {
  const base = { slug: 'a', draft: {}, scheme: 'Sage', style: {}, email: '' };
  assert.equal(parseDraft(serializeDraft({ ...base, photos: [], hadPhotos: true }), 'a').hadPhotos, true);
  assert.equal(parseDraft(serializeDraft({ ...base, photos: [] }), 'a').hadPhotos, false);
  assert.equal(parseDraft(serializeDraft({ ...base, photos: ['p'] }), 'a').hadPhotos, true);
});

test('the draft is saved under every design visited, so Back after a switch restores the latest details', async () => {
  const { draftEntries } = await import('../src/invitations/studio/draft.ts');
  const state = { draft: { partner1: 'Latest' }, scheme: 'Sage', style: {}, email: '', photos: [] };
  const entries = draftEntries('k:', ['classic', 'garden'], state);
  assert.deepEqual(entries.map(([k]) => k), ['k:classic', 'k:garden']);
  for (const [k, raw] of entries) assert.equal(parseDraft(raw, k.slice(2)).draft.partner1, 'Latest');
});

test('forTier drops the Premium extras for Standard and leaves Premium alone', async () => {
  const { forTier } = await import('../shared/tiers.ts');
  const s = { v: 1, font: 'modern', intro: false, music: 3 };
  assert.deepEqual(forTier(s, 'standard'), { v: 1, font: 'modern' });
  assert.equal(forTier(s, 'premium'), s);
});
