// src/site/track.ts: sales and lead events land in the Tag Manager data layer in GA4's format.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { track } from '../src/site/track.ts';

beforeEach(() => { globalThis.window = {}; });
const design = { slug: 'garden-vows', name: 'Garden Vows', productType: 'wedding_invitation' };

test('an item event clears the last ecommerce object, then pushes the item in pesos', () => {
  track('view_item', design, 49900);
  assert.deepEqual(window.dataLayer, [
    { ecommerce: null },
    { event: 'view_item', ecommerce: { currency: 'PHP', value: 499, items: [{ item_id: 'garden-vows', item_name: 'Garden Vows', item_category: 'wedding_invitation', price: 499 }] } },
  ]);
});

test('a lead event carries no ecommerce data and keeps what is already queued', () => {
  window.dataLayer = [['consent', 'default', {}]];
  track('generate_lead');
  assert.deepEqual(window.dataLayer, [['consent', 'default', {}], { event: 'generate_lead' }]);
});
