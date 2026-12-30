-- Migration additive : conserve toutes les anciennes tables.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS merchants (
 id TEXT PRIMARY KEY,
 phone TEXT NOT NULL UNIQUE,
 password_salt TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS merchant_sessions (
 token_hash TEXT PRIMARY KEY,
 merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
 expires_at TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_merchant ON merchant_sessions(merchant_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON merchant_sessions(expires_at);
CREATE TABLE IF NOT EXISTS shops (
 id TEXT PRIMARY KEY,
 merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_shops_merchant ON shops(merchant_id);
CREATE TABLE IF NOT EXISTS shop_records (
 id TEXT PRIMARY KEY,
 shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK (kind IN ('product','client','sale','expense','debt','repayment')),
 data TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_records_shop_kind ON shop_records(shop_id, kind);
