// Migration 0026: columns for draft reminders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, applyMigration } from './helpers/d1.mjs';

test('0026 adds the draft reminder columns; a re-run stops without touching data', () => {
  const { exec: db } = makeD1({ migrations: false });
  applyMigration(db, 'migrations/0024_server_drafts.sql');
  applyMigration(db, 'migrations/0026_draft_reminders.sql');
  const cols = db.prepare("SELECT name FROM pragma_table_info('invitations')").all().map((r) => r.name);
  for (const c of ['draft_link_sealed', 'draft_reminded_at']) assert.ok(cols.includes(c), c);
  assert.throws(() => applyMigration(db, 'migrations/0026_draft_reminders.sql'), /duplicate column/);
});
