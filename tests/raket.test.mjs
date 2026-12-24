// /raket?t=<template>: the website design that matches the Canva template a Raket.ph buyer has, then its siblings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { raketPick } from '../src/invitations/raket.ts';

const d = (slug, productType) => ({ slug, productType });
const ALL = [d('wedding', 'wedding_invitation'), d('filipiniana-wedding', 'wedding_invitation'), d('debut', 'debut_invitation'),
  d('birthday', 'birthday_invitation'), d('menu-drop', 'promo_page'), d('flash-sale', 'promo_page')];
const pick = (t) => { const r = raketPick(ALL, t); return [r.match?.slug ?? null, r.more.map((x) => x.slug), r.promo]; };

test('each template leads with its matching design, then the rest of that occasion', () => {
  assert.deepEqual(pick('wedding-filipiniana'), ['filipiniana-wedding', ['wedding'], false]);
  assert.deepEqual(pick('debut'), ['debut', [], false]);
  assert.deepEqual(pick('kids-birthday'), ['birthday', [], false]);
});
test('the business pack offers promo pages', () => {
  assert.deepEqual(pick('business-pack'), [null, ['menu-drop', 'flash-sale'], true]);
});
test('an unknown or missing template shows every invitation design', () => {
  assert.deepEqual(pick('nope'), [null, ['wedding', 'filipiniana-wedding', 'debut', 'birthday'], false]);
  assert.deepEqual(pick(null), [null, ['wedding', 'filipiniana-wedding', 'debut', 'birthday'], false]);
});
