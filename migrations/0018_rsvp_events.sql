-- Per-event RSVP: the ids of the events a guest will attend, as JSON. NULL means every event (older replies, or no extra events).
ALTER TABLE rsvps ADD COLUMN events TEXT;
