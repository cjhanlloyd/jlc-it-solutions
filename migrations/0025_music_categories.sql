-- Music categories and a default background track per design (Premium only; customers can change or turn it off).
ALTER TABLE music_tracks ADD COLUMN category TEXT NOT NULL DEFAULT 'general';
ALTER TABLE products_designs ADD COLUMN default_music INTEGER;
