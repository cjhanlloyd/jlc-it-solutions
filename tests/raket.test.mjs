// Which designs a Raket buyer may pick: the listing's occasion and the package tier they paid for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { raketDesigns } from '../src/invitations/raket.ts';

const d = (slug, productType, ...tiers) => ({ slug, productType, packages: tiers.map((tier) => ({ key: tier, tier, kind: 'template' })) });
const ALL = [
  d('w-std', 'wedding_invitation', 'standard'), d('w-prem', 'wedding_invitation', 'premium'),
  d('debut-std', 'debut_invitation', 'standard'), d('b-prem', 'birthday_invitation', 'premium'),
  d('promo', 'promo_page', 'standard', 'premium'),
];
const slugs = (q) => raketDesigns(ALL, new URLSearchParams(q)).designs.map((x) => x.slug);

test('a Standard listing only offers its occasion\'s Standard designs', () => {
  assert.deepEqual(slugs('for=wedding'), ['w-std']);
  assert.deepEqual(slugs('for=promo'), ['promo']);
});
test('the Premium listing offers every Premium invitation design, never promo pages', () => {
  assert.deepEqual(slugs('tier=premium'), ['w-prem', 'b-prem']);
  assert.equal(raketDesigns(ALL, new URLSearchParams('tier=premium')).tier, 'premium');
});
test('unknown values fall back to Standard invitations', () => {
  assert.deepEqual(slugs('for=nope&tier=gold'), ['w-std', 'debut-std']);
  assert.equal(raketDesigns(ALL, new URLSearchParams('for=promo')).promo, true);
});
