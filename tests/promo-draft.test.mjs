import test from 'node:test';
import assert from 'node:assert/strict';
import { toPromoDraft, checkPromoDraft, previewPromo } from '../src/invitations/forms/promo-draft.ts';
import { promo } from '../shared/occasions/promo.ts';

const filled = (o = {}) => ({ ...toPromoDraft(), businessName: 'Kusina ni Ana', headline: 'Merry Christmas', eventDate: '2027-01-05', ...o });

test('details round trip through the draft', () => {
  const d = { businessName: 'Kusina', headline: 'Hi', eventDate: '2027-01-05', cta: 'reserve', fulfilment: ['pickup'], askDate: true, phone: '0917', socials: { facebook: 'https://facebook.com/k' }, promoCode: { code: 'XMAS', percentOff: 10 }, pay: [{ label: 'GCash', accountName: 'Ana', accountNumber: '0917' }] };
  const r = checkPromoDraft(toPromoDraft(d));
  assert.equal(r.ok, true);
  assert.deepEqual(r.details, d);
});

test('check output is server shape and passes the promo validator', () => {
  const r = checkPromoDraft(filled({ delivery: false, code: 'xmas 10'.replace(' ', ''), percentOff: '15', pay: [{ label: 'GCash', accountName: '', accountNumber: '0917' }, { label: '', accountName: '', accountNumber: '' }] }));
  assert.equal(r.ok, true);
  assert.equal(promo.validateDetails(r.details).ok, true);
  assert.deepEqual(r.details.fulfilment, ['pickup']);
  assert.equal(r.details.pay.length, 1);
});

test('promo code typed in lowercase is upper-cased', () => {
  assert.equal(checkPromoDraft(filled({ code: 'xmas10', percentOff: '10' })).details.promoCode.code, 'XMAS10');
});

test('a code without a valid percent, or neither fulfilment, fails', () => {
  assert.equal(checkPromoDraft(filled({ code: 'XMAS' })).ok, false);
  assert.equal(checkPromoDraft(filled({ delivery: false, pickup: false })).ok, false);
});

test('preview borrows blank required fields from the sample', () => {
  const p = previewPromo(toPromoDraft(), toPromoDraft({ businessName: 'Sample', headline: 'Sale', eventDate: '2027-01-01' }));
  assert.equal(p.businessName, 'Sample');
  assert.equal(p.eventDate, '2027-01-01');
});

test('limited uses round trip; unlimited sends no maxUses; blank limited fails', () => {
  const base = { code: 'XMAS', percentOff: '10' };
  assert.equal(checkPromoDraft(filled({ ...base, limited: true, maxUses: '5' })).details.promoCode.maxUses, 5);
  assert.equal('maxUses' in checkPromoDraft(filled({ ...base, maxUses: '5' })).details.promoCode, false);
  assert.equal(checkPromoDraft(filled({ ...base, limited: true })).ok, false);
  const d = toPromoDraft({ promoCode: { code: 'XMAS', percentOff: 10, maxUses: 7 } });
  assert.deepEqual([d.limited, d.maxUses], [true, '7']);
});
