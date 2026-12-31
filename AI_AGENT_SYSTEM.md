# Universal AI Agent & MCP Gateway (`AI_AGENT_SYSTEM.md`)

A portable, **Flutter-style** AI control layer that lets Claude, ChatGPT, Gemini CLI, Antigravity, Codex, Cursor, Windsurf, or any HTTP-capable AI agent manage this e-commerce storefront safely — **without storing API keys in D1**.

---

## 1. Architecture Overview (Flutter-Style Core + Thin Adapters)

```text
[Any AI: Claude / ChatGPT / Gemini CLI / Antigravity / Codex / curl]
         │  Authorization: Bearer <AGENT_API_KEY>
         ▼
┌─────────────────────────────────────────────────────────────┐
│ Thin Platform Adapters                                      │
│  • Active:   functions/api/agent/[[path]].js  (/api/agent/*)│
│  • Active:   functions/api/mcp.js             (/api/mcp)    │
│  • Optional: worker/ai-gateway/index.js       (CF Worker)   │
└─────────────────────────────────────────────────────────────┘
         │  Delegates request + env + runtime ctx
         ▼
┌─────────────────────────────────────────────────────────────┐
│ Portable Core — functions/_lib/ai-agent/                    │
│  • http-utils.js → Body caps (256/16 KB), SHA-256 compare,  │
│                    isSafeHttpUrl, security headers          │
│  • auth.js       → Zero-D1 API Key + Burst Limit + Daily Cap│
│  • oauth.js      → Hardened Zero-D1 OAuth 2.1 + PKCE bridge │
│  • tools.js      → 17 validated safe tools (zero delete)    │
│  • openapi.js    → Dynamic OpenAPI 3.1.0 schema (v1.2.0)    │
│  • mcp.js        → MCP v1.2.0 + Zero-Upload Auto-Skill      │
│  • router.js     → Unified REST & MCP dispatcher            │
└─────────────────────────────────────────────────────────────┘
         │
         ▼
[Cloudflare D1 Database + Selective Edge Cache Purge]
```

Why this layout? Switching from **Cloudflare Pages Functions** to a **Standalone Cloudflare Worker** (or adding another runtime adapter later) requires **zero changes** to the core logic, endpoints, auth, or `SKILL.md`.

---

## 2. Zero-D1 Security Model

API keys are **never stored in D1**. Invalid or missing keys are rejected before any database query runs (**0 D1 reads**):

| Condition | HTTP Status | Error `code` | D1 Calls |
| --- | --- | --- | --- |
| Request body > 256 KB (16 KB on OAuth) | `413` | `PAYLOAD_TOO_LARGE` | **0** |
| `AGENT_API_KEY` (and `AGENT_MASTER_SECRET`) not set | `503` | `GATEWAY_DISABLED` | **0** |
| Missing or wrong API key | `401` | `INVALID_TOKEN` | **0** |
| Expired HMAC token (`rx_agts_*`) | `401` | `TOKEN_EXPIRED` | **0** |
| Revoked HMAC token version | `401` | `TOKEN_REVOKED` | **0** |
| Per-minute burst limit exceeded | `429` | `RATE_LIMITED` | **0** |
| Daily quota cap reached | `429` | `DAILY_LIMIT_EXCEEDED` | **0** |

### Supported Auth Modes
1. **Active Mode — Env Secret Key (`AGENT_API_KEY`):**
   - Generate a `rx_agt_<48 hex chars>` key in **Admin → AI Agent & MCP** (`#/ai-agent`).
   - Add it to Cloudflare Pages → *Settings → Environment Variables* as a **Secret** named `AGENT_API_KEY`. (Supports comma-separated keys for rotation.)
   - Compared using fixed 32-byte SHA-256 constant-time digest comparison (`timingSafeEqualHash` in `http-utils.js`) so token lengths never leak via timing.
   - Never expires until you rotate or remove `AGENT_API_KEY`.
2. **Future-Ready Mode — Stateless Signed Tokens (`rx_agts_*`):**
   - Configure optional `AGENT_MASTER_SECRET` (Secret) and `AGENT_MIN_TOKEN_VERSION` (default `1`).
   - Fail-closed HMAC-SHA256 verification (`Number.isFinite` on `exp`/`v`, rejects empty `scopes` instead of escalating to `*`, **still 0 D1 reads**).

