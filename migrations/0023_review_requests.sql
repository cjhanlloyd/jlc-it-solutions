-- Review requests: when the "how was your event?" email went out for a delivered order (NULL = not sent).
ALTER TABLE orders ADD COLUMN review_requested_at TEXT;
