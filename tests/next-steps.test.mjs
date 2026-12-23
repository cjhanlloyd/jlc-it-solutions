// The "What happens next" list shown at checkout. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { whatHappensNext } from '../src/invitations/editor/next-steps.ts';

test('a ready-made order: pay, payment check, link by email', () => {
  assert.deepEqual(whatHappensNext('template', false), ['Pay with the QR code on the next page and upload your receipt.', 'We check your payment (Mon–Sat, 8 AM–5 PM).', 'Your invitation link arrives by email.']);
  assert.deepEqual(whatHappensNext('template', true).at(-1), 'Your promo page link arrives by email.');
});

test('a custom order gets a first draft to approve, promo page or not', () => {
  assert.deepEqual(whatHappensNext('custom', false).slice(1), ['We check your payment.', 'Our designer sends you a first draft to approve before it goes live.']);
  assert.deepEqual(whatHappensNext('custom', true), whatHappensNext('custom', false));
});
