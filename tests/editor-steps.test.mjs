// The guided flow: which steps and tabs a customer sees, and which required fields are still blank.
import test from 'node:test';
import assert from 'node:assert/strict';
import { editorSteps, missingRequired, stepOneMissing, EXTRA_INFO } from '../src/invitations/editor/steps.ts';

test('a Standard wedding draft has 5 steps and no Premium extras', () => {
  const s = editorSteps({ productType: 'wedding_invitation', tier: 'standard', stage: 'draft', sellsPremium: false });
  assert.deepEqual(s.map((x) => x.title), ['Your details', 'Look & photos', 'Extras (optional)', 'Review', 'Checkout']);
  assert.deepEqual(s[0].tabs, ['details']);
  assert.deepEqual(s[1].tabs, ['design', 'photos']);
  assert.deepEqual(s[2].tabs, ['attire', 'gifts', 'events', 'gallery']);
});

test('Premium extras show on Premium, and on Standard only when the design sells Premium', () => {
  const all = ['attire', 'gifts', 'events', 'gallery', 'music', 'guest-photos', 'booth', 'checkin'];
  const p = editorSteps({ productType: 'wedding_invitation', tier: 'premium', stage: 'draft', sellsPremium: false });
  assert.deepEqual(p[2].tabs, all);
  const s = editorSteps({ productType: 'wedding_invitation', tier: 'standard', stage: 'draft', sellsPremium: true });
  assert.deepEqual(s[2].tabs, all);
});

test('a promo page uses Photos & logo and Products', () => {
  const s = editorSteps({ productType: 'promo_page', tier: 'standard', stage: 'draft', sellsPremium: false });
  assert.deepEqual(s.map((x) => x.tabs), [['details'], ['design', 'photos'], ['products'], [], []]);
  assert.equal(s[2].title, 'Products');
});

test('after purchase there is no Review or Checkout', () => {
  for (const stage of ['pending', 'live']) {
    const s = editorSteps({ productType: 'debut_invitation', tier: 'premium', stage, sellsPremium: true });
    assert.deepEqual(s.map((x) => x.id), ['details', 'look', 'extras']);
  }
});

const missing = (type, draft) => missingRequired(type, draft).map((m) => [m.label, m.fieldId]);

test('every missing required wedding field is listed at once', () => {
  assert.deepEqual(missing('wedding_invitation', { partner1: 'Ana' }), [['Partner 2 name', 'f-partner2'], ['Wedding date', 'f-eventDate'], ['Ceremony venue name', 'f-ceremony-name']]);
  assert.deepEqual(missing('wedding_invitation', { partner1: 'Ana', partner2: 'Paolo', eventDate: '2027-06-12', ceremony: { name: 'Malay Parish' } }), []);
});

test('debut, birthday and promo list their own required fields, blank spaces counting as missing', () => {
  assert.deepEqual(missing('debut_invitation', { debutante: '  ', venue: { name: '' } }), [['Name', 'f-debutante'], ['Debut date', 'f-eventDate'], ['Venue name', 'f-venue-name']]);
  assert.deepEqual(missing('birthday_invitation', { celebrant: 'Mia', venue: { name: 'Jollibee' } }), [['Party date', 'f-eventDate']]);
  assert.deepEqual(missing('promo_page', {}), [['Business name', 'f-businessName'], ['Headline', 'f-headline'], ['Promo ends on', 'f-eventDate']]);
});

test('every extra has a one-line explanation', () => {
  for (const t of ['attire', 'gifts', 'events', 'gallery', 'music', 'guest-photos', 'booth', 'checkin', 'products']) assert.ok(EXTRA_INFO[t]?.length > 10, t);
});

test('step 1 of a custom package also needs notes for the designer, in the same list', () => {
  const done = { celebrant: 'Mia', eventDate: '2027-01-01', venue: { name: 'Jollibee' } };
  assert.deepEqual(stepOneMissing('birthday_invitation', done, false, ''), []);
  assert.deepEqual(stepOneMissing('birthday_invitation', done, true, '  '), [{ label: 'Notes for the designer', fieldId: 'designer-notes' }]);
  assert.deepEqual(stepOneMissing('birthday_invitation', done, true, 'Pastel colours'), []);
  assert.deepEqual(stepOneMissing('birthday_invitation', {}, true, '').map((m) => m.fieldId), ['f-celebrant', 'f-eventDate', 'f-venue-name', 'designer-notes']);
});
