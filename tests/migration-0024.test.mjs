// Migration 0024: columns and index for server-saved drafts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, applyMigration } from './helpers/d1.mjs';

const M = 'migrations/0024_server_drafts.sql';

test('0024 adds the draft columns and index; a re-run stops without touching data', () => {
  const { exec: db } = makeD1({ migrations: false });
  applyMigration(db, M);
  const cols = db.prepare("SELECT name FROM pragma_table_info('invitations')").all().map((r) => r.name);
  for (const c of ['updated_at', 'package_key', 'draft_form', 'draft_email', 'draft_emailed_at', 'designer_notes']) assert.ok(cols.includes(c), c);
  db.exec(`INSERT INTO invitations (design_id, slug, color_scheme, details, event_date, manage_token_hash, status, updated_at)
    VALUES (1, 'a', 'x', '{}', '2027-06-12', 'h', 'draft', '2026-12-22T00:00:00Z')`);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_invitations_status_updated'").get());
  // SQLite has no ADD COLUMN IF NOT EXISTS, same as the earlier ADD COLUMN migrations
  assert.throws(() => applyMigration(db, M), /duplicate column/);
  assert.equal(db.prepare('SELECT updated_at u FROM invitations').get().u, '2026-12-22T00:00:00Z');
});
