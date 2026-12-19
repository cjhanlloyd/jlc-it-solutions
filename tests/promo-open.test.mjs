// Promo ordering window in Philippine time. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promoOpen, phToday } from '../shared/promo-pages.ts';

const d = { eventDate: '2026-12-31', eventTime: '18:00' };

test('with an end time, ordering is open at 17:59 and closed at 18:00 Philippine time', () => {
  assert.equal(promoOpen(d, new Date('2026-12-31T09:59:00Z')), true);
  assert.equal(promoOpen(d, new Date('2026-12-31T10:00:00Z')), false);
});

test('with no end time, ordering is open until the end of the date and closed the next day', () => {
  const n = { eventDate: '2026-12-31' };
  assert.equal(promoOpen(n, new Date('2026-12-31T15:58:00Z')), true); // 23:58 PH
  assert.equal(promoOpen(n, new Date('2026-12-31T16:00:00Z')), false); // Jan 1, 00:00 PH
});

test('the Philippine day starts at 16:00 UTC the day before', () => {
  assert.equal(phToday(new Date('2026-12-30T23:00:00Z')), '2026-12-31'); // 07:00 PH
  assert.equal(phToday(new Date('2026-12-30T15:59:00Z')), '2026-12-30');
});