> **Note:** `gallery_images` and `video_url` are strictly validated with `isSafeHttpUrl()` (blocks `javascript:`, `data:`, `vbscript:`, `file:`, `blob:`, `//`). In the Admin Panel (`redesign-admin-dashboard-ui/src/pages/AiAgentHub.tsx`), generated and tested keys stay strictly in ephemeral React state — never persisted to D1 or `localStorage`.

---

## 3. Daily Call Quota Cap (1,000–5,000)

- Controlled by `AGENT_DAILY_LIMIT` (default `1000`, server-clamped to `1..5000`).
- Tracked per UTC day (`YYYY-MM-DD`) with **0 D1 calls**:
  - **Standalone Worker with KV:** binds `AGENT_KV` for exact cross-edge counting.
  - **Pages Functions (default):** uses Cloudflare `caches.default` synthetic key (`https://agent-quota.internal/v1/<YYYY-MM-DD>`) with an isolate-memory fallback.
- Every authenticated response includes standard headers:
  - `X-RateLimit-Limit`
  - `X-RateLimit-Remaining`
  - `X-RateLimit-Reset` (UTC midnight ISO timestamp)

---

## 4. Environment Variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `AGENT_API_KEY` | **Yes** | *(empty → 503 disabled)* | Secret API key(s), comma-separated for rotation |
| `AGENT_DAILY_LIMIT` | No | `1000` | Daily UTC request cap (clamped `1..5000`) |
| `AGENT_BURST_LIMIT` | No | `60` | Per-minute burst cap per client/mode (`0` D1 calls) |
| `AGENT_MASTER_SECRET` | No | *(disabled)* | Optional HMAC secret for future `rx_agts_*` expiring/scoped tokens |
| `AGENT_MIN_TOKEN_VERSION` | No | `1` | Increment to immediately revoke older `rx_agts_*` / OAuth tokens |
| `CLOUDFLARE_ZONE_ID` | No | — | Existing var; used for automatic selective cache purge on writes |
| `CLOUDFLARE_API_TOKEN` | No | — | Existing var; used for automatic selective cache purge on writes |

---

## 5. REST Endpoints & MCP Tools (17 Safe Tools — Zero Delete)

| REST Endpoint | MCP Tool | Scope | Purpose |
| --- | --- | --- | --- |
| `GET /api/agent/openapi.json` | *(public)* | — | Dynamic OpenAPI 3.1.0 schema (v1.2.0, no auth, no DB) |
| `GET /api/agent/me` | `verify_connection` | `meta:read` | Verify key, store name, quota, and tool list |
| `GET /api/agent/analytics` | `get_store_analytics` | `orders:read` | Today & 7-day sales KPIs, pending counts, top categories |
| `GET /api/agent/categories` | `list_categories` | `catalog:read` | Active category list & IDs |
| `GET /api/agent/products` | `list_products` | `catalog:read` | Search, filter, sort, paginate (`limit` max 100) |
| `GET /api/agent/products/{id}` | `get_product` | `catalog:read` | Single product by ID, slug, or SKU |
| `POST /api/agent/products` | `create_product` | `catalog:write` | Create product + categories + URL check + purge cache |
| `PATCH /api/agent/products/{id}` | `update_product` | `catalog:write` | Partial update (preserves omitted fields) + purge |
| `POST /api/agent/products/bulk` | `bulk_update_products` | `catalog:write` | **Batch** price/discount/status edits (max 50/call) |
| `POST /api/agent/products/sort` | `sort_products` | `catalog:write` | **Batch** update `sort_order`/`is_featured` (max 100/call) |
| `GET /api/agent/orders` | `list_orders` | `orders:read` | Filter/paginate customer orders (newest first) |
| `GET /api/agent/orders/{id}` | `get_order` | `orders:read` | Single order details (by ID or phone lookup) |
| `PATCH /api/agent/orders/{id}` | `update_order` | `orders:write` | Update order/payment status, trx ID, or verify note |
| `GET /api/agent/promos` | `list_promos` | `promos:read` | List promos with dynamic `used_count` (guards internal config) |
| `POST / PATCH /api/agent/promos` | `upsert_promo` | `promos:write` | Create or update promo code / toggle active |
| `GET /api/agent/reviews` | `list_reviews` | `reviews:read` | List pending/approved/hidden product reviews |
| `PATCH /api/agent/reviews/{id}` | `moderate_review` | `reviews:write` | Approve/hide up to 50 reviews (zero delete) |
| `PATCH /api/agent/seo` | `update_seo` | `seo:write` | Update product or main store `seo_*` metadata |

