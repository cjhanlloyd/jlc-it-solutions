-- Draft reminders: the emailed draft link, sealed with the server secret until the one reminder goes out, and when it went (NULL = not sent).
ALTER TABLE invitations ADD COLUMN draft_link_sealed TEXT;
ALTER TABLE invitations ADD COLUMN draft_reminded_at TEXT;
