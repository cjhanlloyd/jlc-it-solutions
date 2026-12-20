-- Promo Pages: up to three extra photos per product (the first photo stays in campaign_items.photo_key). Additive only.
CREATE TABLE campaign_item_photos (
  item_id INTEGER NOT NULL,
  sort INTEGER NOT NULL,
  key TEXT NOT NULL,
  PRIMARY KEY (item_id, sort)
);
