-- Safe D1 migration: add private admin/AI-only product_source column to products.
-- Never exposed to public storefronts (stripped inside functions/_lib/brand.js enrichProduct).
-- Safe to run once manually in Cloudflare D1 Console; code also auto-migrates idempotently.

ALTER TABLE products ADD COLUMN product_source TEXT DEFAULT NULL;
