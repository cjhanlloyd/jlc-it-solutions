// "Your draft is still saved" reminders: one per draft, a day after the customer last touched it. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { sendDraftReminders, sealLink, openLink } = await bundle('server/draft-reminders.ts');
const NOW = new Date('2027-03-20T03:00:00Z');
const SECRET = 'test-secret';
const req = new Request('https://site.test/api/admin/invitations/overview');
const hoursAgo = (h) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

let db, sent;
const sql = (s, ...a) => db.exec.prepare(s).run(...a);
const row = (id) => db.exec.prepare('SELECT * FROM invitations WHERE id = ?').get(id);
const send = async (_db, _smtp, mail) => { sent.push(mail); };
let n = 0;
async function draft({ email = 'ana@x.com', changed = hoursAgo(30), status = 'draft', token = 'tok' + (n + 1) } = {}) {
  n++;
  sql(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash, updated_at, draft_email, draft_link_sealed)
    VALUES (?, 1, ?, '{}', '{}', '[]', ?, '', ?, ?, ?, ?)`, n, 's' + n, status, 'h' + n, changed, email, email ? await sealLink(token, SECRET) : null);
  return n;
}
beforeEach(() => {
  db = makeD1(); sent = []; n = 0;
  sql("INSERT INTO products_designs (id, slug, name, layout_key, price_centavos) VALUES (1, 'classic', 'X', 'classic', 29900)");
  sql("INSERT INTO smtp_settings (id, host, port, senderName, senderEmail, enabled) VALUES ('default', 'h', 587, 'JLC', 'co@x.com', 1)");
});

test('sealed links open only with the same secret and never show the token', async () => {
  const sealed = await sealLink('secret-token', SECRET);
  assert.ok(!sealed.includes('secret-token'));
  assert.equal(await openLink(sealed, SECRET), 'secret-token');
  assert.equal(await openLink(sealed, 'other'), null);
  assert.equal(await openLink('junk', SECRET), null);
});

test('reminds once, a day after the last change, with the same link, then forgets the link', async () => {
  const id = await draft({ token: 'abc' });
  assert.equal(await sendDraftReminders(db, req, NOW, SECRET, send), 1);
  assert.equal(sent[0].to, 'ana@x.com');
  assert.ok(sent[0].body.includes('https://site.test/edit#abc'));
  assert.doesNotMatch(sent[0].subject, /invitation/i); // the HTML builder treats "invitation" subjects as account emails
  assert.equal(row(id).draft_link_sealed, null);
  assert.ok(row(id).draft_reminded_at);
  assert.equal(await sendDraftReminders(db, req, NOW, SECRET, send), 0, 'never twice');
});

test('skips drafts changed within a day, never emailed, ordered, live or already reminded', async () => {
  await draft({ changed: hoursAgo(5) });
  await draft({ email: null });
  const ordered = await draft();
  sql("INSERT INTO orders (product_id, customer_email, amount_centavos, status, reference) VALUES (?, 'ana@x.com', 29900, 'pending', 'JLC-1')", ordered);
  await draft({ status: 'live' });
  const done = await draft();
  sql('UPDATE invitations SET draft_reminded_at = ? WHERE id = ?', hoursAgo(1), done);
  assert.equal(await sendDraftReminders(db, req, NOW, SECRET, send), 0);
});

test('a cancelled order does not stop the reminder', async () => {
  const id = await draft();
  sql("INSERT INTO orders (product_id, customer_email, amount_centavos, status, reference) VALUES (?, 'ana@x.com', 29900, 'cancelled', 'JLC-2')", id);
  assert.equal(await sendDraftReminders(db, req, NOW, SECRET, send), 1);
});

test('nothing is marked while email is off, or without the secret; a failed send is retried later', async (t) => {
  t.mock.method(console, 'error', () => {});
  const id = await draft();
  sql('UPDATE smtp_settings SET enabled = 0');
  assert.equal(await sendDraftReminders(db, req, NOW, SECRET, send), 0);
  sql('UPDATE smtp_settings SET enabled = 1');
  assert.equal(await sendDraftReminders(db, req, NOW, undefined, send), 0);
  assert.equal(await sendDraftReminders(db, req, NOW, SECRET, async () => { throw new Error('smtp down'); }), 0);
  assert.equal(row(id).draft_reminded_at, null);
  assert.ok(row(id).draft_link_sealed);
  assert.equal(await sendDraftReminders(db, req, NOW, SECRET, send), 1);
});
