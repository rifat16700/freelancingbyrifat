-- ============================================================================
-- SQL #3: PAYMENT VERIFICATION (`orders.paid_amount` ও সংশ্লিষ্ট কলাম) — SAFE
-- ============================================================================
-- ✅ শুধু ADD COLUMN — কোনো DROP নেই, কোনো ডেটা মুছবে না।
-- ✅ বারবার চালালেও নিরাপদ (একই কলাম আগে থেকে থাকলে SQLite error দেবে,
--    সেটা উপেক্ষা করা যায় — অথবা নিচের ধাপে `d1Exec` নিজেই retry করে)।
--
-- কেন দরকার:
--   আগে শুধু `advance_payable` ছিল = "কত দিতে হবে"।
--   "কত টাকা সত্যিই এসেছে" রাখার কোনো কলাম ছিল না, তাই
--   কম পেমেন্ট ধরা বা বাকি টাকা হিসাব করা সম্ভব ছিল না।
--
-- নতুন Payment Flow:
--   COD            → paid_amount = 0,   payment_status = 'Unpaid'
--                    (কোনো ভেরিফিকেশন লাগে না, সোজা Confirmed)
--   Advance দিলে    → payment_status = 'Paid Pending' (admin যাচাইয়ের অপেক্ষা)
--   admin যাচাই     → paid_amount লিখলে status নিজে ঠিক হয়:
--                       paid_amount <= 0          → 'Unpaid'
--                       paid_amount >= grand_total → 'Paid'
--                       0 < paid_amount < total    → 'Partial' (বাকিটা COD-এর মতো)
--   না এলে          → 'Cancelled'  অথবা  বাকিটা delivery-তে
-- ============================================================================

-- 1. কত টাকা সত্যিই এসেছে (partial/advance support)
ALTER TABLE orders ADD COLUMN paid_amount REAL DEFAULT 0;

-- 2. admin কেন এভাবে যাচাই করল / কী দেখে করল
ALTER TABLE orders ADD COLUMN verify_note TEXT DEFAULT '';

-- 3. কে যাচাই করল (audit) এবং কখন
ALTER TABLE orders ADD COLUMN verified_by TEXT DEFAULT '';
ALTER TABLE orders ADD COLUMN verified_at TEXT DEFAULT '';

-- 4. দ্রুত খোঁজার জন্য (যে অর্ডারগুলো যাচাইয়ের অপেক্ষায়)
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders (payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_status         ON orders (status);
