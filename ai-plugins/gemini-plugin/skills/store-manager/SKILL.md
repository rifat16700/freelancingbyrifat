---
name: store-manager
description: Safely manage store products, categories, batch sorting, customer orders, and SEO via Gemini CLI / Antigravity MCP tools (zero chat secrets).
---

# Store Manager Skill (Gemini CLI & Antigravity)

## Zero-Chat-Key Security Rule
- **NEVER ask the user to paste an API key or token into chat.**
- Credentials are read strictly from extension secret settings / OS environment (`STORE_URL` and `STORE_AGENT_API_KEY`).
- If any tool returns `401 INVALID_TOKEN` or `503 GATEWAY_DISABLED`, stop immediately and instruct the user to verify `AGENT_API_KEY` in Cloudflare or re-run `ai-plugins/setup-env.ps1` / `setup-env.sh`.

## Standard Operating Workflow
1. **Verify first:** Call `verify_connection` at the start of every session to confirm auth and check `quota.remaining`.
2. **Categories before products:** Call `list_categories` before creating or updating product categories.
3. **Batch sorting only:** Reorder or feature up to 100 products in a single `sort_products` call — never loop `update_product`.
4. **Partial edits only:** Send only fields you want to change in `update_product` so `gallery_images` and `variants` stay intact.
5. **Confirm sensitive changes:** Ask before calling `update_order` or modifying more than 5 products at once.
6. **No-delete policy:** Deletion is disabled at the API layer; set `is_active: false` to hide a product.
7. **Stop on 401/403/429:** Never retry auth or quota errors in a loop.
8. **SEO hygiene:** Keep `seo_title` ≤ 60 chars, `seo_description` ≤ 155 chars, and slugs clean lowercase hyphenated strings.
