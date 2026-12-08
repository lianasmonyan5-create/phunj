CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  store_name TEXT NOT NULL,
  legal_name TEXT NOT NULL,
  tin TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  address TEXT NOT NULL,
  hours TEXT DEFAULT '09:00 - 21:00',
  delivery_fee INTEGER DEFAULT 1500,
  is_open INTEGER DEFAULT 1,
  status TEXT DEFAULT 'pending',
  rejection_reason TEXT DEFAULT '',
  license_key TEXT NOT NULL,
  store_photo_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS store_items (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  photo_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (store_id) REFERENCES stores(id)
);
