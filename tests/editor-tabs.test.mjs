// The one editor's tab list and where a checkout refusal sends the customer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { editorTabs, firstUnsaved, goneError, LIVE_MSG, refusalTab, standardExtras } from '../src/invitations/editor/tabs.ts';

test('an invitation has every tab in order, Premium ones marked, on Standard too', () => {
  const tabs = editorTabs({ productType: 'wedding_invitation', tier: 'standard', stage: 'draft', lock: 'none' });
  assert.deepEqual(tabs.map((t) => t.id), ['details', 'design', 'photos', 'attire', 'gifts', 'events', 'gallery', 'music', 'guest-photos', 'booth', 'checkin']);
  assert.deepEqual(tabs.filter((t) => t.premium).map((t) => t.id), ['music', 'guest-photos', 'booth', 'checkin']);
  assert.ok(tabs.every((t) => !t.locked));
  assert.equal(tabs.find((t) => t.id === 'photos').label, 'Photos & cover');
});

test('a promo page has its own four tabs', () => {
  const tabs = editorTabs({ productType: 'promo_page', tier: 'premium', stage: 'live', lock: 'names' });
  assert.deepEqual(tabs.map((t) => [t.id, t.label]), [['details', 'Details'], ['design', 'Design'], ['photos', 'Photos & logo'], ['products', 'Products']]);
  assert.ok(tabs.every((t) => !t.premium && !t.locked));
});

test('a custom order with the designer locks every tab', () => {
  const tabs = editorTabs({ productType: 'debut_invitation', tier: 'premium', stage: 'pending', lock: 'all' });
  assert.ok(tabs.length > 0 && tabs.every((t) => t.locked));
});

test('a checkout refusal opens the named tab; guest photo errors open Guest photos', () => {
  assert.equal(refusalTab('events', 'Event 1 needs a date.'), 'events');
  assert.equal(refusalTab('photos', 'Too many photos (max 6).'), 'photos');
  assert.equal(refusalTab('photos', 'Guest photos are a Premium feature.'), 'guest-photos');
  assert.equal(refusalTab('products', 'Too many products (max 12).'), 'products');
  assert.equal(refusalTab('nonsense', 'x'), 'details');
  assert.equal(refusalTab(undefined, 'x'), null);
});

test('the first tab, in tab order, with unsaved changes', () => {
  const tabs = editorTabs({ productType: 'wedding_invitation', tier: 'premium', stage: 'draft', lock: 'none' });
  assert.equal(firstUnsaved(tabs, {}), null);
  assert.equal(firstUnsaved(tabs, { gifts: false, booth: true, attire: true })?.label, 'Attire');
  assert.equal(firstUnsaved(tabs, { events: true })?.id, 'events');
});

test('a 404 while ordered means the invitation went live (its token was replaced); otherwise the link is gone', () => {
  assert.equal(goneError('pending'), LIVE_MSG);
  assert.equal(LIVE_MSG, 'Your invitation is live — open it from the link in your email.');
  assert.equal(goneError('draft'), 'This link no longer works. Reload the page to see why.');
  assert.equal(goneError('live'), 'This link no longer works. Reload the page to see why.');
});

test('a Standard draft keeps every extra but the Premium ones; nothing to clean gives null', () => {
  assert.deepEqual(standardExtras({ attire: { motif: 'Garden' }, booth: { enabled: true }, checkin: {}, guestPhotos: { enabled: false } }), { attire: { motif: 'Garden' } });
  assert.equal(standardExtras({ attire: { motif: 'Garden' } }), null);
  assert.equal(standardExtras({}), null);
});
