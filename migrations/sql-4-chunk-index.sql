-- ============================================================================
-- sql-4-chunk-index.sql
-- চাঙ্কিং দ্রুত করার জন্য ইনডেক্স — শুধু ADD, কোনো DROP নেই
-- ============================================================================
--
-- কেন দরকার
-- ---------
-- ফাংশন প্রতিবার প্রোডাক্ট চাঙ্ক বানানোর সময় এই কোয়েরি চালায়:
--
--   SELECT * FROM products
--   WHERE is_active = 1
--   ORDER BY is_featured DESC, created_at DESC
--
-- ইনডেক্স না থাকলে SQLite পুরো টেবিল পড়ে (rows_read = টেবিলের সব রো),
-- তারপর মেমরিতে সর্ট করে। ৫,০০০ প্রোডাক্ট × ২৪ রিফ্রেশ × কয়েক চাঙ্ক —
-- প্রতিবারই ৫,০০০ রো পড়া।
--
-- এই ইনডেক্স WHERE + ORDER BY দুটোই ঢেকে দেয়, তাই:
--   • ফিল্টার করা রো-ই পড়তে হয় (পুরো টেবিল নয়)
--   • সর্ট করার জন্য আলাদা কাজ করতে হয় না (ইনডেক্স আগেই সাজানো)
--
-- রো-রিড কমে প্রায় ৫-১০ গুণ। D1 ফ্রি লিমিট: ৫০ লাখ রো/দিন।
--
-- পাশাপাশি: /public-data?product_id=... এই কোয়েরি চালায়
--   SELECT * FROM products WHERE id = ? OR lower(sku) = ? OR lower(slug) = ?
-- সেটাও ইনডেক্স পেলে সাথে সাথে খুঁজে পায়।
-- ============================================================================

-- ১. চাঙ্কিংয়ের মূল ইনডেক্স: is_active + sort + created_at
CREATE INDEX IF NOT EXISTS idx_products_active_sort
    ON products(is_active, is_featured DESC, created_at DESC);

-- ২. সিঙ্গেল প্রোডাক্ট রুটের জন্য (slug/sku দিয়ে খোঁজা)
CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
CREATE INDEX IF NOT EXISTS idx_products_sku  ON products(sku);

-- ৩. ক্যাটাগরি ফিল্টার (এক ক্যাটাগরির প্রোডাক্ট আলাদা চাঙ্কে আনতে)
CREATE INDEX IF NOT EXISTS idx_prodcats_category ON product_categories(category_id, product_id);
CREATE INDEX IF NOT EXISTS idx_prodcats_product  ON product_categories(product_id);

-- ৪. ব্র্যান্ড ফিল্টার (মাল্টি-ব্র্যান্ড)
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id, is_active);

-- ৫. ক্যাশ purge/ট্র্যাকিংয়ের জন্য (অর্ডার লুকআপ)
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);

-- ============================================================================
-- যাচাই করার কোয়েরি (চালানোর পর দেখুন):
--
--   EXPLAIN QUERY PLAN
--   SELECT * FROM products WHERE is_active = 1
--   ORDER BY is_featured DESC, created_at DESC LIMIT 100;
--
-- "USING INDEX idx_products_active_sort" দেখলে বুঝবেন কাজ হয়েছে।
-- "SCAN products" দেখলে ইনডেক্স ব্যবহার হয়নি।
-- ============================================================================
