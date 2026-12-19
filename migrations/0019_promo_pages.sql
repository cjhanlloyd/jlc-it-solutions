-- Promo Pages: products, customer orders/reservations and daily counts, plus the business logo on the invitation row.
CREATE TABLE campaign_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invitation_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_centavos INTEGER NOT NULL,
  sale_price_centavos INTEGER,
  tag TEXT CHECK (tag IN ('new', 'bestseller', 'limited')),
  availability TEXT NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'soldout', 'hidden')),
  mode TEXT NOT NULL DEFAULT 'order' CHECK (mode IN ('order', 'reserve')),
  photo_key TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_campaign_items_invitation ON campaign_items(invitation_id);

CREATE TABLE campaign_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invitation_id INTEGER NOT NULL,
  reference TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  subtotal_centavos INTEGER NOT NULL DEFAULT 0,
  discount_centavos INTEGER NOT NULL DEFAULT 0,
  total_centavos INTEGER NOT NULL DEFAULT 0,
  promo_code TEXT,
  fulfilment TEXT NOT NULL CHECK (fulfilment IN ('delivery', 'pickup', 'reserve')),
  address TEXT NOT NULL DEFAULT '',
  preferred_date TEXT,
  preferred_time TEXT,
  party_size INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'paid', 'completed', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_campaign_orders_invitation ON campaign_orders(invitation_id);

CREATE TABLE campaign_stats (
  invitation_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  item_id INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  taps INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (invitation_id, day, item_id)
);
CREATE INDEX idx_campaign_stats_invitation ON campaign_stats(invitation_id);

ALTER TABLE invitations ADD COLUMN logo_key TEXT;

-- Wrong promo-code tries per page and visitor (hashed IP), so the code cannot be guessed by repeated checks.
CREATE TABLE campaign_code_fails (
  invitation_id INTEGER NOT NULL,
  visitor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_campaign_code_fails_invitation ON campaign_code_fails(invitation_id, visitor, created_at);
