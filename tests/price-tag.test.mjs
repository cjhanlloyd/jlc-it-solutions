// PriceTag shows the amount saved, and says it to screen readers in one sentence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { bundle } from './helpers/bundle.mjs';

const { default: PriceTag } = await bundle('src/site/PriceTag.tsx');
const text = (props) => renderToStaticMarkup(createElement(PriceTag, props)).replace(/<[^>]+>/g, '');

test('a sale shows Save and reads as one sentence', () => {
  const t = text({ price: 29900, list: 49900 });
  assert.ok(t.includes('Save ₱200'));
  assert.ok(t.includes('₱299, was ₱499, save ₱200, 40% off'));
});
test('centavos keep two decimals in the saving', () => assert.ok(text({ price: 29950, list: 49900 }).includes('Save ₱199.50')));
test('no list price means no Save', () => assert.ok(!text({ price: 29900 }).includes('Save')));