**Remote MCP Endpoint:** `POST /api/mcp` (Streamable HTTP JSON-RPC 2.0, `serverInfo.version: 1.2.0`, protocol preference `2025-06-18` with `2025-03-26` / `2024-11-05` fallback; batch cap `20`, rejected on `2025-06-18`).

### Zero-Upload Auto-Skill over MCP
Connecting `/api/mcp` automatically delivers all store rules and workflows — manual `SKILL.md` upload is now **optional**:
- **`initialize.instructions`:** Always-connected EN/বাংলা/Banglish routing rule, `flash_sale_price` discount math, batching & zero-delete safety rules.
- **3 MCP Resources (`resources/list` + `resources/read`):** `store://skill.md`, `store://overview`, `store://categories`.
- **4 MCP Slash Prompts (`prompts/list` + `prompts/get`):** `store_daily_brief`, `add_product_wizard`, `order_triage`, `seo_optimizer`.
- **Connection stability fixes:** `Mcp-Session-Id` minted only on `initialize`, `initialize`/`ping`/`notifications/*`/`DELETE`/`GET` do not burn daily quota, `202 Accepted` on all notifications, `405` includes `Allow: POST, DELETE, OPTIONS`, and CORS exposes `Mcp-Session-Id`, `MCP-Protocol-Version`, `Retry-After`, and `WWW-Authenticate`.

All responses include `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

---

## 6. Zero-D1 OAuth 2.1 Bridge (for Google Gemini & Strict MCP Clients)

Some clients (such as **Google Gemini** at `gemini.google.com/customize/connectors` and strict OAuth MCP connectors) reject raw Bearer keys and require OAuth 2.1 discovery + `Client ID` / `Client Secret`.

| Endpoint | Standard | Purpose |
| --- | --- | --- |
| `GET /.well-known/oauth-protected-resource` *(and `/api/mcp` suffix)* | RFC 9728 | Protected resource metadata discovery |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 | Authorization server metadata discovery |
| `GET/POST /api/oauth/authorize` | OAuth 2.1 + PKCE | Consent page & stateless HMAC code redirect (`rx_code_*`) |
| `POST /api/oauth/token` | OAuth 2.1 | Exchanges `client_secret === AGENT_API_KEY` + PKCE verifier for `rx_oauth_*` Bearer token |

- **No extra env vars needed** — `client_secret` is validated strictly against `env.AGENT_API_KEY` (**0 D1 calls**).
- **Hardened OAuth 2.1 security:** 16 KB body cap, SHA-256 constant-time secret comparison, strict `redirect_uri` check on `/token`, single-use `jti` authorization code replay protection, `refresh_token` `client_id` binding, rejects `u.hash`/`username`/`password` redirect URLs, checks `AGENT_MIN_TOKEN_VERSION`, and sets CSP/`nosniff`/`Referrer-Policy` headers on the consent page.
- Unauthenticated `401` responses from `/api/mcp` include `WWW-Authenticate: Bearer realm="mcp", resource_metadata="<origin>/.well-known/oauth-protected-resource"`.
- In **Gemini → Connectors → + Custom**: use `https://<your-store>/api/mcp`, `Client ID: store-mcp` (any non-empty value unless `AGENT_OAUTH_CLIENT_ID` is set), and `Client Secret: <your AGENT_API_KEY>`.

---

## 7. Required Cloudflare Cache Rule

Add `/api/agent/*`, `/api/mcp`, and `/api/oauth/*` to your **Bypass Cache** rule in Cloudflare Dashboard → *Caching → Cache Rules* so authenticated AI calls, OAuth tokens, and quota responses are never cached at the CDN edge.

---

## 7. Moving to Standalone Worker Later

When you want a separate Worker quota or exact KV-backed daily counting:
1. Copy `worker/ai-gateway/wrangler.toml.example` → `worker/ai-gateway/wrangler.toml`.
2. Fill in `database_id` (same D1 DB) and optional `AGENT_KV` namespace ID.
3. Run `wrangler secret put AGENT_API_KEY` inside `worker/ai-gateway/`.
4. Deploy with `wrangler deploy`.
5. Update `BASE_URL` in your AI tool configs from `https://store.com/api/agent` → `https://worker-url/agent` and `https://store.com/api/mcp` → `https://worker-url/mcp`.

---

## 8. Ready-to-Install Zero-Chat-Key Plugins & Skills (`ai-plugins/`)

