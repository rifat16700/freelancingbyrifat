DROP TABLE IF EXISTS product_categories;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS addons;
DROP TABLE IF EXISTS promos;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS admins;
DROP TABLE IF EXISTS delivery_zones;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS home_sections;
DROP TABLE IF EXISTS devtools;
DROP TABLE IF EXISTS verified_payments;
DROP TABLE IF EXISTS banners;

CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, base_price REAL DEFAULT 0, flash_sale_price REAL DEFAULT 0, flash_sale_end TEXT, variants TEXT DEFAULT '[]', gallery_images TEXT DEFAULT '[]', video_url TEXT, video_type TEXT DEFAULT 'auto', sku TEXT, product_source TEXT DEFAULT NULL, is_active INTEGER DEFAULT 1, is_featured INTEGER DEFAULT 0, is_add_once INTEGER DEFAULT 0, tags TEXT DEFAULT '', seo_keywords TEXT DEFAULT '', seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '', slug TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, icon_url TEXT, sort_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE product_categories (product_id TEXT, category_id TEXT, PRIMARY KEY (product_id, category_id));
CREATE TABLE orders (id TEXT PRIMARY KEY, customer_name TEXT, customer_phone TEXT, customer_email TEXT, division TEXT, district TEXT, upazila TEXT, address TEXT, cart_total REAL, delivery_charge REAL, discount REAL, subtotal REAL, addon_total REAL, promo_discount REAL, grand_total REAL, advance_payable REAL, final_total REAL, payment_method TEXT, payment_status TEXT DEFAULT 'Unpaid', payment_trx_id TEXT, payment_sender TEXT, status TEXT DEFAULT 'Pending', paid_amount REAL DEFAULT 0, verify_note TEXT DEFAULT '', verified_by TEXT DEFAULT '', verified_at TEXT DEFAULT '', order_type TEXT DEFAULT 'delivery', items TEXT DEFAULT '[]', addons TEXT DEFAULT '[]', promo_code TEXT, transaction_id TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE addons (id TEXT PRIMARY KEY, name TEXT NOT NULL, price REAL DEFAULT 0, icon TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE promos (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, type TEXT DEFAULT 'public', discount REAL DEFAULT 0, disc_type TEXT DEFAULT 'flat', disc_val REAL DEFAULT 0, max_cap REAL, min_spend REAL, del_reward TEXT DEFAULT 'none', del_disc_amount REAL, del_disc_cap REAL, applicable_products TEXT DEFAULT '[]', applicable_categories TEXT DEFAULT '[]', applicable_districts TEXT DEFAULT '[]', applicable_payments TEXT DEFAULT '[]', is_active INTEGER DEFAULT 1, usage_limit INTEGER, expires_at TEXT, is_repeated_config INTEGER DEFAULT 0, rep_type TEXT DEFAULT 'flat', rep_value REAL, rep_cap REAL, rep_expiry_days INTEGER, rep_min_spend REAL, rep_del_reward TEXT DEFAULT 'none', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE reviews (id TEXT PRIMARY KEY, product_id TEXT NOT NULL, customer_name TEXT, customer_phone TEXT, rating INTEGER DEFAULT 5, review_text TEXT, review_image TEXT, is_approved INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE admins (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE delivery_zones (id TEXT PRIMARY KEY, zone_name TEXT NOT NULL, charge REAL DEFAULT 0, districts TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE settings (id INTEGER PRIMARY KEY DEFAULT 1, store_name TEXT DEFAULT '', logo_url TEXT DEFAULT '', favicon_url TEXT DEFAULT '', footer_text TEXT DEFAULT '', whatsapp_number TEXT DEFAULT '', facebook_url TEXT DEFAULT '', instagram_url TEXT DEFAULT '', youtube_url TEXT DEFAULT '', bkash_number TEXT DEFAULT '', nagad_number TEXT DEFAULT '', binance_manual_uid TEXT DEFAULT '', gateway_api_key TEXT DEFAULT '', gateway_api_key_v2 TEXT DEFAULT '', gateway_version TEXT DEFAULT '', allow_cod INTEGER DEFAULT 1, enable_fun_checkbox INTEGER DEFAULT 1, allow_whatsapp_order INTEGER DEFAULT 1, allow_msg_order INTEGER DEFAULT 1, advance_amount REAL DEFAULT 0, advance_method TEXT DEFAULT '', telegram_main_bot TEXT DEFAULT '', telegram_main_chats TEXT DEFAULT '', telegram_draft_bot TEXT DEFAULT '', telegram_draft_chat TEXT DEFAULT '', messaging_apps TEXT DEFAULT '[]', allow_pickup INTEGER DEFAULT 0, store_address TEXT DEFAULT '', store_map_link TEXT DEFAULT '', pickup_bot_token TEXT DEFAULT '', pickup_chat_id TEXT DEFAULT '', binance_pay_uid TEXT DEFAULT '', binance_proxy_url TEXT DEFAULT '', binance_api_key TEXT DEFAULT '', binance_api_secret TEXT DEFAULT '', usd_to_bdt_rate REAL DEFAULT 120, verify_mode TEXT DEFAULT '', supabase_edge_url TEXT DEFAULT '', hf_api_url TEXT DEFAULT '', crypto_coins TEXT DEFAULT '[]', review_imgbb_key TEXT DEFAULT '', maintenance_mode INTEGER DEFAULT 0, maintenance_message TEXT DEFAULT '', currency TEXT DEFAULT '৳', seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '', seo_keywords TEXT DEFAULT '', seo_og_image TEXT DEFAULT '', google_site_verification TEXT DEFAULT '', site_url TEXT DEFAULT '');
CREATE TABLE home_sections (id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, category_id TEXT, product_ids TEXT, max_products INTEGER DEFAULT 0, data TEXT, display_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE devtools (id TEXT PRIMARY KEY, key_name TEXT UNIQUE NOT NULL, value TEXT);
CREATE TABLE verified_payments (id TEXT PRIMARY KEY, transaction_id TEXT UNIQUE NOT NULL, amount REAL, sender_number TEXT, status TEXT DEFAULT 'verified', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE banners (id TEXT PRIMARY KEY, image_url TEXT NOT NULL, title TEXT, subtitle TEXT, link_url TEXT, is_active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);

INSERT INTO admins (id, email, password_hash) VALUES ('admin_1', 'admin@example.com', 'admin123');
INSERT INTO settings (id, store_name, currency) VALUES (1, 'Freelancing By Rifat', '৳');

-- Multi-brand (see migrations/d1-multi-brand.sql)
CREATE TABLE IF NOT EXISTS brands (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, tagline TEXT DEFAULT '', logo_url TEXT DEFAULT '', favicon_url TEXT DEFAULT '', theme_colors TEXT DEFAULT '{}', seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '', seo_keywords TEXT DEFAULT '', seo_og_image TEXT DEFAULT '', footer_text TEXT DEFAULT '', settings_override TEXT DEFAULT '{}', is_active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS brand_slug_history (old_slug TEXT PRIMARY KEY, brand_id TEXT NOT NULL, changed_at TEXT DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE products ADD COLUMN brand_id TEXT DEFAULT NULL;
ALTER TABLE products ADD COLUMN show_on_main INTEGER DEFAULT 0;
ALTER TABLE categories ADD COLUMN brand_id TEXT DEFAULT NULL;
ALTER TABLE banners ADD COLUMN brand_id TEXT DEFAULT NULL;
ALTER TABLE home_sections ADD COLUMN brand_id TEXT DEFAULT NULL;
ALTER TABLE orders ADD COLUMN brand_id TEXT DEFAULT NULL;
ALTER TABLE orders ADD COLUMN order_group_id TEXT DEFAULT NULL;
ALTER TABLE promos ADD COLUMN brand_id TEXT DEFAULT NULL;

-- ── Chunking / lookup performance indexes (see migrations/sql-4-chunk-index.sql) ──
CREATE INDEX IF NOT EXISTS idx_products_active_sort ON products(is_active, is_featured DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
CREATE INDEX IF NOT EXISTS idx_products_sku  ON products(sku);
CREATE INDEX IF NOT EXISTS idx_prodcats_category ON product_categories(category_id, product_id);
CREATE INDEX IF NOT EXISTS idx_prodcats_product  ON product_categories(product_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id, is_active);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
