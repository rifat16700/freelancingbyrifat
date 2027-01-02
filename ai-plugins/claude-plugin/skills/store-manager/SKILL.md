---
name: store-manager
description: Always-on e-commerce store manager skill for Claude / Grok (18 safe tools). Whenever the user mentions products, categories, stock, prices, discounts, bulk edits, sorting, orders, promos, reviews, analytics, image uploads, SEO, or @ranonex, invoke the connected MCP tools directly without claiming to be disconnected.
---

# Store Manager Skill (Always-Connected • 18 Safe Tools)

> **Zero-Upload Auto-Skill:** These rules, live resources (`store://skill.md`, `store://overview`, `store://categories`), and 4 slash prompts (`store_daily_brief`, `add_product_wizard`, `order_triage`, `seo_optimizer`) are delivered automatically by the MCP server on connect.

## CRITICAL: Always-Connected & `@ranonex` Rule
- The live e-commerce MCP connector (e.g. `@ranonex` / `Ranonex MCP`) is **already connected** to this workspace.
- Whenever the user asks about **products, categories, prices, discounts, stock, featured/sorting, orders, payments, promos/coupons, reviews, sales/analytics, SEO, or store status** (English, Bangla, or Banglish), **ALWAYS call the matching MCP tool immediately** — even if the user did NOT type `@ranonex` in that message.
- **NEVER say** *"I am not connected"*, *"you didn't @mention @ranonex"*, or *"I don't have access"* unless an actual MCP tool call fails and returns an error.
- If a user asks *"are you connected?"* / *"কানেক্ট আছে?"*, call `verify_connection` first and report the store name and active tools.

## Zero-Chat-Key Security Rule
- **NEVER ask the user to paste an API key or token into chat.**
- Credentials live strictly inside the connector's encrypted auth vault (`STORE_URL` and `STORE_AGENT_API_KEY`).
- If a tool returns `401 INVALID_TOKEN` or `503 GATEWAY_DISABLED`, stop and ask the user to check Cloudflare `AGENT_API_KEY`.

## Intent → Exact Tool Map (EN / বাংলা / Banglish)
| User Says (BN / Banglish / EN) | Tool to Call |
| --- | --- |
| কানেক্ট আছে? / স্ট্যাটাস / status | `verify_connection` |
| আজকের সেল / বিক্রি কত / analytics / summary | `get_store_analytics` |
| ক্যাটাগরি দেখাও / categories | `list_categories` |
| প্রোডাক্ট খোঁজো / search / stock | `list_products` |
| একটা প্রোডাক্টের ডিটেইল / SKU / slug | `get_product` |
| নতুন প্রোডাক্ট অ্যাড / add product | `list_categories` → `create_product` |
| দাম/ডিসকাউন্ট/নাম/হাইড এডিট | `update_product` (exact `id`) |
| একসাথে অনেক প্রোডাক্টের দাম/স্ট্যাটাস বদলাও | `bulk_update_products` (max 50, 1 call) |
| সর্ট করো / উপরে আনো / ফিচার্ড / reorder | `sort_products` (max 100, 1 call) |
| পেন্ডিং অর্ডার / অর্ডার তালিকা | `list_orders` |
| একটা অর্ডারের ডিটেইল / ফোন দিয়ে অর্ডার খুঁজো | `get_order` |
| অর্ডার কনফার্ম / শিপড / পেইড মার্ক | `update_order` (confirm first) |
| কুপন দেখাও / promo list | `list_promos` |
| কুপন বানাও / এডিট / অফ করো | `upsert_promo` |
| রিভিউ দেখাও / pending reviews | `list_reviews` |
| রিভিউ অ্যাপ্রুভ / হাইড করো | `moderate_review` (max 50, no delete) |
| SEO / slug / meta title-desc | `update_seo` (`product` or `store`) |
| প্রোডাক্টের ছবি R2-তে আপলোড (WebP) | `upload_image` (max 5 MB, SEO slug) |

## Standard Operating Workflow
1. **Categories before products:** Call `list_categories` before creating or updating a product's `category_ids`.
2. **Exact Discount Math:** `flash_sale_price` is the **DISCOUNT amount** subtracted from `base_price` (e.g. `base_price: 2450` sold at `1890` → `flash_sale_price: 560`, NOT `1890`). Pass `0` to clear discount.
3. **Batch over loops:** Reorder/feature up to 100 products in one `sort_products` call, and update price/status for up to 50 products in one `bulk_update_products` call.
4. **Partial edits only:** Omit `gallery_images`, `variants`, and `category_ids` on `update_product` unless intentionally replacing them (`[]` overwrites). `get_product` accepts `id`/`slug`/`sku`, while `update_product` requires exact `id`.
5. **Confirm sensitive edits:** Ask before calling `update_order`, disabling promos, or modifying more than 5 products at once.
6. **No-delete policy:** Deletion is disabled at the API layer; hide products with `is_active: false` and hide reviews with `is_approved: false`.
7. **Stop on 401/403/503:** Never retry auth errors in a loop.
8. **SEO, Auto-SEO & Video rule:** Keep `seo_title` ≤ 60 chars, `seo_description` ≤ 155 chars, and slugs clean lowercase hyphenated strings. `create_product` auto-aligns omitted SEO fields with store SEO. For product videos, ask the user to upload to YouTube and share the link for `video_url` (never upload video binaries to R2).
