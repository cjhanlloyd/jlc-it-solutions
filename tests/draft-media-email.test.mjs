// Draft media serving, the "email me a link" route and what the editor resumes from. Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequest } = await bundle('functions/api/invitations/[[path]].ts');
const { openLink } = await bundle('server/draft-reminders.ts');

const hash = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'draft-token';
const TEN_MIN = 10 * 60 * 1000;

let db, r2;
beforeEach(async () => {
  db = makeD1();
  r2 = makeR2();
  globalThis.SMTP_SENT = [];
  globalThis.SMTP_FAIL = false;
  sql("INSERT INTO products_designs (id, slug, name, layout_key, price_centavos) VALUES (1, 'classic', 'X', 'classic', 99900)");
  for (const [id, token] of [[1, TOKEN], [2, 'other-token']]) {
    sql(`INSERT INTO invitations (id, design_id, slug, color_scheme, details, photos, status, event_date, manage_token_hash)
      VALUES (?, 1, ?, '{}', '{}', '[]', 'draft', '', ?)`, id, `draft-${id}`, hash(token));
    await r2.put(`inv/${id}/0.png`, `bytes-${id}`, { httpMetadata: { contentType: 'image/png' } });
  }
  sql("INSERT INTO smtp_settings (id, host, port, senderEmail, senderName, enabled) VALUES ('default', 'smtp.test', 465, 'team@shop.test', 'Shop', 1)");
});

const sql = (s, ...a) => db.exec.prepare(s).run(...a);
const row = () => db.exec.prepare('SELECT * FROM invitations WHERE id = 1').get();
const call = (path, { token = TOKEN, body } = {}) => onRequest({
  request: new Request('https://shop.test/api/invitations/manage' + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: token ? { 'X-Manage-Token': token } : {},
  }),
  env: { DB: db, PHOTOS: r2, JWT_SECRET: 'test-secret' }, waitUntil() {},
});
const send = (email = 'me@example.test') => call('/draft-email', { body: { email } });
const mail = () => globalThis.SMTP_SENT.join('');

test('the owner gets their own file; other keys and no auth are 404', async () => {
  const res = await call('/file/inv/1/0.png');
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'bytes-1');
  assert.equal(res.headers.get('Content-Type'), 'image/png');
  assert.match(res.headers.get('Cache-Control'), /private/);
  for (const path of ['/file/inv/2/0.png', '/file/inv/1/missing.png', '/file/inv%2F2%2F0.png', '/file/%']) {
    assert.equal((await call(path)).status, 404, path);
  }
  assert.equal((await call('/file/inv/1/0.png', { token: null })).status, 404);
});

test('the link is emailed once per 10 minutes and pre-fills draftEmail', async () => {
  const res = await send(' Me@Example.test ');
  assert.equal(res.status, 200, await res.clone().text());
  assert.match(mail(), /RCPT TO:<me@example\.test>/);
  assert.ok(mail().includes(`https://shop.test/edit#${TOKEN}`));
  assert.equal((await (await call('')).json()).draftEmail, 'me@example.test');
  assert.equal(await openLink(row().draft_link_sealed, 'test-secret'), TOKEN, 'kept sealed for the one reminder');

  assert.equal((await send('else@example.test')).status, 429);
  assert.equal(row().draft_email, 'me@example.test');
  sql('UPDATE invitations SET draft_emailed_at = ?', new Date(Date.now() - TEN_MIN - 1000).toISOString());
  assert.equal((await send()).status, 200);
});

test('refused: bad address, SMTP off, not a draft, no auth; a failed send may be retried', async (t) => {
  t.mock.method(console, 'error', () => {});
  assert.equal((await send('nope')).status, 400);
  assert.equal((await call('/draft-email', { token: null, body: { email: 'a@b.test' } })).status, 404);

  globalThis.SMTP_FAIL = true;
  assert.equal((await send()).status, 500);
  assert.equal(row().draft_emailed_at, null);
  globalThis.SMTP_FAIL = false;

  sql('UPDATE smtp_settings SET enabled = 0');
  assert.equal((await send()).status, 409);
  sql('UPDATE smtp_settings SET enabled = 1');
  sql("UPDATE invitations SET status = 'pending'");
  assert.equal((await send()).status, 409);
  assert.equal(mail(), '');
});

test('GET manage returns what the editor needs to resume', async () => {
  const get = async () => (await call('')).json();
  const empty = await get();
  assert.deepEqual([empty.draftForm, empty.designerNotes, empty.packageKey, empty.stage, empty.lock, empty.draftEmail], [null, null, null, 'draft', 'none', null]);
  sql(`UPDATE invitations SET draft_form = '{"step":2}', designer_notes = 'gold', package_key = 'custom'`);
  const full = await get();
  assert.deepEqual([full.draftForm, full.designerNotes, full.packageKey], [{ step: 2 }, 'gold', 'custom']);
});
