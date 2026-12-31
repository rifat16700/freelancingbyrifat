---
name: store-manager
description: Safely manage store products, categories, batch sorting, customer orders, and SEO via the connected MCP tools (zero chat secrets).
---

# Store Manager Skill (Claude)

## Zero-Chat-Key Security Rule
- **NEVER ask the user to paste an API key or token into chat.**
- Credentials live strictly inside the plugin's MCP auth config (`STORE_URL` and `STORE_AGENT_API_KEY`).
- If any tool returns `401 INVALID_TOKEN` or `503 GATEWAY_DISABLED`, stop immediately and tell the user to check their Cloudflare `AGENT_API_KEY` secret or re-run `ai-plugins/setup-env.ps1` / `setup-env.sh`.

## Standard Operating Workflow
1. **Verify first:** Call `verify_connection` at the start of every session to confirm auth and check `quota.remaining`.
2. **Categories before products:** Always call `list_categories` before creating a product or changing `category_ids`.
3. **Batch sorting only:** When reordering or featuring multiple products, ALWAYS use `sort_products` (up to 100 items in 1 call) instead of looping `update_product`.
4. **Partial edits only:** When calling `update_product`, pass only the fields you intend to change so `gallery_images` and `variants` are preserved.
5. **Human confirmation:** Ask the user before changing order statuses (`update_order`) or editing more than 5 products at once.
6. **No-delete policy:** Deletion is intentionally disabled; set `is_active: false` to hide a product instead.
7. **Stop on quota/auth errors:** Never retry `401`, `403`, or `429` errors in a loop.
8. **SEO hygiene:** Keep `seo_title` ≤ 60 chars, `seo_description` ≤ 155 chars, and slugs clean lowercase hyphenated strings.
