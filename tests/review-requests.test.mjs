// "How was your celebration?" emails: who gets one, when, and only once. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { sendReviewRequests } = await bundle('server/review-requests.ts');
const NOW = new Date('2027-03-20T03:00:00Z');
const req = new Request('https://site.test/api/admin/invitations/overview');

let db, sent;
const sql = (s, ...a) => db.exec.prepare(s).run(...a);
const send = async (_db, _smtp, mail) => { sent.push(mail); };
let n = 0;
function order({ email = 'ana@x.com', event = '2027-03-14', status = 'delivered', type = 'wedding_invitation' } = {}) {
  n++;
  sql("INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, product_type, active) VALUES (?, ?, 'D', 'classic', 29900, '[]', ?, 1)", n, 'd' + n, type);
  const inv = sql("INSERT INTO invitations (design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash) VALUES (?, ?, '{}', '{}', '[]', 'live', ?, ?)", n, 's' + n, event, 'h' + n);
  sql('INSERT INTO orders (product_id, customer_email, amount_centavos, status, reference) VALUES (?, ?, 29900, ?, ?)', inv.lastInsertRowid, email, status, 'JLC-' + n);
}
beforeEach(() => {
  db = makeD1(); sent = [];
  sql("INSERT INTO smtp_settings (id, host, port, senderName, senderEmail, enabled) VALUES ('default', 'h', 587, 'JLC', 'co@x.com', 1)");
});

test('asks once, 2 to 30 days after a delivered invitation event, with a link to the account page', async () => {
  order();
  assert.equal(await sendReviewRequests(db, req, NOW, send), 1);
  assert.equal(sent[0].to, 'ana@x.com');
  assert.match(sent[0].body, /wedding/);
  assert.match(sent[0].body, /Leave a review: https:\/\/site\.test\/account/);
  assert.equal(await sendReviewRequests(db, req, NOW, send), 0, 'never twice');
  assert.equal(sent.length, 1);
});

test('skips events too recent or too old, undelivered orders, promo pages and customers who already reviewed', async () => {
  order({ email: 'a@x.com', event: '2027-03-19' }); // yesterday
  order({ email: 'b@x.com', event: '2027-02-01' }); // over 30 days ago
  order({ email: 'c@x.com', status: 'in_production' });
  order({ email: 'd@x.com', type: 'promo_page' });
  order({ email: 'E@x.com' });
  sql("INSERT INTO reviews (customer_email, display_name, rating, body) VALUES ('e@x.com', 'E', 5, 'Lovely invitation, thank you!')");
  assert.equal(await sendReviewRequests(db, req, NOW, send), 0);
});

test('one email per customer, even with two orders', async () => {
  order(); order({ event: '2027-03-10' });
  assert.equal(await sendReviewRequests(db, req, NOW, send), 1);
  assert.equal(await sendReviewRequests(db, req, NOW, send), 0);
});

test('nothing is marked while email is switched off', async () => {
  sql("UPDATE smtp_settings SET enabled = 0");
  order();
  assert.equal(await sendReviewRequests(db, req, NOW, send), 0);
  sql("UPDATE smtp_settings SET enabled = 1");
  assert.equal(await sendReviewRequests(db, req, NOW, send), 1);
});
