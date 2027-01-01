-- PONTE (بونتي) — مخطط قاعدة البيانات على Cloudflare D1 (SQLite)
-- منسوخ من قاعدة البيانات الشغالة نفسها. نفّذ الملف كله مرة واحدة على قاعدة جديدة.
-- ملاحظة: D1 بيعمل جدول _cf_KV لوحده، ومش موجود هنا عن قصد.

-- ===== الجداول =====

CREATE TABLE categories ( id TEXT PRIMARY KEY, name TEXT NOT NULL, photo TEXT, position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL , photo2 TEXT, hidden INTEGER NOT NULL DEFAULT 0, visible_from TEXT);

CREATE TABLE complaints ( id TEXT PRIMARY KEY, name TEXT, phone TEXT, order_id TEXT, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL );

CREATE TABLE cron_state (id TEXT PRIMARY KEY, last_run TEXT, last_flipped INTEGER, last_error TEXT);

CREATE TABLE error_log (id TEXT PRIMARY KEY, at INTEGER NOT NULL, where_path TEXT, method TEXT, message TEXT, stack TEXT, ip TEXT, ua TEXT);

CREATE TABLE favorites ( user_id TEXT NOT NULL, item_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, item_id) );

CREATE TABLE items ( id TEXT PRIMARY KEY, category_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, available INTEGER NOT NULL DEFAULT 1, position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL , photo TEXT, hidden INTEGER NOT NULL DEFAULT 0);

CREATE TABLE login_attempts ( key TEXT NOT NULL, at INTEGER NOT NULL );

CREATE TABLE offers ( id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'headline', price INTEGER, old_price INTEGER, active INTEGER NOT NULL DEFAULT 1, position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL );

CREATE TABLE order_events ( id TEXT PRIMARY KEY, order_id TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL );

CREATE TABLE orders ( id TEXT PRIMARY KEY, user_id TEXT, customer_name TEXT, customer_phone TEXT, address TEXT, items_json TEXT NOT NULL, note TEXT, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL , fulfillment TEXT NOT NULL DEFAULT 'delivery', client_token TEXT, payment TEXT, area TEXT, delivery_fee INTEGER NOT NULL DEFAULT 0, deleted_by TEXT, deleted_at TEXT, source TEXT NOT NULL DEFAULT 'customer');

CREATE TABLE points_ledger ( id TEXT PRIMARY KEY, user_id TEXT NOT NULL, order_id TEXT, points INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT 'order', created_at TEXT NOT NULL );

CREATE TABLE push_subs ( endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, created_at TEXT NOT NULL , user_id TEXT);

CREATE TABLE refunds (id TEXT PRIMARY KEY, order_id TEXT, amount REAL NOT NULL, reason TEXT, created_by TEXT, created_at TEXT NOT NULL);

CREATE TABLE sessions ( id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, user_agent TEXT );

CREATE TABLE settings ( key TEXT PRIMARY KEY, value TEXT NOT NULL );

CREATE TABLE totp_recovery (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, code_hash TEXT NOT NULL, used_at INTEGER, created_at INTEGER);

CREATE TABLE totp_secrets (user_id TEXT PRIMARY KEY, secret TEXT NOT NULL, confirmed_at INTEGER, created_at INTEGER);

CREATE TABLE users ( id TEXT PRIMARY KEY, role TEXT NOT NULL DEFAULT 'customer', name TEXT NOT NULL, phone TEXT UNIQUE, email TEXT UNIQUE, address TEXT, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, password_iterations INTEGER NOT NULL DEFAULT 100000, created_at TEXT NOT NULL, disabled INTEGER NOT NULL DEFAULT 0 );

-- ===== الفهارس =====

CREATE INDEX attempts_key ON login_attempts(key, at);
CREATE INDEX complaints_created ON complaints(created_at);
CREATE INDEX idx_refunds_created ON refunds(created_at);
CREATE INDEX items_category ON items(category_id);
CREATE INDEX order_events_order ON order_events(order_id, at);
CREATE UNIQUE INDEX orders_client_token ON orders(client_token);
CREATE INDEX orders_created ON orders(created_at);
CREATE INDEX orders_user ON orders(user_id, created_at);
CREATE INDEX points_user ON points_ledger(user_id, created_at);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE INDEX sessions_user ON sessions(user_id);