Never paste `AGENT_API_KEY` inside an AI chat window. Use the packaged plugins and masked setup scripts under `ai-plugins/`:

- **`ai-plugins/setup-env.ps1`** (Windows) & **`ai-plugins/setup-env.sh`** (macOS/Linux): Masked password prompt that tests `GET <STORE_URL>/api/agent/me` before saving `STORE_URL` and `STORE_AGENT_API_KEY` to Windows User Env or `~/.store-agent.env` (`chmod 600`).
- **`ai-plugins/local-mcp-bridge/index.mjs`**: Zero-dependency Node.js (>=18) stdio-to-HTTP MCP bridge for desktop clients (Claude Desktop, Cursor, Windsurf, Codex). Reads env vars or a local `.env` next to the script.
- **`ai-plugins/claude-plugin/`**: Claude Code plugin manifest (`.claude-plugin/plugin.json`), HTTP MCP config (`.mcp.json`), zero-chat-key `skills/store-manager/SKILL.md`, and `README.md`.
- **`ai-plugins/gemini-plugin/`**: Gemini CLI extension manifest (`gemini-extension.json` with `sensitive: true` secret setting), `skills/store-manager/SKILL.md`, and Antigravity setup `README.md`.
- **`ai-plugins/chatgpt-gpt/`**: Dual setup `README.md` (Method A: Custom GPT Actions via `/api/agent/openapi.json` encrypted Bearer vault; Method B: Custom MCP Connector / Developer Mode via `/api/mcp`) and `instructions.md`.
- **`ai-plugins/free-clients/`** *(100% free & open-source AI clients for mobile/web/desktop)*:
  - `librechat/librechat.yaml`: Streamable HTTP MCP config for mobile & PC browser (MIT, BYOK Gemini/GPT/Claude/Ollama).
  - `open-webui/README.md`: Native OpenAPI Tool Server setup (`/api/agent/openapi.json`, zero bridge, mobile PWA).
  - `n8n/README.md`: Free self-hosted n8n + Telegram Bot + free Gemini API key + MCP Client Tool (mobile Telegram control).
  - `cherry-studio/mcp-config.json` & `README.md`: Free desktop MCP client (Win/Mac/Linux, BYOK).

### Mobile & Browser Compatibility Matrix

| Client | Mobile App | Mobile Browser | Free Tier Supports Custom API/MCP? | Recommended Method |
| --- | --- | --- | --- | --- |
| **ChatGPT** | Yes | Yes | No (Plus/Pro/Biz required) | Method A: OpenAPI Actions (`/api/agent/openapi.json`) |
| **Claude** | Yes | Yes | Limited / Paid for custom connectors | Remote MCP (`/api/mcp`) or `local-mcp-bridge` |
| **Gemini Web/App** | Draft only | Draft only | No custom Bearer POST | Smart Draft Prompt (or Gemini CLI/Antigravity on PC) |
| **LibreChat** | PWA | Yes | **Yes (100% Free OSS)** | `librechat.yaml` → `/api/mcp` |
| **Open WebUI** | PWA | Yes | **Yes (100% Free OSS)** | Native OpenAPI Tool → `/api/agent/openapi.json` |
| **n8n + Telegram** | Telegram App | Yes | **Yes (100% Free OSS)** | MCP Client Tool → `/api/mcp` |
| **Cherry Studio** | Desktop only | No | **Yes (100% Free OSS)** | `mcp-config.json` → `/api/mcp` |

All config files are also downloadable directly from **Admin → AI Agent & MCP** (`#/ai-agent`) alongside the built-in **5-Step Admin Setup Guide** (pre-filled with the live store origin, never the API key).

---

## 9. Platform Notes & Future Roadmap

- **Claude / ChatGPT Custom GPT / Gemini CLI / Antigravity / Codex / Cursor / Windsurf:** Direct live automation supported via `/api/mcp` or `/api/agent/openapi.json`.
- **Gemini Web (`gemini.google.com`):** Consumer web chat cannot send custom `Authorization` headers or `POST` requests to private MCP endpoints; use the **Smart Product & SEO Draft Prompt** in Admin → AI Agent & MCP (`#/ai-agent`) or use Gemini CLI / Antigravity for live automation.
- **Phase 2:** Telegram 1-Tap Approval (2FA) for high-impact batch changes, signed `rx_agts_*` token issuer UI, and KV-backed per-route rate limits.
- **Phase 3:** Marketing tools (promo codes, banners, home sections), R2 image upload tool, and sales analytics summaries.
