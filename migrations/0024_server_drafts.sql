-- Server-saved drafts: an invitation with status 'draft' holds the editor's state until checkout. Additive only.
ALTER TABLE invitations ADD COLUMN updated_at TEXT;
ALTER TABLE invitations ADD COLUMN package_key TEXT;
ALTER TABLE invitations ADD COLUMN draft_form TEXT;
ALTER TABLE invitations ADD COLUMN draft_email TEXT;
ALTER TABLE invitations ADD COLUMN draft_emailed_at TEXT;
ALTER TABLE invitations ADD COLUMN designer_notes TEXT;
CREATE INDEX IF NOT EXISTS idx_invitations_status_updated ON invitations(status, updated_at);
