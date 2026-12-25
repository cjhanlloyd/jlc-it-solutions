-- Promo codes: an optional limit on how many orders one customer (by email) may place with a code.
ALTER TABLE promo_codes ADD COLUMN max_uses_per_customer INTEGER;
