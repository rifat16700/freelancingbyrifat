# Freelancing By Rifat — E-Commerce Platform

একাধিক ক্লায়েন্টকে বিক্রি/হস্তান্তর করার জন্য বানানো একটা বাংলাদেশ-কেন্দ্রিক e-commerce টেমপ্লেট।
স্টোরফ্রন্ট স্ট্যাটিক HTML, ব্যাকএন্ড Cloudflare Pages Functions + D1, অ্যাডমিন প্যানেল React (সোর্স) →
সিঙ্গল-ফাইল বান্ডল (ডিপ্লয়), আর পেমেন্ট গেটওয়ের জন্য আলাদা PHP প্রক্সি — এই চারটা আলাদা স্তর একসাথে আছে।

> **এই ডকুমেন্টের উদ্দেশ্য:** রিপোতে এতদিন কোনো `README.md` ছিল না, আর `PROJECT_SUMMARY.md` লেখা হয়েছে
> পুরনো Supabase-ভিত্তিক স্থাপত্য ধরে নিয়ে — যা এখন আর সত্য নয়। তাই এখানে **বর্তমান কোডে যা আসলে আছে**
> সেটাই লেখা হয়েছে, ইচ্ছা বা প্ল্যান নয়। যেখানে কোড আর দাবি মেলে না, সেটাও লেখা আছে (`⚠️` চিহ্ন দিয়ে)।
> প্রমাণ ছাড়া কিছু লেখা হয়নি — প্রতিটা সংখ্যার পাশে ফাইল/পাথ দেওয়া আছে যাতে নিজে যাচাই করতে পারেন।

---

## ০. সর্বশেষ লাইভ আর্কিটেকচার ও আপডেট লগ (Dec 2026)

নিচের সেকশনগুলো (১–১১) মূল অডিটের স্ন্যাপশট; সাম্প্রতিক পরিবর্তনগুলো এখানে সংক্ষেপে রাখা হলো যাতে যেকোনো নতুন চ্যাটে আসল লাইভ সেটআপ সাথে সাথে বোঝা যায়:

- **Universal AI Agent & MCP Gateway v1.2.0 (Zero-D1 Auth, 17 Safe Tools, Zero-Upload Auto-Skill — 31 Dec 2026):**
  - Flutter-স্টাইল পোর্টেবল কোর (`functions/_lib/ai-agent/`: `http-utils.js`, `auth.js`, `oauth.js`, `tools.js`, `openapi.js`, `mcp.js`, `router.js`) ও পাতলা প্ল্যাটফর্ম অ্যাডাপ্টার (`functions/api/agent/[[path]].js` → `/api/agent/*`, `functions/api/mcp.js` → `/api/mcp`, এবং অপশনাল স্ট্যান্ডঅ্যালোন Worker `worker/ai-gateway/index.js` + `wrangler.toml.example`) যুক্ত হয়েছে। বিস্তারিত ডক: [AI_AGENT_SYSTEM.md](AI_AGENT_SYSTEM.md)।
  - **Zero-D1 অথ ও হার্ডেনিং (`http-utils.js`, `auth.js`, `oauth.js`):** কোনো API Key D1-এ থাকে না; Cloudflare Env Secret `AGENT_API_KEY` (কমা-সেপারেটেড, SHA-256 constant-time match) ছাড়া `503 GATEWAY_DISABLED` এবং ভুল/অনুপস্থিত কী D1 না ছুঁয়েই `401 INVALID_TOKEN` দেয়। বডি ক্যাপ (`256 KB` REST/MCP → `413`, `16 KB` OAuth), `isSafeHttpUrl` মিডিয়া URL স্যানিটাইজেশন ও fail-closed `rx_agts_*` (`AGENT_MASTER_SECRET`, `AGENT_MIN_TOKEN_VERSION`) চালু।
  - **No Hardcoded Quota Limit (02 Jan 2027):** Cloudflare Pages Functions ও standalone Worker থেকে সব hardcoded daily quota ও per-minute burst limiter সম্পূর্ণ সরানো হয়েছে (`AGENT_DAILY_LIMIT` / `AGENT_BURST_LIMIT` / `X-RateLimit-*` নেই); ভবিষ্যতে কোটা লাগলে সেটি শুধু এক্সটার্নাল হোস্টিং/প্রক্সি সার্ভারেই রাখা হবে।
  - **১৮টি Safe Power Tools (Zero Delete — v1.3.0, 02 Jan 2027):** `verify_connection`, `get_store_analytics`, `list_categories`, `list_products`, `get_product`, `create_product` (স্টোর-অ্যালাইনড Auto-SEO সহ), `update_product` (partial update), `bulk_update_products` (≤৫০), `sort_products` (≤১০০), `list_orders`, `get_order`, `update_order`, `list_promos`, `upsert_promo`, `list_reviews`, `moderate_review` (≤৫০, no delete), `update_seo`, ও **`upload_image`** (`POST /api/agent/media/upload` — SSRF-গার্ড ও magic-bytes চেকসহ সরাসরি Cloudflare R2-তে WebP অপটিমাইজড SEO ফাইলনেমে আপলোড, সর্বোচ্চ ৫ MB; ভিডিওর জন্য YouTube লিংক নির্দেশনা) + পাবলিক `GET /api/agent/openapi.json` (v1.3.0)।
  - **Zero-Upload Auto-Skill over MCP (`mcp.js` v1.2.0):** কানেক্ট করলেই `initialize.instructions` (EN/বাংলা/Banglish রাউটিং, `flash_sale_price` ডিসকাউন্ট গণনা, সেফটি রুল), ৩টি রিসোর্স (`store://skill.md`, `store://overview`, `store://categories`) ও ৪টি বিল্ট-ইন স্ল্যাশ প্রম্পট (`store_daily_brief`, `add_product_wizard`, `order_triage`, `seo_optimizer`) স্বয়ংক্রিয়ভাবে চলে আসে — ম্যানুয়াল `SKILL.md` আপলোড এখন ঐচ্ছিক। `Mcp-Session-Id` লাইফসাইকেল, `MCP-Protocol-Version: 2025-06-18` (CORS + ব্যাচ রিজেকশন) ও `202` নোটিফিকেশন সাপোর্টসহ `@ranonex` ইন্টারমিটেন্ট ডিসকানেক্ট সমস্যা স্থায়ীভাবে ফিক্স করা হয়েছে।
  - **অ্যাডমিন Connect Hub (`redesign-admin-dashboard-ui/src/pages/AiAgentHub.tsx`, `#/ai-agent`):** `System & Tools → AI Agent & MCP` মেনুতে (`App.tsx`, `nav.tsx`) **Zero-Upload Auto-Skill** ব্যানার, **1-Click Multi-Platform Health Check** (একসাথে `/api/agent/me`, `/api/mcp` `initialize`, `/.well-known/oauth-protected-resource`, ও `/api/agent/openapi.json` যাচাই করে Claude/Grok/Gemini/ChatGPT রেডিনেস পিল দেখায়), ১-ক্লিক `rx_agt_*` কী জেনারেটর (শুধু React মেমোরিতে, D1/`localStorage`-এ নয়), লাইভ `/api/agent/me` টেস্টার, ও ৮টি ফিল্ড-বাই-ফিল্ড কপি ট্যাব (Claude Free, Grok Free, Gemini OAuth 2.1, ChatGPT, Free & Open AI, Gemini CLI, Codex/Cursor, Universal `SKILL.md`)।
  - **Zero-Chat-Key Plugin Ecosystem (`ai-plugins/`):** `ai-plugins/local-mcp-bridge/index.mjs`, `ai-plugins/claude-plugin/`, `ai-plugins/gemini-plugin/`, `ai-plugins/chatgpt-gpt/` (সব `SKILL.md` ও `instructions.md` ১৭টি টুলে আপডেট), `ai-plugins/free-clients/` (`librechat/`, `open-webui/`, `n8n/`, `cherry-studio/`), এবং মাস্কড সেটআপ স্ক্রিপ্ট (`setup-env.ps1`, `setup-env.sh`)। Antigravity গ্লোবাল কনফিগে (`~/.gemini/config/mcp_config.json`) `store-ai-manager` (কোনো সিক্রেট ছাড়াই `local-mcp-bridge/index.mjs` দিয়ে) যুক্ত করা হয়েছে।
  - **Reseller Product Scraper, Tracker & SEO Importer (`tools/reseller-importer/`, 02 Jan 2027):** পার্টনার রিসেলিং ওয়েবসাইট থেকে জিরো-ডিপেন্ডেন্সি HTTP স্ক্র্যাপার (`scraper.mjs`: Shopify JSON, WooCommerce Store API, JSON-LD, OpenGraph ফলব্যাক + অ্যান্টি-বট/CAPTCHA ডিটেকশন), স্থায়ী URL ও সিঙ্ক-স্ট্যাটাস ট্র্যাকার (`tracker.mjs` → `tracker.json`, `pending/scraped/imported/updated/skipped/failed/blocked`), মিনিমাল থিম-কম্প্যাটিবল HTML জেনারেটর (`publisher.mjs`: জিরো ইনলাইন CSS, `.product-description` ভেরিয়েবল ইনহেরিট করে, এক্সটার্নাল পার্টনার ছবির URL রাখে — ০ R2 স্পেস খরচ), CLI (`cli.mjs`: `discover`, `scrape`, `scrape-pending`, `status`, `list`, `mark`, `publish`, `preview-html`), এবং ওয়ার্কস্পেস স্কিল (`.agents/skills/reseller-product-importer/SKILL.md`) যুক্ত হয়েছে। `.gitignore`-এ `tracker.json` ও `drafts/` এক্সক্লুডেড।
  - **Private Product Source Metadata (`product_source`, 02 Jan 2027):** `products` টেবিলে প্রাইভেট `product_source TEXT DEFAULT NULL` কলাম যুক্ত হয়েছে (অটো-মাইগ্রেশন: `brand.js`, `add-product.js`, `update-product.js`, `tools.js`; ম্যানুয়াল SQL: `migrations/sql-3-product-source-safe.sql`)। `functions/_lib/brand.js`-এর `enrichProduct()`-এ `product_source` সম্পূর্ণভাবে বাদ দেওয়া হয় যাতে পাবলিক স্টোরফ্রন্ট ব্রাউজারে কখনোই লিক না হয়। অ্যাডমিন Product Editor (`Products.tsx` Tab 1)-এ `Private Source (Admin Only)` কার্ডে ইনস্ট্যান্ট ডুপ্লিকেট URL ওয়ার্নিং + `Open existing` বাটন এবং AI Agent `create_product`-এ `409 DUPLICATE_SOURCE_URL` ব্লক ও `list_products(source_url=...)` ফিল্টার চালু রয়েছে।
  - **Zero-D1 OAuth 2.1 ব্রিজ (Google Gemini ও strict MCP — হার্ডেনড):** `functions/_lib/ai-agent/oauth.js`, `functions/.well-known/oauth-protected-resource.js`, `functions/.well-known/oauth-protected-resource/[[path]].js`, `functions/.well-known/oauth-authorization-server.js`, `functions/api/oauth/authorize.js`, ও `functions/api/oauth/token.js` (`brand.js` `RESERVED_SLUGS`-এ `.well-known` সহ, ও `worker/ai-gateway/index.js`-এও সিঙ্ক)। `jti` সিঙ্গল-ইউজ কোড রিপ্লে গার্ড, স্ট্রিক্ট `redirect_uri`, `refresh_token` `client_id` বাইন্ডিং, `AGENT_MIN_TOKEN_VERSION` চেক ও CSP হেডারসহ `Client ID: store-mcp` ও `Client Secret: <AGENT_API_KEY>` দিয়ে **০ D1 কলে** PKCE OAuth 2.1 হ্যান্ডশেক করে `rx_oauth_*` Bearer টোকেন দেয়।
  - **ম্যানুয়াল সেটআপ:** Cloudflare Pages → *Settings → Environment Variables*-এ শুধু `AGENT_API_KEY` (Secret) সেট করুন (কোনো কোটা env var নেই) এবং Cache Rules-এ **`/api/agent/*`**, **`/api/mcp`** ও **`/api/oauth/*`** অবশ্যই **Bypass Cache** রাখুন।

- **পাবলিক ডেটা ও রিভিউ এজ-ক্যাশিং:**
  - **সিঙ্গেল-ফাংশন Chunk 0 (`videos`/`tiktok_url`/`support_email`), ফুটার সোশ্যাল আইকন ও মোবাইল স্ক্রল ফিক্স (29 Dec 2026):** `functions/api/public-data.js` Chunk 0 (`Promise.all`)-এ `customer_videos` যুক্ত করা হয়েছে এবং `ai_config` থেকে `tiktok_url` ও `support_email` (স্কিমা মাইগ্রেশন ছাড়াই) রিটার্ন করে; `index.html` Chunk 0 থেকেই `d.videos` ক্যাশ ও রেন্ডার করায় বাড়তি `?chunk=videos` Function কল বন্ধ হয়েছে। `Customer Videos` লেবেল বদলে `Customer Reviews` / `কাস্টমার রিভিউ` করা হয়েছে (`i18n.js`, `template-v3.js`)। অ্যাডমিন `Settings → Contact & social links` (`types.ts`, `store.tsx`, `Settings.tsx` → `admin/index.html` + ১৯টি legacy HTML সিঙ্ক)-এ **TikTok** ও **Contact Email** যোগ হয়েছে। ফুটারে (`style.css`, `index`, `shop`, `product`, `about`) সোশ্যাল লিংকগুলো পাশাপাশি আইকন আকারে (FB, IG, YT, TikTok) এবং Support কলামে সরাসরি **WhatsApp নাম্বার + Email** দেখায়। `ai-live-copilot.js` (`?v=20261229a`)-এ `ঘড়ি দেখাও` বাদ দিয়ে সার্বজনীন `সেরা প্রোডাক্ট দেখাও` / `সেরা অফার প্রোডাক্ট` চিপ ও সেভ করা প্রোফাইল দিয়ে চেকআউট পূরণের পর **পেমেন্ট স্টেপে যাওয়ার আগে বাধ্যতামূলক অ্যাড্রেস ভেরিফিকেশন গার্ড** (`addressFilledInBatch`) বসানো হয়েছে। মোবাইল বটম নেভবারের (`<=768px`) নিচে যেন কোনো কন্টেন্ট বা ক্যাটাগরি/প্রোডাক্ট আটকে না থাকে সেজন্য `style.css`, `template-v3.css` ও `shop.html`-এ `calc(120px/130px + env(safe-area-inset-bottom, 0px))` স্ক্রল ক্লিয়ারেন্স দেওয়া হয়েছে।
  - **লোকাল ক্যাশ-ফার্স্ট `cart`/`policies`/`return-policy`/`about` ও Chunk 0 ফিক্স (29 Dec 2026):** `cart.html`, `policies.html`, `return-policy.html` ও `about.html` এখন প্রথমে `__fbr_master_json_5m_<brand>` (১ ঘণ্টা TTL) চেক করে ওয়ার্ম অবস্থায় **০ নেটওয়ার্ক / ০ Function কলে** চলে; কোল্ড ভিজিটে `about.html` ও `ai-live-copilot.js` আর `?chunk=1` নয় বরং Chunk 0 `/api/public-data` কল করে (যেখানে `settings`, `brands`, `support_dock` থাকে)। লাইভ সার্চ (`index.html`, `shop.html`) লোকাল ক্যাশ আগে দেখিয়ে AlwaysData `/search-products` (০ CF Function কল) চালায় ও ফেইল করলে নীরবে লোকাল ফলব্যাক ধরে রাখে। কাস্টমার-সাবমিটেড প্রোডাক্ট রিভিউ (`?chunk=reviews`, `product.html`) আলাদা ১টি ক্যাশড Function কল হিসেবে রাখার জন্য `TODO(reviews-cache)` কমেন্ট যুক্ত করা হয়েছে।
  - **৫টি জিরো-ব্যাকএন্ড ফিউচারিস্টিক ফিচার (`assets/js/futuristic-ux.js`, `sw.js`, `_routes.json`, `?v=20261229c`, 29 Dec 2026):** (১) **Share Studio 1080×1920 Story Poster & Dynamic-Logo QR** (কোনো হার্ডকোডেড নাম/লোগো ছাড়াই লাইভ `store_name` ও `logo_url` QR-এর মাঝে বসানো হয় + `wsrv.nl` CORS ফলব্যাক + প্রি-ক্যাশড PNG Blob দিয়ে WhatsApp/Telegram/Facebook/IG Story ছবিসহ লিংক শেয়ার), (২) **Size & Fit Finder** (স্লাইডার মোডাল + NOVA AI `calculate_size_fit` টুল), (৩) **3-Tap Smart Product / Gift Finder Quiz** (`% Match` স্কোরিং + NOVA AI `run_product_finder` টুল; `template-v3.js` ও `shop.html`), (৪) **Installable PWA + Offline Catalog** (ডাইনামিক ব্র্যান্ড ম্যানিফেস্ট Blob + `sw.js` Network-First HTML/`/api/public-data` ও কখনোই `/admin`/`/checkout`/পেমেন্ট ক্যাশ করে না), (৫) **Fly-to-Cart + Haptic Feedback + Confetti** (`quick-variant-modal.js`, `index`, `shop`, `product`, `checkout`, `success`)।
  - **Daraz-স্টাইল লং-প্রেস ক্যাটাগরি ফিড ও লং-প্রেস কম্পেয়ার ওভারল্যাপ ফিক্স (`quick-variant-modal.js`, `ai-compare.js`, `?v=20261229g`, 29 Dec 2026):** `ai-compare.js`-এর মোবাইল `touchstart` লং-প্রেস ট্রিগার বন্ধ করা হয়েছে (ডেস্কটপ রাইট-ক্লিক অক্ষত), এবং ৪৫০ms লং-প্রেসে `RX_OPEN_DARAZ_PREVIEW` পপআপ খুলে ক্যাশড `public-data` থেকেই (`0` DB/Function কল) একই ক্যাটাগরির সব প্রোডাক্ট (সর্বোচ্চ ৩০টি) মিনি প্রোডাক্ট পেজ আকারে নিচে স্ক্রল করে দেখা, ভ্যারিয়েন্ট/সাইজ বদলানো, `+ Add to Cart` (`flyToCart`), `Buy Now` ও `Share Card` করা যায়।
  - **ক্লিন ২-বাটন সাপোর্ট ডক ও স্মুথ মোবাইল ফটো জুম রিরাইট (`whatsapp-float.js`, `ai-live-copilot.css`, `product.html`, `?v=20261229h`, 29 Dec 2026):** `"Need help?"` / `"সাহায্য লাগবে?"` নাজ পপআপ মুছে ফেলা হয়েছে। শুরুতে শুধু **২টি বাটন** দেখায়: **NOVA Direct Call** (পিসি ও মোবাইলে) ও **Headset+Mic সাপোর্ট বাটন**; সাপোর্টে ক্লিক করলে **AI চ্যাট (চোখ আইকন)**, **WhatsApp**, **Telegram**, **IMO** ও **Direct Call** খুলে যায়। `product.html`-এর ফটো জুম লাইটবক্স নতুন স্টেট-মেশিন (`idle`/`pinch`/`pan`/`swipeX`/`swipeY`, `history.pushState` হ্যাক মুক্ত) দিয়ে রিরাইট করা হয়েছে যাতে পিঞ্চ-জুম, ডাবল-ট্যাপ, হরিজন্টাল সোয়াইপ, নিচে টেনে ক্লোজ ও ক্লোজের পর পেজ স্ক্রল সম্পূর্ণ স্মুথ থাকে।
  - **Admin AI Page-Master জ্ঞান, Per-Page Live Call (`gemini-3.8-live`), ভিজ্যুয়াল অটোমেশন ও Repeat-Reward (`pageMasterKnowledge.ts`, `adminVisualActions.ts`, `adminAiTools.ts`, `AdminAiCopilot.tsx`, `Products.tsx`, `Promos.tsx`, 29 Dec 2026):** প্রতিটি অ্যাডমিন পেজের নিজস্ব Page-Master ব্লুপ্রিন্ট (`consult_page_master`), প্রতিটি Page AI হেডারে নিজস্ব **`Call`** বাটন (`gemini-3.8-live`), নন-ডিলিট ভিজ্যুয়াল ক্লিক/অ্যানিমেটেড টাইপিং (`ui_click_action`, `ui_fill_field_animated`), **3.8 Live → 4 Live** প্রোডাক্ট ডেসক্রিপশন হ্যান্ডঅফ (`trigger_product_ai_description`), এবং `/promos`-এ **Repeat-Customer Reward** কনফিগ (`propose_update_repeat_reward` + `open_repeat_reward_modal`) যুক্ত করে `admin/index.html` ও ১৯টি লেগ্যাসি HTML সিঙ্ক করা হয়েছে। *(ফটো কম্প্রেশন যাচাইকৃত: `api.ts:uploadImage` ইন-ডিভাইস WebP `1280px @ 0.82` + `compressAndReplaceR2ImageInPlace`।)*
  - **AI Agent Gateway কোটা বৃদ্ধি ও নির্ভুল এরর ডায়াগনস্টিক (01 Jan 2027):** `functions/_lib/ai-agent/auth.js`-এ ডিফল্ট দৈনিক কোটা `1000 → 5000/day` (সর্বোচ্চ ক্লাম্প `50000`) এবং পার-মিনিট বার্স্ট `60 → 200/min` (সর্বোচ্চ `2000`) করা হয়েছে। `mcp.js`-এ ডিসকভারি কল (`tools/list`, `prompts/list`, `resources/list`, `resources/templates/list`) কোটা-মুক্ত করা হয়েছে এবং যেকোনো এররে মিথ্যা `"কোটা শেষ"` না বলে আসল `status`, `code`, `error`, `error_detail`, `tool`, ও `quota`/`retry_after` কোট করার বাধ্যতামূলক নিয়ম যুক্ত হয়েছে। `router.js`-এ MCP `429`/`500`-কে স্ট্যান্ডার্ড JSON-RPC 2.0 এররে র‍্যাপ করা হয়েছে এবং `tools.js`/`router.js`-এ সিক্রেট-মুক্ত `error_detail` ও `timestamp` যুক্ত হয়েছে।
  - **স্ট্যাটিক `public_data.json` লিক অপসারণ ও ক্যাশ/ব্র্যান্ডিং হার্ডেনিং (01 Jan 2027):** রিপো রুটে থাকা Ranonex-এর R2/`Renex.png`-যুক্ত স্ট্যাটিক `public_data.json` ডিলিট করা হয়েছে; `_headers`-এ `/benchmark-report` ও `/benchmark-report/*`-এ `X-Robots-Tag: noindex, nofollow` যোগ করা হয়েছে। `invoice.html`, `cart.html` ও `assets/js/ranonex-ar.js` থেকে হার্ডকোডেড `'Ranonex'`/`'RANONEX VISION AR'` ফলব্যাক সরানো হয়েছে। `public-data.js`-এ `BROWSER_TTL=0` (এজ ক্যাশ ১ ঘণ্টা, কিন্তু পার্জের সাথে সাথেই ব্রাউজার আপডেট পাবে), `limit` ক্যাশ-কীতে যুক্ত এবং D1 এরর ক্যাশিং বন্ধ করা হয়েছে; `clear-cache.js`-এ `caches.default.delete` ও `X-Admin-Token` CORS যুক্ত হয়েছে; `sitemap.xml.js`-এ `data:` ইমেজ ফিল্টার করা হয়েছে।
  - **ডাইরেক্ট লোগো আপলোড, `/favicon.ico` ক্যাশ পার্জ ও `data:` URI SSR ফিক্স (01 Jan 2027):** অ্যাডমিন প্যানেলে `Store Logo` (`Settings.tsx`) ও `Brand Logo` (`Catalog.tsx`) এখন `format: "original"`-এ কোনো WebP কনভার্সন ছাড়াই ডাইরেক্ট আপলোড হয়; `Brand Favicon` ও `Store Favicon` `192×192 PNG`-তে সেভ হয় এবং ১-ক্লিক কনভার্টার এখন `Save changes` টোস্ট দেখায়। `MediaPicker`-এ আপলোড এরর দেখানো হয় এবং **Purge Cache** বাটন এখন AlwaysData প্রক্সির পাশাপাশি আসল Cloudflare `/api/clear-cache`-ও কল করে। `r2-upload.js`-এর `GET ?proxy_url=...` এখন পাবলিক HTTPS এক্সটার্নাল ইমেজও (SSRF গার্ডসহ) প্রক্সি করে; `update-settings.js` সেভের সময় `/`, `/favicon.ico` ও `caches.default` পার্জ করে; `favicon.ico.js` সফট-৪0৪ HTML/০-বাইট বডি রিজেক্ট করে ও `?nocache=1`-এ `no-store` + cache evict করে; `render-shop.js`, `policies.js`, `return-policy.js`, `team.js`, `track.js`, ও `[brand]/[[path]].js`-এ `data:` URI করাপশন ফিক্স করে `/favicon.ico` ফলব্যাক ও `track` ডেলিগেশন যুক্ত হয়েছে; `brand.js` ও `seo-helper.js`-এ সাব-ব্র্যান্ড ফ্যাভিকন ও `isBrandSite()` ফিক্স হয়েছে।
  - **Google-safe `192×192 PNG` ফ্যাভিকন ও `OnlineStore.logo` ফলব্যাক (01 Jan 2027):** Google Search Favicon আনুষ্ঠানিকভাবে `image/webp` সাপোর্ট করে না, তাই অ্যাডমিন `Settings → Store` (`Settings.tsx` / `api.ts`)-এ **Favicon** আপলোড এখন স্বয়ংক্রিয়ভাবে `192×192` স্কয়ার `PNG`-তে সেভ হয় এবং পুরোনো `.webp` ফ্যাভিকন থাকলে ১-ক্লিক **"Convert to PNG (192×192) for Google"** ব্যানার দেখায় (`convertImageUrlToPngUpload`)। পাশাপাশি `functions/_lib/brand.js`-এ `rel="shortcut icon"` এবং `render-home.js`-এ `logo_url` `data:` URI হলে `faviconUrl` (HTTPS) দিয়ে `OnlineStore.logo` JSON-LD ফলব্যাক যোগ করা হয়েছে।
  - **ডাইনামিক `/favicon.ico` ও হার্ডকোডেড লোগো/ক্যানোনিকাল অপসারণ (28 Dec 2026):** রিপোজিটরিতে থাকা স্ট্যাটিক Ranonex লোগো (`favicon.ico`, `assets/images/favicon-192x192.png`, `assets/images/favicon.png`) মুছে ফেলা হয়েছে এবং `_routes.json` থেকে `"/favicon.ico"` exclude তুলে নতুন **`functions/favicon.ico.js`** যোগ করা হয়েছে — এটি `caches.default` (১ ঘণ্টা এজ + ব্রাউজার ক্যাশ, `?nocache=1` বাইপাস) দিয়ে D1 `settings` (`favicon_url || logo_url`) থেকে সরাসরি ক্লায়েন্টের আসল লোগো ইমেজ বাইট আকারে `200 OK` রিটার্ন করে (কোনো হার্ডকোডেড ফলব্যাক নেই)। সব স্টোরফ্রন্ট HTML (`index`, `shop`, `product`, `cart`, `checkout`, `policies`, `return-policy`, `team`, `track`, `login`, `register`, `404`, `about`, `about-website`, `stup-site`, `theme-studio`) থেকে হার্ডকোডেড favicon, `ranonex.shop` canonical ও Ranonex preconnect লিংক সরানো হয়েছে; `functions/_lib/brand.js`-এ `inferIconMimeType()` / `buildDynamicIconTags()` যোগ করে `render-home.js`, `render-shop.js`, `render-product.js`, `policies.js`, `return-policy.js`, `team.js`, `track.js`-এ ডাইনামিক আইকন ও ক্লিন canonical ইনজেক্ট করা হয়েছে।
  - **১-ঘণ্টা Edge + Workers Cache API + Client ক্যাশ (`functions/api/public-data.js`, `functions/api/public-reviews.js`, `index.html`, `shop.html`, `product.html`, 28 Dec 2026):** `/api/public-data` ও `/api/public-reviews` এখন `ensureBrandSchema`/যেকোনো D1 কোয়েরির আগেই Cloudflare Workers `caches.default` চেক করে (`X-Cache: HIT/MISS`), এবং `BROWSER_TTL=3600`, `s-maxage=3600`, `CDN-Cache-Control: public, max-age=3600` পাঠায়। `index.html` ও `shop.html`-এ ইউনিফাইড `__fbr_master_json_5m_<brand>` ক্যাশ ১ ঘণ্টার (`3600000ms`) জন্য রাখা হয় এবং সব প্রোডাক্ট চাঙ্ক শেষ হওয়ার পর (`Promise.all`) **`/api/public-data?chunk=videos`** (`__fbr_videos_1h_<brand>`) ও **`/api/public-data?chunk=reviews`** (যাতে বিদ্যমান `/api/public-data` Cloudflare Domain Cache Rule অটো-ক্যাশ করে; কম্প্যাক্ট `{ ts, by_product }` ম্যাপ `__fbr_all_reviews_1h_<brand>` এবং মাস্টার JSON `data.reviews_by_product` উভয়েই সেভ হয়) লোড ও ১ ঘণ্টা ক্যাশ হয়; `product.html` ক্যাশ-ফার্স্ট রিভিউ রিডার (`REVIEW_CACHE_TTL = 1h`) হওয়ায় ওয়ার্ম থাকা অবস্থায় `0` নেটওয়ার্ক রিকোয়েস্টে রিভিউ দেখায় (`?nocache=1` দিলে সব ক্যাশ বাইপাস হয়)।
  - `functions/api/public-data.js` ও `functions/api/public-reviews.js` এখন `Cache-Control: public, max-age=0, s-maxage=3600, stale-while-revalidate=120` পাঠায় (ব্রাউজার ক্যাশ `0`, Cloudflare এজ ক্যাশ ১ ঘণ্টা; `?nocache=1` দিলে বাইপাস)।
  - `build.js` ও `public-data.js` এখন ১ ঘণ্টার এজ-ক্যাশড `site_config` (`checkout_steps`: `2` বা `3` via `CHECKOUT_STEPS`, `default_lang`: `en`/`bn` via `LANGUAGE`) পাঠায় এবং `index.html`/`shop.html` সেটি `localStorage['rx_site_config']`-এ সেভ করে; `checkout.html` ২-স্টেপ বনাম ৩-স্টেপ চেকআউট সমর্থন করে এবং `assets/js/i18n.js` সব স্টোরফ্রন্ট পেজে (`index`, `shop`, `product`, `cart`, `checkout`, `track`, `success`) চলিত বাংলা অনুবাদ চালায় (ডেটাবেজের প্রোডাক্ট/ক্যাটাগরি লেখা অপরিবর্তিত রেখে)।
  - **ইন্সট্যান্ট চেকআউট স্টেপ, লোকাল-ফার্স্ট অর্ডার সামারি ও অপশনাল সেকেন্ডারি ফোন (`checkout.html`, `functions/api/checkout-data.js`, `functions/api/save-order.js`, `assets/js/i18n.js`):**
    - `getCheckoutSteps()` এখন পুরোনো `localStorage['rx_site_config']`-এর বদলে বিল্ড-টাইম Cloudflare env var (`CONFIG.CHECKOUT_STEPS`) কে অগ্রাধিকার দেয় (`ck2s` ফ্ল্যাগ অফ থাকলে `3`), এবং `immediateLocalFirstBoot()` `DOMContentLoaded` বা `/checkout-data`-র আগেই সিঙ্ক্রোনাসভাবে স্টেপ মোড (`applyCheckoutStepMode()`) ও লোকাল কার্ট থেকে অর্ডার সামারি (`renderSummaryItems()`) রেন্ডার করে (কোনো ৩-স্টেপ ফ্ল্যাশ বা শূন্য প্রাইস অপেক্ষা নেই)।
    - ব্যাকগ্রাউন্ডে `/checkout-data?product_ids=...` কল করে লাইভ প্রোডাক্ট রো (`cart_products`) আনলে `reconcileCartWithBackendProducts()` ও `resolveLiveProductPrice()` (`base_price - flash_sale_price + extraPrice` সূত্র অনুযায়ী) নীরবে প্রাইস ও নাম ওভাররাইট করে; প্রক্সিতে `cart_products` না থাকলে লোকাল ডেটাই বজায় থাকে।
    - চেকআউটে ঐচ্ছিক `secondary_phone` ইনপুট (`#custPhone2`), বাংলা অনুবাদ (`assets/js/i18n.js`), এবং D1 `orders.secondary_phone` কলাম (`functions/api/save-order.js` অটো-মাইগ্রেশনসহ) যুক্ত।
  - **ইন্সট্যান্ট বাংলাদেশ লোকেশন ডেটা (`assets/data/bd-locations.json`, `checkout.html`):**
    - `bdapis.com` (`100 req / 15 min` রেট লিমিট → `HTTP 429`) আউটেজের কারণে চেকআউটে Division/District/Upazila লোড হওয়া বন্ধ হয়ে যাচ্ছিল। এখন Cloudflare Pages CDN-এ স্ট্যাটিক `assets/data/bd-locations.json` (৮টি বিভাগ, ৬৪টি জেলা, ৪৯৭টি উপজেলা — মাত্র ৮.৫ KB) রাখা হয়েছে; ৮টি বিভাগ সরাসরি `#divSelect` HTML-এ প্রি-পপুলেটেড থাকে (০ms), `<link rel="preload" href="/assets/data/bd-locations.json" as="fetch" crossorigin>`-এ JSON আগেভাগে লোড হয়, `rx_checkout_zones_v1_<brand>` `localStorage` ক্যাশ থেকে ডেলিভারি জোন সঙ্গে সঙ্গে হাইড্রেট হয়, `cf_db` সাইটে অব্যবহৃত Supabase/Appwrite ও `lucide` `defer` স্ক্রিপ্ট `DOMContentLoaded`-কে আর আটকায় না, এবং `/checkout-data` পার্সিং চলাকালীনই `startEarlyCheckoutDataFetch()` দিয়ে প্যারালালে চলে। `bdapis.com` v1.2/v1.1 শুধু শেষ ফলব্যাক হিসেবে থাকে।
  - **স্টোরফ্রন্ট UI/UX ও অর্ডার-পরবর্তী অটো-ট্র্যাক/WhatsApp উন্নয়ন (লোকাল — পুশের অপেক্ষায়):**
    - `assets/js/i18n.js`: `setTextKeepIcon()` এখন সরাসরি টেক্সট নোড না পেলে আইকনবিহীন চাইল্ড `<span>` আপডেট করে — ফলে V3 পিসি ব্যানারের পাশে `.quick-trust-item` (`Cash on Delivery`, `Fast Delivery`, `Easy Return`) ও `.quick-track-title`-এর ডুপ্লিকেট/ওভারল্যাপ টেক্সট ফিক্স হয়েছে।
    - `shop.html`: মোবাইল ভিউয়ে (`<=768px`) `100dvh` ডুয়াল-ইন্ডিপেন্ডেন্ট স্ক্রল (`overscroll-behavior: contain`, `touch-action: pan-y`, `--shop-pane-h` ডাইনামিক ক্যালকুলেশন) চালু, যাতে ক্যাটাগরি ও প্রোডাক্ট আলাদাভাবে স্ক্রল হয়।
    - `success.html`: অর্ডার কনফার্মেশন পেজে প্রি-ফিল্ড **WhatsApp Order Details** বাটন (`wa.me` + সম্পূর্ণ অর্ডার সামারি ও ১-ক্লিক অটো-ট্র্যাক লিংক) এবং কপি বাটন যুক্ত; D1 `promos`-এ অ্যাক্টিভ `is_repeated_config`/`REPEATED_CUSTOMER_CONFIG%` থাকলেই কেবল মোবাইল-নাম্বার রিপিট-অর্ডার কুপন নোট যুক্ত হয়।
    - `track.html`: `?order_id=...&phone=...` (বা `?id=...&phone=...`) দিলে তাৎক্ষণিক `#trackAutoLoader` স্পিনারসহ অটো-ট্র্যাক করে; ভুল বা না পাওয়া অর্ডারে URL প্যারামিটার পরিষ্কার করে বাংলা/ইংরেজি সতর্কবার্তাসহ ম্যানুয়াল ফর্মে ফিরিয়ে আনে।
    - `assets/js/search-ticker.js`: `#searchInput`, `#mobileSearchInput`, ও `#v3SearchInput`-এ অলস অবস্থায় র‍্যান্ডম সংক্ষিপ্ত প্রোডাক্ট নাম (`...` সহ) প্রতি `2.8s` পর স্লাইড-আপ হয়ে ঘোরে; ক্লিক/ফোকাস বা টাইপ করলে সাথে সাথে থেমে আসল প্লেসহোল্ডার ফিরিয়ে দেয় (`index.html`, `shop.html`, `template-v3.js`-এ যুক্ত)।
    - **ফাইনাল ইমেজ-ফার্স্ট ক্যাটাগরি ও V3 ফুটার ফিক্স (`assets/css/template-v3.css`, `assets/js/template-v3.js`, `shop.html`):** V3 হোমপেজে **Style 1: Overlay (`Cover`)** (`112×124px` PC / `90×106px` Mobile, `.has-img` ডিটেকশন, বটম ডার্ক গ্রেডিয়েন্ট + কোনায় কাউন্ট পিল), `shop.html`-এ **PC প্রিমিয়াম `52×52px` squircle থাম্বনেইল + বাম অ্যাকসেন্ট বার + `>8` ক্যাটাগরিতে মিনি সার্চ ইনপুট** ও **Mobile Style 2: Frameless (`64×60px` পরিষ্কার ছবি + নিচে নাম)** বসানো হয়েছে; `rescueFooterBeforeRender()`/`attachFooterAfterRender()`-এ `preservedFooterHtml` ফলব্যাক ও মোবাইল `padding-bottom: 84px` দিয়ে V3 ফুটার গায়েব হওয়ার সমস্যাটি স্থায়ীভাবে ঠিক করা হয়েছে।
    - **প্রোডাক্ট কার্ড এজ-টু-এজ ফ্রেম ফিক্স (`assets/css/style.css`, `assets/css/template-v3.css`):** `.product-img-wrap img` ও `.v3-mega-img img`-এ `object-fit: contain; padding: 6px`-এর বদলে `object-fit: cover; object-position: center; padding: 0; display: block;` দেওয়া হয়েছে, যাতে পোর্ট্রেট/মিশ্র-রেশিও প্রোডাক্ট ছবির দুই পাশে ফাঁকা ধূসর ব্যান্ড না থাকে।
    - **ব্যানার অ্যারো `z-index`, আউটবাউন্ড URL ও ফটো-লকড এরিয়া হটস্পট (`assets/css/style.css`, `assets/js/template-v3.js`, `index.html`):** `.slider-btn` (`10→40`) ও `.slider-dots` (`5→40`) ব্যানার লিংকের (`z-index: 20`) ওপরে তোলা হয়েছে এবং `event.stopPropagation()` যুক্ত হয়েছে, যাতে অ্যারো/ডটে ক্লিক করলে লিংকে না চলে যায়। `resolveBannerLink()`/`resolveV1BannerLink()` এখন ইন্টারনাল পাথ (`/shop?...`) ও আউটবাউন্ড URL (`https://...`, `facebook.com/...`, `target="_blank" rel="noopener noreferrer"`) আলাদাভাবে শনাক্ত করে। `window.syncBannerAreaLinks()` প্রকৃত `object-fit: cover` ইমেজ ফ্রেমের ওপর `(X%, Y%, W%, H%)` এরিয়া হটস্পটকে পিক্সেল-লক রাখে যাতে মোবাইল ও পিসি দুটোতেই ছবির ঠিক জায়গায় ক্লিক কাজ করে। *(অ্যাডমিন সোর্স `redesign-admin-dashboard-ui/src/pages/Storefront.tsx` ও `store.tsx`-এ ভিজ্যুয়াল ড্র্যাগ এরিয়া মার্কার ও JSON সিরিয়ালাইজেশন লোকালি আপডেট করা হয়েছে।)*
    - **ইন-ডিভাইস অটো-WebP আপলোড ও ১-ক্লিক সেম-URL R2 কম্প্রেশন (`functions/api/r2-upload.js`, `redesign-admin-dashboard-ui/src/lib/api.ts`, `Products.tsx`, `assets/js/image-webp.js`, `checkout.html`):** অ্যাডমিন ও স্টোরফ্রন্ট (`checkout.html` পেমেন্ট স্ক্রিনশট)-এর সব নন-SVG/নন-GIF ফটো আপলোডের আগেই ব্রাউজারে `.webp` (`1280px @ 0.82`) হয়; `api.ts` এখন আসল `/api/r2-upload` এন্ডপয়েন্ট ব্যবহার করে। `r2-upload.js`-এ `GET ?inspect_urls=...`, `GET ?proxy_url=...`, ও `POST overwrite_url` যোগ করা হয়েছে; প্রোডাক্ট এডিট মোডালে আনকমপ্রেসড R2 ছবি থাকলে **1-Click Compress to WebP** ব্যানার দেখায় এবং **URL অপরিবর্তিত রেখে** একই R2 কী ওভাররাইট করে পুরোনো ফাইল রিপ্লেস/ডিলিট করে।
    - **কাস্টমার ভিডিও রিভিউ, ভার্টিক্যাল কুপন টিকার ও SEO `VideoObject` (`functions/api/public-data.js`, `redesign-admin-dashboard-ui/src/pages/VideoReviews.tsx`, `assets/css/template-v3.css`, `assets/js/template-v3.js`, `index.html`, `assets/js/i18n.js`):**
      - নতুন D1 টেবিল `customer_videos` (`id, title, video_url, sort_order, is_active, created_at` — অ্যাডমিন ওপেন/সেভ করার সময় স্বয়ংক্রিয়ভাবে `CREATE TABLE IF NOT EXISTS` হয়)।
      - `functions/api/public-data.js`-এ আলাদা এজ-ক্যাশড চাঙ্ক `?chunk=videos` (`s-maxage=3600`, `X-Cache-Mode: edge-1h`, টেবিল না থাকলেও `200 OK` ও `videos: []`); ফলে Chunk 0 (প্রাথমিক ২০টি প্রোডাক্ট) ভারী হয় না এবং `<=20` প্রোডাক্টের ছোট স্টোরেও (যেখানে `?chunk=1` কল হয় না) ভিডিও লোড হয়।
      - অ্যাডমিন প্যানেলে `Marketing → Video Reviews` (`#/video-reviews`) যুক্ত হয়েছে: Title + Video URL (YouTube, Shorts, Vimeo, Facebook, Direct MP4), লাইভ থাম্বনেইল প্রিভিউ, `↑`/`↓` রিঅর্ডার, **Reset Order**, Active টগল ও ডিলিট।
      - V3 অফার বারে (`.v3-oc-bar`) কুপন পিলটি আরও কম্প্যাক্ট করা হয়েছে এবং একাধিক পাবলিক কুপন থাকলে প্রতি `3.2s` পর উল্লম্বভাবে (উপর-নিচে) স্লাইড করে (ক্লিক করলে বর্তমান কুপন কপি হয়)। তার পাশেই **Customer Videos** বাটন স্থায়ীভাবে থাকে (কুপন না থাকলেও দেখায়)। নিচে YouTube-স্টাইল `#v3CustomerVideos` গ্রিডে ১৬:৯ থাম্বনেইল + প্লে বাটন + টাইটেল দেখায় (খালি থাকলে `"Currently no video published yet"` / `"এখনো কোনো ভিডিও পাবলিশ করা হয়নি"`), প্লে মোডাল ওপেন করে, এবং `<head>`-এ Google SEO **`ItemList` / `VideoObject` JSON-LD** (`#rxVideoReviewsJsonLd`) যুক্ত করে।
    - **পার্মানেন্ট DB প্রোভাইডার গেটিং (`index`, `shop`, `product`, `cart`, `checkout`, `track`, `success`, `policies`):** প্রতিটি সক্রিয় স্টোরফ্রন্ট HTML পেজে এখন শুধু `CONFIG.DB_PROVIDER === 'supabase'` হলেই Supabase এবং `CONFIG.DB_PROVIDER === 'appwrite'` হলেই Appwrite SDK লোড হয়; `cf_db` সাইটে অন্য কোনো ডাটাবেসে `0` নেটওয়ার্ক কল যায়।
    - **এক্সপ্যান্ডেবল ফ্লোটিং সাপোর্ট ডক ও অন-ডিমান্ড Gemini Live AI Copilot (`assets/js/whatsapp-float.js`, `assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css`, `functions/api/ai-live-token.js`, `functions/api/public-data.js`, `redesign-admin-dashboard-ui/src/pages/Settings.tsx`):**
      - অ্যাডমিন `Settings → Social & contact → Floating Support Dock`-এ **WhatsApp**, **Telegram** (ইউজারনেম বা নাম্বার অটো-ডিটেক্ট), **Direct Call**, **IMO** ও **Live AI Copilot** অন/অফ ও কন্টাক্ট সেট করা যায় (`ai_config.supportDock` → `/api/public-data`-এর `site_config.support_dock`-এ কোনো API কী ছাড়াই ১ ঘণ্টা ক্যাশ হয়ে যায়)। সব স্টোরফ্রন্ট পেজে (`/checkout` সহ, `/admin` বাদে) ইমোজিবিহীন আর্কিটেকচারাল বাটনে ক্লিক করলে অ্যানিমেশনসহ উপরের দিকে চ্যানেলগুলো খুলে যায়।
      - **বিল্ড-টাইম AI কী (০ Worker কল):** `build.js` এখন বিল্ডের সময় `GEMINI_LIVE_API_KEY` ও `GEMINI_LIVE_MODEL` `CONFIG`-এ বসায়, ফলে AI চ্যাট/কলে `/api/ai-live-token` Worker কল ছাড়াই সরাসরি Google Gemini Live WebSocket চলে (`CONFIG.GEMINI_LIVE_API_KEY` খালি থাকলেই কেবল `/api/ai-live-token` ফলব্যাক হয়)।
      - **ভয়েস বনাম লাইভ কল আলাদা ও ক্লিন টেক্সট:** কম্পোজারের মাইক বাটনটি (`#rxAiVoiceBtn`) শুধু **ওয়ান-শট ডিকটেশন** (`SpeechRecognition`) করে ১টি ক্লিন মেসেজ পাঠায়; আর হেডারের **`লাইভ কল`** বাটনটি (`#rxAiCallBtn`) টানা বাই-ডাইরেকশনাল সার্ভার-সাইড VAD কল চালায় এবং চ্যাট লগ না ভরে স্ট্যাটাস বারে শুধু লাইভ অবস্থা (`"শুনছি..."`, `"উত্তর বলছে..."`) দেখায়। `cleanDisplayText()` সব `*`, `#`, ব্যাকটিক ও বাড়তি কোটেশন মুছে দেয়।
      - **মেইন + সাব-ব্র্যান্ড SSR SEO ফিক্স ও ১-ঘণ্টা এজ-ক্যাশিং (`functions/_lib/brand.js`, `functions/[brand]/index.js`, `functions/[brand]/[[path]].js`, `functions/_lib/render-home.js`, `render-product.js`, `render-shop.js`, `policies.js`, `return-policy.js`, `team.js`, `sitemap.xml.js` + Cloudflare Cache Ruleset):** আগে `[brand]/index.js`-এ `isReservedSlug` → `context.next()` হওয়ায় মেইন সাইটের `/product?id=...` ও `/shop` কখনোই SSR হতো না (শুধু `<title>Product Details</title>` ও `Loading...` যেত)। এখন `[brand]/index.js` ও `[[path]].js`-এ `GET`/`HEAD` পাবলিক SEO রুট (`product`, `shop`, `policies`, `return-policy`, `team`, `sitemap.xml`, `robots.txt`) সরাসরি SSR ফাংশনে ডেলিগেট হয়, `applyEdgeCacheHeaders()` (`s-maxage=3600`, `CDN-Cache-Control`, `?nocache=1` বাইপাস; `404`-এ `300s`) যুক্ত হয়েছে, `sitemap.xml.js` `resolveProductCanonicalBrand()` দিয়ে ০-রিডাইরেক্ট ক্যানোনিকাল URL দেয়, এবং `ranonex.shop` Cloudflare Zone Cache Ruleset মেইন ও সাব-ব্র্যান্ড উভয় পাবলিক পেজ/ডেটা ক্যাশ করে ও ট্রানজ্যাকশনাল/অ্যাডমিন বাইপাস করে।
      - **এজেন্টিক AI Copilot আপগ্রেড (`assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css`, `assets/js/whatsapp-float.js`, `functions/api/verify-promo.js`, `functions/api/public-data.js`, `redesign-admin-dashboard-ui/src/pages/Settings.tsx`, `index/shop/product/checkout/cart/track.html` — `?v=20261225b`):** ডিফল্ট `gemini-3.8-live` WebSocket (`realtimeInput.audio` + সরাসরি সার্ভার-সাইড VAD) এবং `gemini-3.5-flash-lite` REST। নতুন ফিচার: (১) **রেফারেন্স-ভিডিও ২-স্টেট অ্যানিমেশন** (AI বললে **Siri Glowing Wave Sphere**, আর Idle/User/Thinking/Success/Alert-এ **Neon AI Robo Face** ব্লিংকিং চোখসহ), (২) **`track_my_order`** (সেশন ক্যাশ + লাইভ ট্র্যাক পেজ বাটনসহ), (৩) **লোকাল মাল্টি-প্রোফাইল অটোফিল** (`__rx_customer_profiles_v1` — নাম/ফোন/ঠিকানা সেভ রেখে পরবর্তী অর্ডারে কোনটি ব্যবহার করবে জিজ্ঞেস করে), (৪) **প্রাইভেট AI বার্গেইনিং ডিসকাউন্ট** (`RXAI<amount>` সার্ভার-ভেরিফায়েড, শুধু প্রোডাক্ট সাবটোটালের ওপর — ডেলিভারি চার্জে নয়; ডিফল্ট ম্যাক্স `৳50`, `ai_config.maxAiDiscount`), (৫) চ্যাটের ভেতর **মিনি প্রোডাক্ট কার্ড (`show_mini_cards`)** (`+ কার্ট` ও `পূর্ণরূপ`), (৬) ফোনেটিক বাংলা সার্চ ও পেন্ডিং প্রোমো অটো-অ্যাপ্লাই (`__rx_pending_ai_promo`)। নতুন **`run_task_plan` টাস্ক সিস্টেম ও Website↔AI ACK প্রোটোকল** (লাইভ `.rx-ai-task-card` অগ্রগতি কার্ডসহ) একাধিক ধাপের নির্দেশ (`fill_personal_info` → `advance_step` → `fill_delivery_address` → `apply_coupon` (`apply_promo_code`) ইত্যাদি) ক্রমানুসারে চালিয়ে প্রতিটি ধাপের `success`/`skipped`/`failed` ACK AI-কে ফেরত দেয় (২-স্টেপ ও ৩-স্টেপ উভয় চেকআউটে পেমেন্ট স্টেপ হার্ড-ব্লক)। পিসিতে (`>= 1024px`) সাইড প্যানেলটি স্প্লিট-স্ক্রিন পুশ লেআউটে (`padding-right: 400px`) ডিফল্টভাবে আইডল ওপেন থাকে (০ অটো API কল)।
      - **AI শপিং নির্ভুলতা, আনলিমিটেড প্রোডাক্ট ভিউ, ইন-ডিভাইস QR ও পেমেন্ট সুরক্ষা (`assets/js/ai-live-copilot.js`, `shop.html`):** `select_variant` ও `buy_now_or_add_to_cart` এখন `product.html`-এর `window.currentQty` + `#qtyInput` দুটোই সিঙ্ক করে এবং যেকোনো পেজ (হোম/শপ/কার্ট) থেকেই সরাসরি `localStorage[CONFIG.CART_KEY]`-এ সঠিক পরিমাণ/কালার/সাইজ যোগ করে। `search_products`/`show_products`-এ ১০টি আইটেমের কৃত্রিম সীমা তুলে `limit=0` (সব ম্যাচিং পণ্য) ও `sort` (`popular` | `price_low` | `price_high` | `sale`) যুক্ত হয়েছে; `/shop`-এর `#aiPicksBanner`-এ **Copy Link**, `"আরও পণ্য দেখুন"` লিংক ও **ইন-ডিভাইস Canvas QR Code মোডাল** (মাঝে স্টোর লোগো ও নিচে স্টোর URL, ০ এক্সটার্নাল API/Worker কল) যোগ করা হয়েছে। `fill_checkout_form` এখন `await loadBdLocationsData()` দিয়ে বিভাগ→জেলা→উপজেলা লোড নিশ্চিত ও যাচাই (`actually_selected`) করে, ২-স্টেপ/৩-স্টেপ মোড আলাদা বোঝে, এবং **পেমেন্ট স্টেপে (Step 2/3)** যেকোনো AI হস্তক্ষেপ হার্ড-ব্লক করে।
      - **হেল্প নাজ ও স্ট্যাকড মিনিমাইজড AI অর্ব:** সাপোর্ট বাটনের উপরে স্টোর-ভাষাভিত্তিক ডিসমিসযোগ্য `"সাহায্য লাগবে?"` / `"Need help?"` পপআপ থাকে। AI সেশন মিনিমাইজ করলে সেটি `#rxDockAiSlot`-এ সাপোর্ট মেনুর ঠিক উপরে থাকে; সাপোর্ট বাটনে ক্লিক করলে CSS `grid-template-rows` অ্যানিমেশনে মেনুটি খুলে মিনিমাইজড AI বাটনটিকে স্মুথলি উপরে ঠেলে দেয়।
      - **আর্কিটেকচারাল লাইট-মোড UI ও ফুল সাইট টুল অ্যাক্সেস:** বাংলা/ইংরেজি সিলেক্টর, পিসিতে ডকড রাইট সাইড-প্যানেল, মোবাইলে কলাপসিবল ফ্লোটিং বাবল ও লাইভ কন্টেক্সচুয়াল প্রসেস স্ট্যাটাস পিল; টুলসমূহ: `search_products`, `highlight_products` (`#1/#2/#3` স্পটলাইট), `open_product`, `compare_products`, `select_variant`, `buy_now_or_add_to_cart`, `get_bd_locations` (বাংলা/ইংরেজি `"কুমিল্লা সদর"` ম্যাচিং), `fill_checkout_form` (২-স্টেপ ও ৩-স্টেপ উভয় চেকআউট সমর্থিত), `advance_checkout_step` ও `navigate_page`। `sessionStorage['__rx_ai_session']` দিয়ে পেজ পরিবর্তনেও সেশন চালু থাকে।
  - SQL-লেভেল `LIMIT/OFFSET` চাঙ্কিং (প্রথম রিকোয়েস্টে ২০টি, এরপর চাঙ্কে ১০০টি করে) এবং `index.html` / `shop.html`-এ ৭ লেন প্যারালাল লোডিং চালু আছে।
  - **প্রয়োজনীয় D1 ইনডেক্স (৭টি):** `products(is_active, is_featured DESC, created_at DESC)`, `products(slug)`, `products(sku)`, `product_categories(category_id, product_id)`, `product_categories(product_id)`, `products(brand_id, is_active)`, `orders(created_at DESC)` — নতুন সাইটে D1 Console-এ একবার চালাতে হয়।
  - **Cloudflare Dashboard সেটআপ:** (১) Rule 1 (`Eligible for cache` → `/api/public-data`, `/api/public-reviews` ও পাবলিক পেজ, `?nocache=1` বাদে; Edge TTL: *Use cache-control header if present, bypass cache if not*), (২) Rule 2 (`Bypass cache` → `/checkout`, `/api/checkout-data`, `/api/save-order`, `/api/verify-promo`, `/admin`), (৩) *Caching → Configuration → Browser Cache TTL* অবশ্যই **`Respect Existing Headers`** রাখতে হবে।
- **AlwaysData Go / PHP ব্যাকএন্ড প্রক্সি ও সাইলেন্ট ফলব্যাক:**
  - `proxy-hosting-go/` (Go priority-queue + RAM cache, নিজস্ব `.env` অটো-লোডসহ D1 + Auth) এবং `proxy-hosting/index.php` ব্যবহার হয় লাইভ চেকআউট (`/checkout-data`), কুপন যাচাই (`/verify-promo`), অর্ডার ট্র্যাক, লাইভ সার্চ (`/search-products`), ও অ্যাডমিন কাজের জন্য; `checkout.html`-এ AlwaysData ব্যর্থ হলে নীরবে Cloudflare Functions ফলব্যাক করে (`[Route: CF Backup]` টেলিগ্রাম অ্যালার্টে দেখায়) এবং বাংলাদেশ লোকেশন API (`bdapis.com`) সরাসরি ব্রাউজার থেকে প্যারালালভাবে কল হয়।
  - `proxy-hosting-go/staff.go`, `admin_crud.go`, `auth.go` ও `main.go`-এ এখন `/staff`, `/staff-logs`, `/master-security`, Staff login এবং ৭টি অ্যাডমিন/স্টোরফ্রন্ট CRUD রুট (`/update-settings`, `/add-product`, `/update-product`, `/delete-product`, `/update-order`, `/delete-order`, `/brands`) সম্পূর্ণ নেটিভ Go-তে চলে (`PRIVATE_DATA_DIR` বা `<binary-dir>/.ranonex_private/*.json` + D1), তাই `UPSTREAM_PHP_URL` ছাড়াও AlwaysData User Program সাইটে (যেমন `piyeshproject.alwaysdata.net`) `503` এরর ছাড়াই পুরো অ্যাডমিন প্যানেল কাজ করে। (বাইনারি রিপ্লেস করার পর AlwaysData Sites প্যানেল থেকে **Restart** করতে হয়।)
  - `checkout.html`-এ `normalizeDeliveryZone()` ও `resolveDeliveryCharge()` দিয়ে D1-এর JSON স্ট্রিং `delivery_zones.districts` (`'[]'`, `'["Dhaka"]'`) পার্সিং ও জেলার বানান অ্যালিয়াস (`Chattogram↔Chittagong` ইত্যাদি) ঠিক করা হয়েছে (আগে হার্ডকোডেড `৳১২০` ওভাররাইড করত)।
  - ⚠️ **মাল্টি-সাইট সতর্কতা:** [build.js](build.js#L29)-এ `PROXY_API_URL` env var না দিলে ডিফল্টভাবে `https://ranonex1.alwaysdata.net` বসে যায় — নতুন ক্লায়েন্টের Pages সেটিংসে অবশ্যই তার নিজস্ব `PROXY_API_URL` দিতে হবে।
- **SEO ডুপ্লিকেট-ডোমেইন ৩0১ রিডাইরেক্ট:**
  - `functions/_lib/brand.js`-এর `redirectDuplicateHostPath()` ও `functions/[brand]/` (`[[path]].js`, `index.js`, `shop.js`, `product.js`) ডোমেইন নাম ডুপ্লিকেট হওয়া URL (যেমন `/ranonex.shop/shop.html?cat=...`) `resolveBrand`-এর আগেই `HTTP 301` দিয়ে আসল ক্লিন রুটে (`/shop?cat=...`) পাঠায় (`404.html`-এও ক্লায়েন্ট ফলব্যাক আছে)।
- **নতুন ফিচার ও প্যাকেজিং (ফাংশন-চালিত রানটাইম ফ্ল্যাগ):**
  - `assets/js/feature-flags.js`, `functions/_lib/feature-flags.js`, `rx-flag-studio.html`, এবং `admin/rx-flag-studio.html`-এ মোট **৯৮টি ফিচার ফ্ল্যাগ** (এর মধ্যে ১৪টি `Recently Added (New)` গ্রুপে: `tv3`, `p3d`, `arvr`, `lsrc`, `wafl`, `pver`, `rpol`, `zoom`, `gobe`, `chnk`, `ck2s`, `ibn`, `dred`, `ecch`)।
  - `functions/api/public-data.js`-এর `site_config.features` (প্রাথমিক কল ও `chunk=1` উভয়তেই `feature_flags_raw`সহ) থেকে Cloudflare Functions সরাসরি `env.FEATURE_FLAGS` মূল্যায়ন করে সার্ভ ও এনফোর্স করে; `build.js`-এর `window.hasFeature()` পুরোনো/মিসম্যাচড `localStorage['rx_site_config']` অটো-ইগনোর করে যাতে `all` দিলে সব ৯৮ ফিচার সাথে সাথে আনলক হয় এবং `ex(...)` দিলে শুধু বাদ দেওয়া ফিচারই লক থাকে।
  - **Android Admin App (`admin-app/`):** `/api/public-data`-এর লাইভ `site_config.features` সিঙ্ক করে; লকড ফিচারগুলো লুকানোর বদলে `🔒 Locked` ব্যাজ ও প্যাকেজ আপগ্রেড ডায়ালগ দেখায় এবং ওই মডিউলগুলোর SQL ডেটা ফেচ ও অ্যাকশন সম্পূর্ণ বন্ধ রাখে (Production Release APK: `admin-app/releases/com.ranonex.admin-v1.0.0-release.apk`)।
  - **Web Admin Panel (`redesign-admin-dashboard-ui/src/` → `admin/index.html`):** `/api/public-data?chunk=1` থেকে লাইভ `site_config.features` সিঙ্ক করে (`lib/features.ts`), সাইডবার ও Command Palette-এ লকড মডিউলগুলোকে `Locked` ব্যাজসহ দৃশ্যমান রাখে (`Layout.tsx`, `CommandPalette.tsx`), লকড রুটে `"This feature is not available on this package"` + আপগ্রেড বার্তা দেখায় (`App.tsx`), এবং `store.tsx`-এ লকড টেবিল ও স্টাফ এন্ডপয়েন্টে D1/API ডেটা ফেচ সম্পূর্ণ বাদ দেয়।
  - **Admin Orders TDZ ক্র্যাশ ফিক্স, `PageErrorBoundary` ও `admin/*.html` সিঙ্ক (26 Dec 2026):** `Orders.tsx`-এ ৩০-দিনের অটো-ডিলিট `useEffect`-এর dependency array-তে থাকা `canDelete` (ও `canEdit`) হুকগুলোর নিচে ডিক্লেয়ার থাকায় `/admin/#/orders` ওপেন করলে TDZ `ReferenceError` হয়ে সাইডবারসহ পুরো অ্যাডমিন সাদা হয়ে যেত — ডিক্লারেশনগুলো উপরে সরানো হয়েছে। `App.tsx`-এ `PageErrorBoundary` (`key={resolvedPath}`) যোগ করা হয়েছে যাতে ভবিষ্যতে কোনো পেজ এরর হলে সাইডবার/লেআউট অক্ষত থাকে। `nav.tsx` থেকে মৃত `/fraud-chack.html` লিংক (`functions/fraud-chack.html.js` এখন ৪0৪ রিটার্ন করে) সরানো হয়েছে এবং `redesign-admin-dashboard-ui/dist/index.html` বিল্ড করে `admin/index.html` ও ১৯টি লিগ্যাসি SPA রাউট কপি (`orders.html`, `products.html`, ইত্যাদি; `demo-id-card.html`/`salary-slip.html`/`rx-flag-studio.html` বাদে) সিঙ্ক করা হয়েছে।
  - **Admin Dual-Live AI System — Phases 1–4 (27 Dec 2026, STRICT 2-model policy + Zero-Delete):** শুধুমাত্র **`gemini-3.8-live`** (Global Live Call & Multitask) এবং **`gemini-4-live`** (Page-Specific Deep Studios — প্রতি টাস্কে ফ্রেশ শর্ট-লিভড WebSocket) দিয়ে সম্পূর্ণ অ্যাডমিন AI আর্কিটেকচার তৈরি ও ডিপ্লয় করা হয়েছে।
    - **Master Key & Core (`adminAi.ts`, `proxy-hosting-go/auth.go`, `functions/api/ai-live-token.js`, `Login.tsx`, `App.tsx`, `Settings.tsx`):** `MASTER_AI_API_KEY` → `GEMINI_LIVE_API_KEY` → `GEMINI_API_KEY` ইন-মেমরি ডেলিভারি, `Settings.tsx`-এর ম্যানুয়াল API Key বক্স অপসারণ, **Test 3.8 Live & 4 Live** হ্যান্ডশেক এবং **AI Brain, Rules & Teachable Templates** (`settings.ai_config.adminCopilot`)।
    - **Non-Destructive Tool Registry & Global Copilot (`adminAiTools.ts`, `AdminAiCopilot.tsx`, `Layout.tsx`):** ৯টি ইন-মেমরি রিড/অ্যানালিটিক্স টুল (`0` D1 কল, `<5ms`) ও ৫টি কনফার্মেশন-গেটেড নন-ডিলিট প্রপোজাল টুল (`Approve/Cancel` কার্ড)। **কঠোর নিরাপত্তা:** কোনো ডিলিট/রিমুভ/পার্জ অনুমতি নেই, এবং ডিফল্টভাবে কোনো স্টোর সেটিংস পরিবর্তনের অনুমতি নেই (শুধু `propose_teach_ai_rule` ইউজার অ্যাপ্রুভালের পর `adminCopilot.learnedRules`-এ রুল যোগ করতে পারে); Staff/Developer রাইট সম্পূর্ণ ব্লকড।
    - **Page-Specific `gemini-4-live` Studios (`Products.tsx`, `Insights.tsx`, `Dashboard.tsx`, `Orders.tsx`, `Customers.tsx`):** `Products.tsx`-এ **AI Product Studio** (১ ক্লিকে নাম/SKU/প্রাইস/কস্ট/ভ্যারিয়েন্ট/প্রিমিয়াম HTML স্পেসিফিকেশন কার্ড/SEO অটো-ফিল + আসল `generateAIDesc`/`generateAISeo`), `Insights.tsx`-এ **AI Research Analyst** (সরাসরি লাইভ `ctx` ও `explore()` যুক্ত), এবং `Dashboard`/`Orders`/`Customers`-এ **AI Briefing**, **AI Triage**, ও **AI Win-Back** বাটন।
  - **`promos.rep_type` অটো-মাইগ্রেশন ও ডিফ-অনলি সিঙ্ক (`redesign-admin-dashboard-ui/src/store.tsx`, 27 Dec 2026):** `setSettings` এখন কেবল `repeat*` মান সত্যিই বদলালেই `promos` (`__REPEATED_CFG__`) রো আপডেট করে; পুরোনো D1 ডাটাবেজে `no column named rep_type` এরর হলে স্বয়ংক্রিয়ভাবে ৭টি `repeat` কলাম (`is_repeated_config`, `rep_type`, `rep_value`, `rep_cap`, `rep_expiry_days`, `rep_min_spend`, `rep_del_reward`) `ALTER TABLE` দিয়ে যোগ করে রিট্রাই করে।
  - **Dual-Live AI ল্যাটেন্সি ও অডিও রিস্যাম্পলিং ফিক্স (`adminAi.ts`, `ai-live-copilot.js`, `whatsapp-float.js` `?v=20261227a`, 27 Dec 2026):** অ্যাডমিন `GeminiLiveSession`-এ `downsampleTo16k()` যোগ করা হয়েছে (হার্ডওয়্যার `48kHz` মাইক ৩× স্লো যাচ্ছিল), উভয় ইঞ্জিনে ফাস্ট সার্ভার-সাইড VAD (`END_SENSITIVITY_HIGH`, `START_SENSITIVITY_HIGH`, `silenceDurationMs: 450`, `prefixPaddingMs: 120`), ছোট `2048` মাইক বাফার ও টাইট `contextWindowCompression` (`triggerTokens: 24000`, `targetTokens: 12000`) বসানো হয়েছে, এবং `gemini-4-live`-এ ডাবল WS হ্যান্ডশেক বন্ধ করতে `cachedDeepModality` যুক্ত করা হয়েছে।
  - **লাইভ-ভেরিয়েবল স্টোর SEO Keywords ও হোমপেজ `<h1>` (`render-product.js`, `render-home.js`, `Products.tsx`, 27 Dec 2026):** `settings.seo_keywords` এখন প্রতিটি প্রোডাক্টে SSR টাইমে লাইভ ভেরিয়েবল হিসেবে `<meta name="keywords">`, `Product` JSON-LD **`keywords`**, এবং `brand.alternateName` (প্রথম ৮টি ইউনিক অ্যালিয়াস — `Ranonex`/`RENONEX`/`রেনোনেক্স` সব বানান সাপোর্ট করে)-এ অটো ইনজেক্ট হয় (Settings বদলালেই সব প্রোডাক্ট অটো আপডেট হয়)। `Products.tsx`-এর SEO ট্যাবে ইনহেরিটেড স্টোর কি-ওয়ার্ডের লাইভ প্রিভিউ এবং `render-home.js`-এ সেমান্টিক `<h1 class="sr-only">` যুক্ত করা হয়েছে।
  - **সিস্টেম্যাটিক ৮-অক্ষরের AI বার্গেইন ভাউচার ও সার্ভার-সাইড গার্ড (`ai-live-copilot.js`, `checkout.html`, `verify-promo.js`, `save-order.js`, `proxy-hosting-go/handlers.go`, `proxy-hosting/index.php` `?v=20261227b`, 27 Dec 2026):** `RX<s1><s2><e1><e2><c1><c2>` চেকসামযুক্ত ৮-অক্ষরের কোডে (পুরোনো `RXAI<amt>` ফলব্যাকসহ) ধাপে ধাপে দামাদামি (`৳0 → ৳10 → ৳20 → ৳24/৳30 → max ৳50`, % নয়)। Cloudflare (`verify-promo`/`save-order`) ও AlwaysData (Go + PHP) দুই জায়গাতেই একই ৩টি শর্ত: (১) সর্বোচ্চ `maxAiDiscount` (ডিফল্ট `৳50`), (২) শুধু প্রোডাক্ট সাবটোটাল `>= ৳800` (মাল্টিপল প্রোডাক্ট মিলিয়ে, ডেলিভারি চার্জ ছাড়া), (৩) প্রতি ফোন নাম্বারে গত ৩০ দিনে ১ বার। *(Go প্রক্সি লাইভ করতে AlwaysData `ranonex1.alwaysdata.net`-এ বাইনারি রিবিল্ড/রিস্টার্ট প্রয়োজন।)*
    - **আলাদা AI ডিসকাউন্ট বক্স ও স্ট্যাকেবল মেইন কুপন (`checkout.html`, `functions/api/save-order.js`, `functions/api/verify-promo.js`, `assets/js/ai-live-copilot.js`, `whatsapp-float.js` `?v=20261227q`, 27 Dec 2026):** চেকআউটে মেইন প্রোমো বক্সের নিচে আলাদা **`#aiPromoBoxWrap` / `#aiPromoInput`** (`AI ডিসকাউন্ট কোড (AI Coupon)`) ও Order Summary-তে আলাদা **`#aiPromoLine`** যোগ করা হয়েছে। AI কুপন কোড (`RX......`/`RXAI...`) মেইন বক্সে দিলে তা ফিরিয়ে নিচের AI বক্সে দিতে বলে, এবং AI বক্সে সাধারণ কুপন দিলে উপরের মেইন বক্সে দিতে বলে। উভয় ডিসকাউন্ট একসাথে স্ট্যাক হয়ে অর্ডারে `promo_code: "MAIN + RX..."` ও `promo_discount: main + ai` হিসেবে সেভ হয়; `save-order.js` ও `verify-promo.js`-এ `+`-স্প্লিট করে ৩০-দিনের ফোন ক্যাপ যাচাই করা হয় (কোনো D1 স্কিমা পরিবর্তন ছাড়াই)।
    - **AI-রিভিলড কুপন বক্স, ইনলাইন চ্যাট টাস্ক, ২-ওয়ে কল/চ্যাট টগল ও পেমেন্ট স্টেপ রুল (`checkout.html`, `assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css`, `whatsapp-float.js` `?v=20261227r`, 27 Dec 2026):** `#aiPromoBoxWrap` ডিফল্টভাবে লুকানো থাকে এবং শুধু AI ভ্যালিড ডিসকাউন্ট বসালেই দৃশ্যমান হয় (সরালে বা `min_spend` না থাকলে আবার লুকিয়ে যায়)। আলাদা `#rxAiTaskBar` সরিয়ে টাস্ক চেকলিস্ট কার্ড সরাসরি চ্যাট স্ট্রিমে (`rx-ai-inline-task`) দেখানো হয়। লাইভ কলে ২-ওয়ে **`চ্যাটে ফিরুন` ↔ `কলে ফিরুন`** টগল (`#rxAiBackToCallBar` সহ, কল না কেটে) যুক্ত হয়েছে। পেমেন্ট স্টেপে কুপন/AI ডিসকাউন্ট অ্যাপ্লাই ও শুধু অ্যাভেইলেবল পেমেন্ট মেথডের নাম বলা অনুমোদিত; তবে পেমেন্ট মেথড সিলেক্ট, TrxID/প্রুফ, Place Order এবং মোবাইল/অ্যাকাউন্ট নাম্বার বা টাকার অংক নিজে থেকে বলা কঠোরভাবে নিষিদ্ধ।
    - **৳০ ডিসকাউন্ট ফিক্স, অ্যালগরিদমিক বাংলা/ইংরেজি লোকেশন ইঞ্জিন, ফিল অ্যানিমেশন ও ফ্লো ফিক্স (`functions/api/verify-promo.js`, `checkout.html`, `assets/js/ai-live-copilot.js`, `whatsapp-float.js` `?v=20261227s`, 27 Dec 2026):**
      - `verify-promo.js` এখন AI ভাউচারে `disc_type: "flat"`, `disc_val`, `discount`, `discount_value` ও `min_spend` একসাথে পাঠায় এবং `checkout.html` সব কয়টি ফিল্ড পড়ে — ফলে `৳0` ডিসকাউন্ট দেখানো বন্ধ হয়েছে।
      - হার্ডকোডেড জেলা তালিকা ছাড়াই `transliterateBanglaToLatin` + `phoneticSkeleton` + Levenshtein ফাজি ম্যাচিং (`resolveBdLocationFromText`) যুক্ত হয়েছে, যা ৮ বিভাগ, ৬৪ জেলা ও ৪৯৭ উপজেলায় বাংলা/ইংরেজি ভয়েস-টাইপিং ও পূর্ণ ঠিকানা (`"কুমিল্লা সদর দক্ষিণ"` → `Sadar Dakkhin` ইত্যাদি) স্বয়ংক্রিয়ভাবে বিশ্লেষণ করে এবং কনফিউশন থাকলে কাস্টমারকে জিজ্ঞাসা করে।
      - `animateFillField` দিয়ে চেকআউট ফর্মে স্মুথ টাইপিং, ইন্ডিগো গ্লো (`rx-ai-field-filling`) ও সবুজ কনফার্মেশন ফ্ল্যাশ (`rx-ai-field-filled`) যুক্ত হয়েছে।
      - `/checkout`-এ যাওয়ার আগে নাম/ফোন/ঠিকানা চাওয়া নিষিদ্ধ; `checkout_steps` (`2` বনাম `3`) অনুযায়ী স্বয়ংক্রিয় স্টেপ অ্যাডভান্স চলে; এবং পেমেন্ট স্টেপে AI শুধু প্রোমো/AI ডিসকাউন্টই চালাতে পারে (দামাদামির পর ৳১০/৳২০ নয়, শান্তভাবে সরাসরি সর্বোচ্চ `maxAiDiscount`, ডিফল্ট `৳50`)।
    - **NOVA (`নোভা`) নামকরণ ও ক্লায়েন্ট-সাইড গেসিং সম্পূর্ণ বন্ধ (`assets/js/ai-live-copilot.js`, `whatsapp-float.js` `?v=20261228a`, 28 Dec 2026):** স্টোরফ্রন্ট AI অ্যাসিস্ট্যান্টের নাম **`NOVA` / `নোভা`** সেট করা হয়েছে (হেডার টাইটেল, স্বাগত বার্তা, `Direct Call` বাটন লেবেল, `aria-label` ও সিস্টেম প্রম্পটে)। `SpeechRecognition`-এ `interimResults: false` করা হয়েছে (শুধু `isFinal` টেক্সট পাঠানো হয়), Live VAD-এ `END_SENSITIVITY_LOW` ও `silenceDurationMs: 900` দেওয়া হয়েছে যাতে গুগল সার্ভার পুরো কথা শুনে প্রসেস করে, `fill_checkout_form` থেকে ক্লায়েন্ট-সাইড অটো-ইনফারেন্স সরানো হয়েছে (সার্ভার যা স্পষ্টভাবে পাঠায় ঠিক সেটাই বসায়), এবং সিস্টেম প্রম্পটে **`Rule 0: ZERO GUESSING`** যোগ করা হয়েছে।
  - **স্প্লিট-স্ক্রিন অ্যাডমিন Dual-Live AI, নন-ইন্টারাপ্ট VAD ও স্ট্রিক্ট ক্যাটালগ সার্চ (`adminAi.ts`, `adminAiTools.ts`, `AdminAiCopilot.tsx`, `Layout.tsx`, `assets/js/ai-live-copilot.js`, `whatsapp-float.js` `?v=20261227c`, 27 Dec 2026):**
    - **দুটি আলাদা AI একসাথে চালু:** `AdminLiveCallDock` (`gemini-3.8-live`) ও `AdminPageAiDrawer` (`gemini-4-live`) সম্পূর্ণ আলাদা কম্পোনেন্টে ভাগ করা হয়েছে; ডেস্কটপে Global Live Call খুললে পুরো অ্যাডমিন পেজ (`lg:pr-[360px]`) বাম দিকে সরে যায় যাতে কোনো বাটন চাপা না পড়ে, এবং `Page AI` তার বাম পাশে (`lg:right-[376px]`) একসাথে ব্যবহার করা যায়।
    - **লাইভ ফ্রেশ ডেটা সিঙ্ক ও এক্সপ্যান্ডেড নন-ডিলিট টুলস:** `createAdminToolExecutor` এখন গেটার `() => storeRef.current` নেয় (অপেক্ষমাণ `loading` হলে সর্বোচ্চ ৪s ওয়েট করে) এবং লোডিং শেষ হলে চলমান লাইভ কলে `sendContextNote()` দিয়ে লাইভ কাউন্ট পাঠায়। `navigate_admin_page` বাংলা/ইংরেজি অ্যালিয়াস সাপোর্ট করে; সাথে Approve/Cancel-গেটেড `propose_update_product`, `propose_create_product`, `propose_toggle_item_active`, `propose_create_category`, ও `propose_update_delivery_zone` যোগ হয়েছে (**শূন্য ডিলিট ও শূন্য সাধারণ সেটিংস পরিবর্তন অপরিবর্তিত**)।
    - **নয়েজ ইন্টারাপশন বন্ধ (`NO_INTERRUPTION` + লো-সেনসিটিভিটি VAD):** অ্যাডমিন ও স্টোরফ্রন্ট দুই লাইভ ইঞ্জিনেই `activityHandling: "NO_INTERRUPTION"`, `START_SENSITIVITY_LOW`, AI বলার সময় মাইক আপলিঙ্ক সাপ্রেশন, `activeSources` শেষ না হওয়া পর্যন্ত `interrupted` গার্ড ও হালকা RMS (`0.008`) নয়েজ গেট যুক্ত হয়েছে।
    - **হার্ডকোডেড `SYNONYMS` অপসারণ ও সৎ প্রোডাক্ট সার্চ:** `ai-live-copilot.js`-এর `filterProductsByQuery` এখন শুধু প্রোডাক্টের পরিচয় ফিল্ডে (`name`, `category_name`, `tags`, `sku`, `slug`) স্ট্রিক্ট ম্যাচ করে; ম্যাচ না হলে `not_found: true` ফেরত দেয় এবং কখনোই সম্পর্কহীন পণ্য (যেমন AirPods চাইলে Watch) দেখায় না।
    - **স্টোরফ্রন্ট AI স্ট্রিক্ট ২-মডেল লক (`assets/js/ai-live-copilot.js`, `whatsapp-float.js` `?v=20261227d`, 27 Dec 2026):** অ্যাডমিন প্যানেলের মতোই কাস্টমার স্টোরফ্রন্টেও **শূন্য ফলব্যাকসহ** শুধু দুটি মডেল লক করা হয়েছে: **লাইভ কল** = `gemini-3.8-live` (WS ONLY; `CONFIG.GEMINI_LIVE_MODEL` ওভাররাইড ইগনোরড), **টেক্সট মেসেজ** = `gemini-4-live` (প্রতি মেসেজে ফ্রেশ শর্ট-লিভড WS, ক্যাশড `TEXT`/`AUDIO` মোডালিটি, `TOOL_DECLARATIONS` লুপ), এবং রিড-অ্যালাউড TTS-এ ব্রাউজার `SpeechSynthesis`। `gemini-3.5-flash-lite`, `gemini-2.5-flash-native-audio-preview-12-2025`, ও `gemini-3.8-flash-lite-tts` সম্পূর্ণ অপসারিত।
    - **কল চলাকালীন ইনপুট লক, কম্প্যাক্ট সামারি ও `maxAiDiscount` পার্সিস্টেন্স (`types.ts`, `store.tsx`, `Settings.tsx`, `AdminAiCopilot.tsx`, `assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css`, `whatsapp-float.js` `?v=20261227e`, 27 Dec 2026):**
      - অ্যাডমিন ও স্টোরফ্রন্ট দুই জায়গাতেই লাইভ কল চলাকালীন টেক্সট মেসেজ ইনপুট (ও স্টোরফ্রন্ট ভয়েস ডিক্টেশন) লক থাকে; কল এন্ড হলে টাইপ করা যায়।
      - প্রতিটি মেসেজ (`gemini-4-live`) ও নতুন লাইভ কলে (`gemini-3.8-live`) পুরো চ্যাট/কল হিস্ট্রি পাঠানোর বদলে **কম্প্যাক্ট রোলিং সামারি** (`<= 700 chars`, `buildCompactSummary`) যায় এবং কল শেষ হলে `resumptionHandle` ক্লিয়ার হয়।
      - `store.tsx`-এ `maxAiDiscount` পড়া/সেভ (`ai_config.maxAiDiscount`) ফিক্স করা হয়েছে (আগে রিফ্রেশে `50`-এ ফিরে যেত), এবং `getAiMaxDiscount()` অতিরিক্ত কোনো রিকোয়েস্ট ছাড়াই Chunk 0 (`window.__rxSiteConfig` → `__fbr_master_json_5m_*` → `rx_site_config`) থেকে মান নেয়।
    - **ফুল কল স্ক্রিন মোড ও AI ভাউচার ভেরিফিকেশন ফিক্স (`assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css`, `checkout.html`, `functions/api/verify-promo.js`, `functions/api/save-order.js`, `whatsapp-float.js` `?v=20261227f`, 27 Dec 2026):**
      - লাইভ কল চালু হলে `#rxAiPanel.call-screen-mode` চ্যাট লগ, কম্পোজার, স্ট্যাটাস বার ও টপ কল বার সম্পূর্ণ লুকিয়ে দিয়ে ফুল-প্যানেল Orb কল স্ক্রিন ও **Mute / End Call** বাটন দেখায়।
      - `checkout.html`-এ ৮-অক্ষরের AI ভাউচার (`RX......` / `RXAI...`) এখন পুরোনো/আন-রিস্টার্টেড AlwaysData বাইনারিতে না গিয়ে সরাসরি Cloudflare `/api/verify-promo` ও `/api/save-order`-এ ভেরিফাই/সেভ হয়, এবং `encodeAiBargainCode`/`decodeAiBargainCode` ক্যাপ `500` → `1200` করা হয়েছে।
    - **পার্মানেন্ট Eye-Orb বাটন ও মোবাইল ১-ট্যাপ Direct AI Call (`assets/js/whatsapp-float.js`, `assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css` `?v=20261227g`, 27 Dec 2026):**
      - সাপোর্ট মেনুর ভেতর থেকে AI অপশনটি সরিয়ে দিয়ে **সাপোর্ট বাটনের ঠিক উপরে** পার্মানেন্টভাবে **চোখওয়ালা Eye-Orb** (`#rxAiBubbleBtn`) বসানো হয়েছে (০ অটো API/WS কল)।
      - মোবাইল ও ছোট স্ক্রিনে (`< 1024px`) তার সাথেই একটি পার্মানেন্ট **`📞 AI` বাটন** (`#rxAiDirectCallBtn`) থাকে — ক্লিক করলে কোনো পপআপ বা প্যানেল ছাড়াই **সরাসরি `gemini-3.8-live` ভয়েস কল** কানেক্ট/ডিসকানেক্ট হয়।
    - **কমপ্যাক্ট অর্ব, ভয়েস-লাউডনেস জুম ও Telegram-স্টাইল সবুজ ওয়েভ (`assets/js/whatsapp-float.js`, `assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css` `?v=20261227h`, 27 Dec 2026):** Eye-Orb বাটন `58px` → `44px` (`42px` মোবাইল), Support FAB `52px` → `46px` (`44px` মোবাইল), এবং ইউজারের কণ্ঠের জোরে অর্ব স্মুথভাবে `1.0x → 1.42x` জুম হয়; ব্যাকগ্রাউন্ডে নীরব অবস্থায় অদৃশ্য ও জোরে কথা বললে ফুটে ওঠা ২-লেয়ার **Telegram BlobDrawable-স্টাইল সবুজ অর্গানিক ওয়েভ** (`#rxAiWaveCanvas`) যুক্ত হয়েছে।
    - **VAD কন্টিনিউয়াস-সাইলেন্স PCM ও `gemini-4-live` ডাইরেক্ট `AUDIO` ফিক্স (`adminAi.ts`, `assets/js/ai-live-copilot.js`, `whatsapp-float.js` `?v=20261227i`, 27 Dec 2026):** `gemini-4-live` `["TEXT"]` রিজেক্ট করে (`1007`) এবং সিঙ্গল-ইউজ এফিমেরাল টোকেন নষ্ট করত — এখন অ্যাডমিন ও স্টোরফ্রন্ট দুই জায়গাতেই সরাসরি `["AUDIO"]` + `outputAudioTranscription` দিয়ে কানেক্ট হয়। পাশাপাশি নয়েজ গেট/AI বলার সময় PCM ফ্রেম ড্রপ করলে Server-Side VAD (`silenceDurationMs`) ট্রিগার হতো না — এখন ফ্রেম ড্রপ না করে `pcm16.fill(0)` দিয়ে ডিজিটাল সাইলেন্স পাঠানো হয়।
    - **৫৮px বাবল রিস্টোর, ১০০% সার্ভার-সাইড VAD ও পার-পেজ Admin Page AI (`assets/css/ai-live-copilot.css`, `assets/js/ai-live-copilot.js`, `assets/js/whatsapp-float.js` `?v=20261227j`, `adminAi.ts`, `AdminAiCopilot.tsx`, 27 Dec 2026):** Eye-Orb আগের `58px × 58px` (Support FAB `52px`/`48px`, Direct Call `40px`, সবুজ ওয়েভ `164px`) সাইজে ফিরিয়ে আনা হয়েছে। ক্লায়েন্ট-সাইড RMS নয়েজ গেট ও `interrupted` ব্লকিং পুরোপুরি সরিয়ে **১০০% Gemini Server-Side VAD** রাখা হয়েছে। অ্যাডমিন `AdminPageAiDrawer`-এ প্রতিটি পেজের আলাদা `pageStates` ম্যাপ থাকায় পেজ বদলালে অন্য পেজের AI দেখায় এবং আগের পেজে ফিরলে তার খোলা অ্যাসিস্ট্যান্ট/চ্যাট স্বয়ংক্রিয়ভাবে ফিরে আসে।
    - **ইন্টারেক্টিভ `View Tasks` টাস্কবার ও স্ট্রিক্ট URL-চেঞ্জ ভেরিফিকেশন (`assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css`, `whatsapp-float.js` `?v=20261227k`, 27 Dec 2026):** চ্যাটের উপরে স্থায়ী `#rxAiTaskBar` (`টাস্ক দেখুন` / `View Tasks` ড্রয়ারসহ) এবং নতুন `create_task_checklist` ও `update_task_step` টুল যোগ করা হয়েছে — অর্ডার করার সময় AI ধাপে ধাপে প্ল্যান (`ভ্যারিয়েন্ট/পরিমাণ` → `কন্টাক্ট/সেভড প্রোফাইল` → `ডেলিভারি অ্যাড্রেস` → `কুপন/পেমেন্ট পেজ MAX`) দেখায় ও কাস্টমারের কাছে প্রতিটি সিদ্ধান্ত জিজ্ঞাসা করে; আগের সব টাস্ক হিস্ট্রিও এতে থাকে। পাশাপাশি `popstate`/`hashchange` + `1.2s` URL ওয়াচার ও প্রতিটি `gemini-4-live` মেসেজে `[LIVE URL: ...]` হেডার দিয়ে পেজ বদলানোর পর `PAGE_JUST_CHANGED` কনটেক্সট যাচাই করা হয় যাতে AI ভুল পেজের উত্তর না দেয়।
    - **বাংলা-অনলি লক, `Kore` ভয়েস, স্মার্ট কার্ট ফ্লো ও কল স্ক্রিন `টাস্ক ও চ্যাট` (`assets/js/ai-live-copilot.js`, `assets/css/ai-live-copilot.css`, `whatsapp-float.js` `?v=20261227l`, 27 Dec 2026):** ডিফল্ট ও একমাত্র ভাষা **বাংলা (`bn`)** লক করা হয়েছে (`EN` সুইচ হাইড), `gemini-3.8-live`-এ **`Kore`** ভয়েস যুক্ত (`setupComplete` ভেরিফায়েড), `sessionStorage['__rx_ai_session_cart_v1']` দিয়ে এই সেশনে অ্যাড করা বনাম আগের কার্টের পণ্য আলাদা ট্র্যাক করে চেকআউটের আগে কাস্টমারকে জিজ্ঞাসা করা হয়, এবং কল স্ক্রিনের **`টাস্ক ও চ্যাট`** বাটনে ক্লিক করলে কল না কেটেই টাস্ক লিস্ট ও পুরো চ্যাট হিস্ট্রি দেখা যায় (`browser_ack` সহ)।
    - **বিদেশি ভাষা + `বাং/EN` টগল ও গ্লোবাল কুইক ভ্যারিয়েন্ট পপআপ + ৪৫০ms লং-প্রেস (`assets/js/ai-live-copilot.js`, `assets/js/quick-variant-modal.js`, `whatsapp-float.js` `?v=20261227m`, `index`/`shop`/`product`/`cart`/`checkout.html`, 27 Dec 2026):** হেডারে `বাং/EN` সুইচ রিস্টোর করা হয়েছে (ডিফল্ট `বাংলা`; বিদেশি কাস্টমার অন্য ভাষায় লিখলে/বললে AI সাথে সাথে সেই ভাষায় উত্তর দেবে)। প্রোডাক্ট জানতে চাইলে সাথে সাথে `open_product`/`show_products` করে। `quick-variant-modal.js` এখন যেকোনো প্রোডাক্টের `Add to Cart`-এ **অলওয়েজ পপআপ** খোলে (ছবির স্ট্রিপ, প্রতিটি কালার চিপে ২৬×২৬px ফটো থাম্বনেইল, সাইজ, দাম, পরিমাণসহ) এবং হোম/শপ/প্রোডাক্ট/কার্ট/চেকআউটে যেকোনো প্রোডাক্ট কার্ডে **৪৫০ms লং-প্রেস** করলেও একই পপআপ ওপেন হয়।
    - **লাইভ কল `START_SENSITIVITY_HIGH`, ফ্রেশ সেশন ও ১০s সেটআপ টাইমআউট (`assets/js/ai-live-copilot.js`, `adminAi.ts`, `whatsapp-float.js` `?v=20261227n`, 27 Dec 2026):** `START_SENSITIVITY_LOW`-এর কারণে সাধারণ ল্যাপটপ/ফোন মাইকের কথা AI শুনতে পাচ্ছিল না — এখন `NO_INTERRUPTION` বজায় রেখে `START_SENSITIVITY_HIGH` (`prefixPaddingMs: 120`, `silenceDurationMs: 480`) ফেরানো হয়েছে। রিফ্রেশের পর পুরোনো `resumptionHandle`-এ `"সংযোগ হচ্ছে..."` আটকে থাকা বন্ধ করতে `sessionResumption: {}` এবং ১০s সেটআপ টাইমআউট যোগ করা হয়েছে।
    - **পলিসি/সিঙ্গেল-প্রোডাক্ট অন-ডিমান্ড ফেচ ও `gemini-4-live` পোস্ট-টুল `turnComplete` ফিক্স (`adminAi.ts`, `assets/js/ai-live-copilot.js`, `whatsapp-float.js` `?v=20261227o`, 27 Dec 2026):**
      - লাইভ ট্রেসে ধরা পড়েছে `gemini-4-live` `toolResponse`-এর পর একটি খালি `turnComplete` পাঠিয়ে তারপর আসল উত্তর দেয় — `awaitingPostToolAnswer` গার্ড দিয়ে অ্যাডমিন ও স্টোরফ্রন্ট দুই জায়গাতেই `"(কোনো টেক্সট পাওয়া যায়নি)"` বাগ স্থায়ীভাবে ফিক্স করা হয়েছে।
      - স্টোরফ্রন্টে `fetch_device_data`-এ `target="policy"` (`/return-policy`, `/policies`, `DOMParser` দিয়ে ক্লিন টেক্সট + `fetchedPageCache`) ও `target="product_details"` (সম্পূর্ণ ভ্যারিয়েন্ট/স্টক/বিবরণ) যুক্ত করা হয়েছে — শুরুতে প্রিলোড না হয়ে AI জিজ্ঞাসা করলেই কেবল সাইলেন্টলি ফেচ করে।
  - **স্ট্যাটিক `/audio` পেজ (`audio/index.html`, 27 Dec 2026):** **Fish Audio Studio** — ElevenLabs / Fish Audio–স্টাইলের সহজ ও পরিচ্ছন্ন Text-to-Speech UI (বড় টেক্সট এডিটর, টোন/পজ ট্যাগ, ভয়েস সিলেক্টর, স্পিড স্লাইডার, ইন্টিগ্রেটেড ওয়েভফর্ম প্লেয়ার, ডাউনলোড, সেশন হিস্ট্রি ও WAV মার্জার)। সেটিংসে শুধু **২টি মূল বক্স** (`API Key` ও `Voice Reference ID`) + লোকাল সেভড ভয়েস প্রোফাইল (`fish_studio_apiKey`, `fish_studio_voiceId`, `fish_studio_profiles` — পুরোনো `fish_test_*` ব্যাকওয়ার্ড-কম্প্যাটিবল), বাকি প্যারামিটারগুলো স্মার্ট ডিফল্ট। `_routes.json`-এ এক্সক্লুড এবং `functions/_lib/brand.js`-এর `RESERVED_SLUGS`-এ যুক্ত (০ Worker/D1 কল; শুধু `origin` রিপোতে পুশ)।
  - **পাবলিক `/about` ও `/about-website` সিস্টেম (`about.html`, `about-website.html`, `assets/data/website-changelog.json`, `AGENTS.md`, `assets/js/brand-context.js`, `assets/js/ai-live-copilot.js` `?v=20261227p`, 27 Dec 2026):**
    - **`brand-context.js` রাউটিং ফিক্স:** `RESERVED` তালিকায় `'about'`, `'about-website'`, `'return-policy'`, `'benchmark-report'`, `'audio'`, `'theme-studio'`, `'rx-flag-studio'` যোগ করা হয়েছে যাতে এই পেজগুলোতে স্টোর নামের লিংক বা `href="/"` কখনোই `/about/` বা `/about-website/`-এ রি-রাইট না হয়।
    - **`/about` (`about.html`):** ডাটাবেজের লাইভ সেটিংস (`localStorage` ক্যাশ → `/api/public-data?chunk=1` ফলব্যাক) থেকে স্বয়ংক্রিয়ভাবে স্টোর লোগো, নাম, বিবরণ, অফিসিয়াল ওয়েবসাইট URL (কপি বাটনসহ), লোকেশন ও Google Maps লিংক, ফোন/ইমেইল, সোশ্যাল মিডিয়া (`Facebook`, `Instagram`, `YouTube`, `WhatsApp`, `Telegram`, `messaging_apps`) এবং মাল্টি-ব্র্যান্ড লিস্ট দেখায়। `window.__RX_ABOUT_DATA__` এক্সপোজ করে যাতে AI সরাসরি ডাটা পড়তে পারে। উপরে, নিচে এবং সব স্টোরফ্রন্ট ফুটারে (`index.html`, `shop.html`, `product.html` — V3-সহ) **`About Us`** ও **`About This Website`** বাটন/লিংক যুক্ত।
    - **`/about-website` (`about-website.html`):** সম্পূর্ণ স্ট্যাটিক পেজ (০ Worker/D1 কল), `assets/data/website-changelog.json` থেকে **একটি ফিচার = একটি বক্স** (একই দিনে একাধিক বক্স, পূর্ণ বাংলা ও ইংরেজি সংস্করণসহ) দেখায়। এতে রয়েছে **এমবেডেড কাস্টম ক্যালেন্ডার** (আলাদা **Month** ও **Year** অ্যারো পেয়ার, কীবোর্ড ন্যাভিগেশন: `←/→` মাস, `↑/↓` বা `Shift+←/→` বছর, একাধিক আপডেটের দিনে কাউন্ট ব্যাজ ও কুইক-জাম্প চিপ), লাইভ রেজাল্ট কাউন্ট, ইনস্ট্যান্ট সার্চ বার এবং ক্যাটাগরি ফিল্টার। `window.__RX_WEBSITE_HISTORY__` এক্সপোজ করে ও `whatsapp-float.js?v=20261227p` লোড করে।
    - **Storefront AI Copilot ইন্টিগ্রেশন (`?v=20261227p`):** `fetch_device_data`-এ `target="about"` ও `target="website_history"` (কীওয়ার্ড বা `YYYY-MM-DD` ফিল্টার + `aiSummary` + `/about` ও `/about-website` লিংক) যুক্ত করা হয়েছে এবং `navigate_page`-এ `/about`, `/about-website`, `/policies`, `/return-policy` সমর্থন যোগ হয়েছে।
    - **রাউটিং ও স্থায়ী রুল:** `_routes.json` `exclude` ও `functions/_lib/brand.js`-এর `RESERVED_SLUGS`-এ `/about`, `/about.html`, `/about-website`, `/about-website.html` যুক্ত। ভবিষ্যতে কোনো **বড় ফিচার বা মাইলস্টোন** যোগ করলে (ছোট বাগ ফিক্স নয়) `AGENTS.md`-এর নিয়ম অনুযায়ী প্রতিটি ফিচারের জন্য আলাদা বক্স `assets/data/website-changelog.json`-এ পরিষ্কার পাবলিক বিবরণসহ (কোনো Git/ইন্টারনাল পাথ ছাড়াই) যোগ করতে হবে।
  - **স্ট্যান্ড্যালোন Theme Code Studio (`theme-studio.html`):** অ্যাডমিনে `thm` ফিচার লক থাকলেও ক্লায়েন্ট সরাসরি `/theme-studio` খুলে প্রিসেট/লোগো-থেকে-রঙ/১৩টি কালার লাইভ প্রিভিউসহ কাস্টমাইজ করে Cloudflare `BRAND_COLORS` JSON কোড কপি বা WhatsApp-এ পাঠাতে পারেন।
  - **বিল্ড-টাইম `<head>` ভেরিফিকেশন ট্যাগ ইনজেকশন (`build.js`):** Cloudflare env var `GOOGLE_SITE_VERIFICATION` (পুরো `<meta ...>` ট্যাগ বা শুধু টোকেন দুটোই সাপোর্ট করে) এবং ঐচ্ছিক `CUSTOM_HEAD_TAGS` দিলে বিল্ডের সময় `index.html`, `shop.html` ও `product.html`-এর `</head>`-এর ঠিক আগে স্ট্যাটিক ট্যাগ বসে যায়।
- **FreelancingByRifat × Ranonex IT Brand সাইট (`it-brand-site/` → `rifat16700/ranonex`):**
  - আলাদা রিপো (`https://github.com/rifat16700/ranonex.git`) হিসেবে তৈরি সম্পূর্ণ মাল্টি-পেজ IT ব্র্যান্ড ওয়েবসাইট: `index.html` (শুধু ব্র্যান্ড পরিচিতি + `Projects` বাটন, কোনো ই-কমার্স ডিটেইলস নেই), `projects.html`, `ecommerce.html` (`৳8k`/`৳16k`/`৳20k`, `-৳500` ডোমেইন ডিসকাউন্ট, `৳49`/`৳500+৳99` গেটওয়ে ক্যালকুলেটর, `৳2,000` অ্যাডভান্স, ৯৮ ফিচার ও Telegram অর্ডার মোডাল), `upcoming.html` (`N Cloud` ও `Ranonex Vault AI`), `about.html`, `contact.html`, `privacy.html`, `terms.html`।
  - `functions/api/geo.js`, `assets/js/i18n.js` ও `assets/js/layout.js` দিয়ে লাইট-ফার্স্ট থিম (**Light / System / Dark** টগল), **DM Sans + Hind Siliguri** ফন্ট, মিনিমাল এক্সপ্যান্ডেবল ৯৮-ফিচার তালিকা, এবং ডিফল্ট **১০০% বিশুদ্ধ English** (`en`, বাংলাদেশ `BD` থেকে ঢুকলে অটো বাংলা + `EN / বাং` টগল) সমর্থিত; `layout.js`-এ `[fbr-logo.svg] × [ranonex-logo.png]` কোল্যাব লোগো (পাশে টেক্সট ছাড়া)।
  - ৩ডি ভিউয়ার ও হাইব্রিড AR (`3d/ranonex-vision-blower.html`, `assets/js/ranonex-ar.js`), ১-ঘণ্টা এজ-ক্যাশড `/api/public-data` থেকে `site_config.whatsapp_number` + `settings.whatsapp_number` নিয়ে সরাসরি লোড হওয়া ভাসমান WhatsApp বাটন (`assets/js/whatsapp-float.js`, `index`/`shop`/`product`/`cart`/`track`/`return-policy`/`policies`), এবং পেমেন্ট ভেরিফিকেশন ফ্লো (COD-তে `COD Verified`, অ্যাডভান্স/অনলাইনে শুরুতে `Paid Pending`)।
- **ফ্রড চেক রুল ইঞ্জিন (`assets/js/fraudRules.js`, `redesign-admin-dashboard-ui/src/lib/fraudRules.ts`, `FraudCheckModal.tsx`, `Orders.tsx`):**
  - **ব্রাউজার-ডাইরেক্ট মাল্টি-প্রোভাইডার ফলব্যাক চেইন (কোনো Cloudflare Function কল নেই):** অগ্রাধিকার ক্রম: `BD Courier` (প্রাইমারি/ডিফল্ট) → `FraudBD` (ফলব্যাক ১) → `Hoorin` (ফলব্যাক ২)। কোনো হার্ডকোডেড API Key ফ্রন্টএন্ডে নেই; অ্যাডমিন লগইন/সেশন ভেরিফাই সফল হলে AlwaysData প্রক্সি (`proxy-hosting-go/auth.go` ও `proxy-hosting/index.php`) শুধু অ্যাডমিনকে ENV কী (`BDCOURIER_API_KEY`, `FRAUDBD_API_KEY`, `HOORIN_API_KEY`) JS মেমরিতে দেয় (`localStorage`-এ নয়)। ENV-এ কী না থাকলে Admin Panel-এর `API Keys` প্যানেল থেকে ম্যানুয়াল ফলব্যাক কী সেভ করা যায়।
  - ৬০-কন্ডিশনের ডিটারমিনিস্টিক রুল ইঞ্জিন (Groups 1–8, Layer-2 রাউটিং ট্যাগ `#49–#55`, ফ্ল্যাগ `#6`/`#10`/`#59`), ৭টি কুরিয়ারের আলাদা সাকসেস/রিটার্ন রেট কার্ড, স্বচ্ছ গড়-গণনার সোর্স লাইন, এবং ২৪ ঘণ্টার `localStorage` ক্যাশ (`ecom_fraud_cache_v2` — ২-বাটনের বাংলা প্রম্পটসহ)। UI বা ক্যাশড JSON-এ কোনো র পার্সেল সংখ্যা (`মোট`, `ডেলিভার্ড`, `বাতিল`) দেখানো/সংরক্ষণ করা হয় না।
  - **Admin Orders ইন্টিগ্রেশন:** অর্ডার টেবিল রো-তে `Confirm`-এর পাশে ও Order Details ড্রয়ারের ভেতরে/ফুটারে `Fraud Check` / `Fraud Details` বাটন যুক্ত করা হয়েছে; রেজাল্ট D1 `orders` টেবিলের `fraud_check_data` ও `fraud_risk_level` কলামে সেভ হয় (রিস্কি অর্ডারে `Cancel (Recommended)`, `Call (Recommended)`, `WhatsApp`, এবং `Ignore & Confirm (Not Recommended)` ডিসিশন গেট দেখায়)।
  - **হাইড করা পাবলিক পেজ:** স্ট্যান্ড্যালোন `/fraud-chack` ও `/fraud-chack.html` এখন `functions/fraud-chack.js` ও `functions/fraud-chack.html.js` দিয়ে **HTTP 404** রিটার্ন করে (এবং `functions/_lib/brand.js`-এর `RESERVED_SLUGS` থেকে সরানো হয়েছে)।
  - থ্রেশহোল্ড (`HIGH_ORDER_THRESHOLD: 3000`, `LOW_ORDER_THRESHOLD: 800`, `CACHE_TTL_MS: 24h`) এবং ৬০টি বাংলা লেবেল/অ্যাকশন `fraudRules.js` / `fraudRules.ts`-এর শীর্ষে এডিট করা যায়।
- **Orders ক্লিনআপ, Bulk Guard, SteadFast Booking ও Dashboard Profit Intelligence (`Orders.tsx`, `steadfast.ts`, `SteadfastModal.tsx`, `Dashboard.tsx`):**
  - **৩০ দিনের পুরোনো অর্ডার ক্লিনআপ ও Bulk Delete:** `Orders.tsx`-এ `Cleanup 30d+` বাটন (দৈনিক অটো-ডিলিট টগল `rx_auto_delete_30d` ও ম্যানুয়াল এক-ক্লিক ডিলিট) এবং সিলেক্ট করা অর্ডারের জন্য `Delete Selected` বাটন।
  - **Forward-Only Bulk Guard:** `Delivered`/`Shipped`/`Cancelled` অর্ডার ভুল করে পিছিয়ে `Confirmed` হওয়া ঠেকায় এবং **`এগুলো আনচেক করুন (Auto-Uncheck)`** ওয়ার্নিং মোডাল দেয়।
  - **SteadFast Packzy API v1 (ব্রাউজার-ডাইরেক্ট):** `localStorage['rx_steadfast_keys']`-এ `Api-Key`/`Secret-Key` রেখে সরাসরি `https://portal.packzy.com/api/v1/create_order`-এ অর্ডার বুকিং; পেন্ডিং অর্ডার `Confirmed` করলেই অটো-পপআপ খুলে `tracking_code` ও `tracking_url` D1-এ সেভ করে।
  - **Dashboard Profit & Cost Intelligence:** `7D/14D/30D` উইন্ডোতে After-Sale Revenue, Total Costs, Gross Profit, Net/Rounded Profit, প্যাকেজিং/এক্সট্রা/মার্কেটিং/রিটার্ন-লস ইনপুট ও Include/Exclude টগল (`rx_profit_config`), এবং প্রতি প্রোডাক্টের লাভ-ক্ষতির টেবিল।
- **১০ মিলিয়ন (10M) লোড টেস্ট পাবলিক রিপোর্ট (`/benchmark-report`; `/load-test` বন্ধ/৪০৪):**
  - অস্থায়ী `/load-test` পেজটি নিরাপত্তা ও পরিচ্ছন্নতার জন্য সরিয়ে ফেলা হয়েছে (`_routes.json`, `_headers`, ও `RESERVED_SLUGS` থেকেও অপসারিত → এখন `HTTP 404`)।
  - `benchmark-report/index.html` (সেলফ-কনটেইনড দ্বিভাষিক রিপোর্ট পেজ) `_routes.json`-এ এক্সক্লুড এবং `_headers`-এ `s-maxage=86400` দিয়ে স্ট্যাটিক হিসেবে সার্ভ হয় (`RESERVED_SLUGS`-এ `'benchmark-report'` যুক্ত)। শীর্ষেই সবুজ রঙে **`Server-Side Errors (HTTP 5xx): 0 (0.00%)`** ও **`Website Uptime: 100.00%`**, ক্যাশ-হিট রেশিও ও টার্গেট URL অপসারিত, সব এরর স্পষ্টভাবে ক্লায়েন্ট-সাইড PC/ISP টাইমআউট হিসেবে চিহ্নিত, ৪১১টি ৫-সেকেন্ড লগ রো (`HIT` কলাম ছাড়া), CSV এক্সপোর্ট, এবং ৩-স্লটের `BENCHMARK_VIDEOS` YouTube ভিডিও এমবেড সেকশন যুক্ত।
  - **২২ ডিসেম্বর ২০২৬-এর যাচাইকৃত ফলাফল:** `10,000,060` রিকোয়েস্ট (`34m17s`), গড় **`4,863` RPS**, পিক **`5,854` RPS** (`33m53s`), **`8,696,395` `200 OK` (`86.96%`)**, **`0` `HTTP 5xx` (`0.00%`)**, **`0` `429/403`**, এবং **`1,303,665` (`13.04%`)** ক্লায়েন্ট-সাইড PC/ISP নেটওয়ার্ক টাইমআউট (`NONE: 916,824`, `ERR_STREAM: 382,960`, `TIMEOUT: 3,881`)। IT ব্র্যান্ড সাইটেও `it-brand-site/benchmark-report.html` হিসেবে পাবলিশ ও `ecommerce.html`-এ লিংক করা।
  - **কনফিগারেবল ডায়াগনস্টিক ও প্রি-ফ্লাইট রানার (`scripts/load-test-runner.js`):** জিরো-ডিপেন্ডেন্সি CLI ফ্ল্যাগ যুক্ত করা হয়েছে (`--url`, `--duration`, `--workers`, `--streams`, `--max-rps`, `--target-requests`, `--interval`, `--diagnostic`/`--warmup`, `--check-only`, `--report <file>`, `--help`)। যেকোনো রান শুরু হওয়ার আগে ২টি সিকোয়েনশিয়াল `HEAD` রিকোয়েস্টে `Cache-Control` ও `cf-cache-status` যাচাই করে; `--diagnostic` মোডে এজ-ক্যাশ না থাকলে স্বয়ংক্রিয়ভাবে `20` RPS-এ ক্যাপ করে, প্রতি সেকেন্ডে লগ ও সেফ-স্পিড রেকমেন্ডেশন দেয় এবং ঐচ্ছিক JSON রিপোর্ট সেভ করে।
- **Git Remotes:** `origin` (`rifat16700/freelancingbyrifat`), `shofik` (`shofikclaient-ctrl/site`), `client` (`piyeshproject-stack/piyeshproject`)।

---

## ১. বর্তমান অবস্থা (এক নজরে)

| বিষয় | মান | সূত্র |
|---|---|---|
| স্ট্যাটিক পেজ | ১৬টি পাবলিক + ২৩টি অ্যাডমিন HTML | `ls *.html`, `admin/*.html` |
| Pages Functions | ১৩টি রুট হ্যান্ডলার + **৪০টি API এন্ডপয়েন্ট** | `functions/`, `functions/api/` |
| D1 টেবিল | **১৬টি** | `d1_full_schema.sql` |
| ফিচার ক্যাটালগ | ৮৪টি কোড, ১১টি ক্যাটাগরি, ৪টি প্যাকেজ | `assets/js/feature-flags.js` |
| ফিচার যা আসলে কোথাও গেট হয় | **৮৪টির মধ্যে ৪৬টি**, বাকি **৩৮টি শুধু নাম** | §৬.৩ |
| Auth-গেটেড API | ৪০টির মধ্যে **১৮টি** (admin) + ৪টি (user/mod) — **১৮টি অ্যানোনিমাস** | §৯.২ |
| রিপোর মোট ট্র্যাক করা ফাইল | ২,৯২৬ (এর ২,৫৫৪টি = ৮৭% অব্যবহৃত CodeIgniter) | `git ls-files \| wc -l` |
| Lighthouse Performance (লাইভ) | **০.২০ / LCP ১১.২s / 8.26 MB ছবি** | `report.json` |
| অটোমেটেড টেস্ট | **শূন্য** | §১১ |

**এক লাইনে মূল কথা:** ফিচার আর পেজ অনেক বেশি বানানো হয়েছে, কিন্তু তার **সিকিউরিটি ও প্ল্যান-গেটিং
ততটা এগোয়নি** — ৮৪টি ফিচারের ৩৮টি প্ল্যান থেকে "বাদ" দেওয়া যায় না, আর টাকা-সংক্রান্ত ৫টা API
অ্যানোনিমাস অবস্থায় খোলা। বিস্তারিত §৯-এ।

---

## ২. স্থাপত্য — কোন স্তর আসলে লাইভ

রিপোতে পাঁচটা আলাদা ব্যাকএন্ড পদ্ধতির কোড আছে। **সক্রিয় কোনটা, তা `assets/js/config.js` ঠিক করে:**

```js
// assets/js/config.js
DB_PROVIDER: 'cf_db'        // ← লাইভ: Cloudflare D1
```

| # | স্তর | কোড | লাইভ? |
|---|---|---|---|
| 1 | **Cloudflare D1** (`cf_db`) | `functions/api/*`, `functions/_lib/*` | ✅ **হ্যাঁ** |
| 2 | Supabase | `assets/js/supabase-init.js`, `checkout.html`-এর `p1..p5` শাখা | ❌ শুধু পুরনো `PROJECT_SUMMARY.md`-তে |
| 3 | Appwrite | `assets/js/appwrite-init.js`, `appwrite-*.js` | ❌ নিষ্ক্রিয় |
| 4 | PHP ডেটা প্রক্সি (AlwaysData/cPanel) | `proxy-hosting/index.php`, `proxyv2.php`, `api_proxy (1).php`, `binance_proxy.php`, `payment_proxy/` | ⚠️ `_redirects`-এ `/public-data` ইত্যাদি এখানেই ৩০২ হয় |
| 5 | Node ডকার ব্যাকএন্ড (HF Spaces) | `hf-api/`, `fn-pay-backend/` (Express + Docker, port ৭৮৬০) | ❌ `PROXY_API_URL` এখন AlwaysData-তে, HF নয় |

তিনটা প্রোভাইডারের কোডই `checkout.html`-এর ভেতরে `if (CONFIG.DB_PROVIDER === ...)` শাখা হিসেবে
পাশাপাশি বসে আছে — **চেকআউট পেজে ১৩ জায়গায়** (লাইন ৪৯৩, ১৯৬৯, ২০৪৪, ২১২০ …)। এটাই এই
কোডবেসের সবচেয়ে বড় রক্ষণাবেক্ষণ-ঋণ: তিনটা পথের যেকোনো একটা বদলালে বাকি দুইটা চুপচাপ ভেঙে
যায়, আর কেউ টের পায় না। পেমেন্টের জন্য আলাদা চারটা প্রক্সি বাস্তবায়নও একসাথে আছে —
কোনটা লাইভ তা env-নির্ভর।

### অনুরোধ কোথা দিয়ে যায়

```
ব্রাউজার
   │
   ├─ /  /shop  /product  /policies  /team  /track  /return-policy  /sitemap.xml  /robots.txt
   │        └─→ functions/*.js  (HTML-এ SEO/OG/JSON-LD ইনজেক্ট করে, তারপর env.ASSETS.fetch)
   │
   ├─ /public-data        ──→ functions/api/public-data.js   (K্যাটালগ + সেটিংস; edge-cached)
   ├─ /checkout-data      ──→ functions/api/checkout-data.js (promos, zones, addons, payment config)
   ├─ /api/*              ──→ functions/api/*.js             (D1)
   │
   └─ ছবি                 ──→ সরাসরি উৎস থেকে (i.ibb.co / R2) — কোনো প্রক্সি নেই
```

**গুরুত্বপূর্ণ:** `/public-data`, `/checkout-data`, `/public-reviews` এই তিনটা রুট `build.js` লিখে দেয়
`_redirects`-এ ৩০২ রিডাইরেক্ট হিসেবে `PROXY_API_URL`-এর দিকে। মানে ডেটা দুই জায়গা থেকে আসতে পারে —
নিজের Functions, অথবা AlwaysData PHP। কোনটা জিতবে তা নির্ভর করে `_redirects` আর env-এর উপর।

---

## ৩. ডিপ্লয় ও এনভায়রনমেন্ট ভ্যারিয়েবল

### বিল্ড পাইপলাইন
```bash
npm install
npm run build        # node build.js  → config.js / theme.css / layout-config.js / _redirects পুনর্লিখন
```
`.github/workflows/static.yml` → GitHub Pages-এ ডিপ্লয় করে, কিন্তু GitHub Pages **Functions চালাতে পারে না**।
তাই আসল প্রোডাকশন ডিপ্লয় Cloudflare Pages-এ, এবং সেখানে বিল্ড কমান্ড `node build.js`, আউটপুট ডিরেক্টরি `.`।

### বাধ্যতামূলক env vars

`assets/js/config.js` **জেনারেট হয়** `build.js` থেকে, তাই নতুন সেটআপে নিচের গুলো ছাড়া অ্যাডমিন লগইনও কাজ করবে না।

| ভ্যারিয়েবল | কাজ | না থাকলে কী হয় |
|---|---|---|
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | মাস্টার লগইন | ⚠️ ফলব্যাক `admin` / `admin123` |
| `ADMIN_SECRET_TOKEN` বা `JWT_SECRET` | টোকেন সাইনিং কী | 🔴 **ফলব্যাক হার্ডকোডেড স্ট্রিং** (§৯) |
| `DB_PROVIDER` | `cf_db` | ডিফল্ট `cf_db` |
| `FEATURE_FLAGS` | প্ল্যান নির্ধারণ | ডিফল্ট **সব ফিচার চালু** (`all`) |
| `TEMPLATE_VERSION` | `v1` / `v2` / `v3` | ডিফল্ট `v1` |
| `PROXY_API_URL` | AlwaysData প্রক্সি বেস | ডিফল্ট `https://ranonex1.alwaysdata.net` |
| `SITE_URL` | canonical/OG/sitemap | রিকোয়েস্ট হোস্ট |
| `BRAND_COLORS` | থিম JSON | ডিফল্ট মেরুন `#8b1a1a` |
| `CLOUDFLARE_ZONE_ID` + `CLOUDFLARE_API_TOKEN` | ক্যাশ পার্জ | পার্জ বাটন ব্যর্থ |

D1 বাইন্ডিং-এর নাম অবশ্যই **`DB`** হতে হবে। ইউজার অ্যাকাউন্ট চাইলে **`USERS_KV`** (KV namespace) বাঁধতে হবে —
না থাকলে `/api/user/register` ও `/api/user/login` ৫০০ দেয়, কারণ কোডে binding-এর অস্তিত্ব যাচাই নেই।

`ADMIN_PASSWORD` ছাড়া আরও: `GEMINI_API_KEY` না থাকলে AI ফিচার `settings.ai_config` থেকে কী খোঁজে;
`REOWN_PROJECT_ID` ও `MERCHANT_WALLET` লাগে Web3 চেকআউটের জন্য; `USDT_CONTRACT` ডিফল্ট BSC USDT।

---

## ৪. ডেটা মডেল (D1)

১৬টি টেবিল — ক্যানোনিকাল স্কিমা `d1_full_schema.sql`:

```
products            categories        product_categories   orders
addons             promos            reviews             admins
delivery_zones     settings          home_sections       devtools
verified_payments  banners           brands              brand_slug_history
```

⚠️ **স্কিমা এক জায়গায় নেই।** টেবিলের শেইপ চার জায়গায় ছড়ানো:
1. `d1_full_schema.sql` — মূল
2. `migrations/sql-1-multi-brand-safe.sql`, `sql-2-home-sections-safe.sql` — ব্র্যান্ড কলাম
3. `functions/_lib/brand.js` → `ensureBrandSchema()` — রিকোয়েস্টের সময় `CREATE TABLE IF NOT EXISTS` + `ALTER TABLE`
4. `functions/api/checkout-data.js:17`, `save-order.js:11`, `update-settings.js` — আরও `ALTER TABLE`

তাই নতুন ডিপ্লয়ে প্রথম রিকোয়েস্টেই স্কিমা "নিজে" তৈরি হয়। এটা কাজ করে, কিন্তু (**ক**) প্রতি
কোল্ড স্টার্টে DDL আবার চলে, (**খ**) সব এরর `.catch(() => {})` দিয়ে গেলা হয়, (**গ**) কিন্তু
**কলাম যোগ করা যায় না** — `PRAGMA table_info` দিয়ে চেক না করলে SQLite বারবার error দেয়।
নতুন কলাম লাগলে অবশ্যই migration ফাইলে যোগ করুন।

`settings` টেবিলের বাইরে, যে কনফিগারেশনগুলো **প্রতি প্রোডাক্টের সাথে ক্যাশ** হয় সেগুলো
`products.variants` / `products.gallery_images` JSON-এ থাকে।

---

## ৫. রুট ম্যাপ

### ৫.১ পাবলিক পেজ
| URL | ফাইল | SSR/ইনজেকশন | ফিচার কোড |
|---|---|---|---|
| `/` | `index.html` | `functions/index.js` (SEO, OG, JSON-LD) | — |
| `/shop` | `shop.html` | `functions/shop.js` | `cat` |
| `/product?id=` | `product.html` | `functions/product.js` | — |
| `/cart` | `cart.html` | — | `cart` |
| `/checkout` | `checkout.html` | — | — |
| `/track` | `track.html` | `functions/track.js` | `trk` |
| `/policies` | `policies.html` | `functions/policies.js` | `pol` *(গেট হয় না ⚠️)* |
| `/return-policy` | `return-policy.html` | `functions/return-policy.js` | — |
| `/team` | `team.html` | `functions/team.js` | `team` *(গেট হয় না ⚠️)* |
| `/profile`, `/login`, `/register`, `/forgot-password` | সেই নামের HTML | — | `acc` *(গেট হয় না ⚠️)* |
| `/success`, `/invoice` | `success.html`, `invoice.html` | — | `inv` *(গেট হয় না ⚠️)* |
| `/sitemap.xml`, `/robots.txt` | `functions/sitemap.xml.js`, `robots.txt.js` | ডাইনামিক (DB থেকে) | `seo` *(গেট হয় না ⚠️)* |

`functions/[brand]/[[path]].js` — সাব-ডোমেইন/স্লাগ ব্র্যান্ড রাউটিং, প্রতিটা পেজের ব্র্যান্ড-ভার্সন বানায়।
`functions/index.html.js`, `shop.html.js`, `product.html.js` — পুরনো `.html` URL-ও কাজ করায় (redirect নয়)।

### ৫.২ API এন্ডপয়েন্ট (৪০টি)

| এন্ডপয়েন্ট | মেথড | Auth | কাজ |
|---|---|---|---|
| `/api/public-data` | GET | — | ক্যাটালগ, সেটিংস, ব্যানার, সেকশন (chunk সাপোর্ট) |
| `/api/public-reviews` | GET | — | অনুমোদিত রিভিউ |
| `/api/checkout-data` | GET | — | promos, zones, addons, payment config, web3 |
| `/api/save-order` | POST | **—** 🔴 | অর্ডার সেভ |
| `/api/verify-promo` | POST | — | কুপন যাচাই |
| `/api/verify-tx` | POST | — | BSC USDT ট্রানজেকশন যাচাই |
| `/api/update-payment-status` | POST | **—** 🔴 | পেমেন্ট স্ট্যাটাস বদল |
| `/api/tracking` | POST | — | ক্লায়েন্ট ট্র্যাকিং ইভেন্ট |
| `/api/save-review` | POST | admin | রিভিউ সেভ |
| `/api/admin-login` | POST | — | লগইন → ৩০ দিনের HMAC টোকেন |
| `/api/admin-query` | POST | admin 🔴 | **যেকোনো** SQL |
| `/api/d1-query` | POST | admin 🔴 | SELECT (admins বাদে) |
| `/api/dev-query` | POST | 🔴 হার্ডকোডেড পাসওয়ার্ড | **যেকোনো** SQL |
| `/api/reset-db` | POST | admin | ১৪ টেবিল DROP + পুনঃতৈরি |
| `/api/schema-dump` | GET | admin | পুরো স্কিমা |
| `/api/clean-nulls` | POST | admin | ডেটা পরিষ্কার |
| `/api/clear-cache` | POST | admin | Cloudflare ক্যাশ পার্জ |
| `/api/r2-upload` | POST | admin | R2 আপলোড |
| `/api/add-product`, `update-product`, `delete-product` | POST | admin | প্রোডাক্ট CRUD |
| `/api/update-order`, `delete-order` | POST | admin | অর্ডার |
| `/api/update-settings` | POST | admin | সেটিংস + অটো-মাইগ্রেশন |
| `/api/brands` | GET/POST | admin | ব্র্যান্ড |
| `/api/admin/update-theme`, `update-tracking` | POST | admin | থিম/ট্র্যাকিং |
| `/api/admin/add-mod` | POST | ⚠️ Basic auth, ডিফল্ট `1234` | মডারেটর |
| `/api/mod/login`, `/api/mod/verify` | POST/GET | token | মডারেটর |
| `/api/user/*` (register, login, me, orders, update, forgot, reset) | — | token | কাস্টমার অ্যাকাউন্ট (KV) |
| `/api/ai-generate` | POST | ⚠️ শর্তসাপেক্ষ | Gemini |
| `/api/model-proxy` | GET | — | 3D মডেল প্রক্সি 🔴 |
| `/api/verify-token` | POST | admin | টোকেন যাচাই |

---

## ৬. প্ল্যান ও ফিচার ফ্ল্যাগ — আসল অবস্থা

### ৬.১ চারটা প্যাকেজ
| প্যাকেজ | দাম | ফিচার সংখ্যা | আপগ্রেডে যোগ হয় |
|---|---|---|---|
| `pkg-8k` Starter | ৮,০০০৳ | ২০ | — |
| `pkg-12k` Growth | ১২,০০০৳ | ৪৩ | +২৩ |
| `pkg-16k` Pro | ১৬,০০০৳ | ৬৯ | +২৬ |
| `pkg-20k` Flagship | ২০,০০০৳ | ৮৪ | +১৫ |

`assets/js/feature-flags.js`-এ `FEATURE_CATALOG` (৮৪ কোড) আর `PACKAGES` (৪টা প্রিসেট) থাকে।

### ৬.২ ফ্ল্যাগ কোথায় সেট হয়
`FEATURE_FLAGS` env var → `build.js` → `config.js`-এর `FEATURES` অবজেক্ট। নতুন ডিপ্লয়ে ডিফল্ট **সব চালু**।

এক্সপ্রেশন সিনট্যাক্স (`parseFeatureExpression`):
```
all                      → সব চালু
pkg-12k                  → ওই প্যাকেজের সেট
in-(prd,ord,prm)         → শুধু এগুলো
all ex-(web3,cry,aiv)    → সব, তবে এগুলো বন্ধ
pkg-12k in-(web3) ex-(ai) → প্যাকেজ + যোগ/বাদ
```

UI: `rx-flag-studio.html` (পিন `FLAG_STUDIO_PIN`, ডিফল্ট `2026`) → এক্সপ্রেশন বানিয়ে **কপি** করে দেয়।
⚠️ এটা GitHub-এ লিখে না, DB-তেও রাখে না — শুধু টেক্সট কপি করে, যা আপনাকে Cloudflare ড্যাশবোর্ডে
গিয়ে `FEATURE_FLAGS`-এ পেস্ট করে **আবার ডিপ্লয়** করতে হবে। মানে ক্লায়েন্টের প্ল্যান বদলানো = একটা রিডিপ্লয়।

### ৬.৩ ⚠️ ৮৪টা ফিচারের মধ্যে কোনটা আসলে কাজ করে

কোড স্ক্যান করে (স্টোরফ্রন্ট + অ্যাডমিন নেভ + Functions) মিলিয়ে দেখা গেছে:

| অবস্থা | সংখ্যা | মানে |
|---|---|---|
| **স্টোরফ্রন্টে সত্যিই বন্ধ হয়** | ২৬ | প্ল্যানে না থাকলে UI থেকে ফিচার সরে যায় |
| **অ্যাডমিন নেভ থেকে লুকায়** (শুধু লুকানো, ব্লক নয়) | ২৪ | URL সরাসরি দিলে পেজ খুলবেই |
| **শুধু লুকানো, ব্লক নেই** (উভয়) | ১২ | |
| **কোথাও এনফোর্স হয় না** | **৩৮** | প্ল্যান থেকে বাদ দিলেও কিছুই হয় না |

**স্টোরফ্রন্টে সত্যিই এনফোর্স হয় (২৬):**
`adn, ado, adv, aic, aio, aiv, bnm, cart, cod, cpm, cry, ctxm, dir, fls, fun, mfs, msg, offl, ogw, pkp, prm, pxl, rev, trk, wa, web3`

**অ্যাডমিন নেভে গেট আছে (২৪):** `adn, bnr, cat, cmdk, crm, dark, dev, dz, frd, hsec, ins, kpi, lang, mbr, ord, prd, prm, pxl, rev, stf, thm, tid, tsal, wrk`

**কোথাও এনফোর্স হয় না — ৩৮টি (প্ল্যান থেকে বাদ দিলেও গ্রাহক ফিচারটা পেয়ে যাবে):**

| কোড | ফিচার | কোড | ফিচার |
|---|---|---|---|
| `var` | Variants & SKU | `seo` | SEO Suite & Sitemap |
| `low` | Low Stock Alerts | `ogc` | OG Card Preview |
| `pblk` | Bulk Studio | `iseo` | Image EXIF/SEO |
| `pimp` | Import by URL | `tawk` | Tawk.to Chat |
| `pvid` | Product Video | `tg` | Telegram Bots |
| `pcsv` | Products CSV | `t2f` | Telegram 2FA |
| `bhot` | Banner Hotspots | `alog` | Audit Logs |
| `relp` | Related Products | `sql` | D1 SQL Console |
| `cshr` | Cross-Brand Categories | `bkp` | JSON Backup |
| `tv2` | Template v2 | `cprg` | Cache Purge |
| `mnt` | Maintenance Mode | `ccss` | Custom CSS |
| `acc` | Customer Accounts | `r2m` | R2 Media |
| `pol` | Policies Page | `hprx` | Proxy Fallback |
| `team` | Team Page | `ptg` | Coupon Targeting |
| `rep` | Repeat Coupon | `aig` | AI Content Gen |
| `dair` | AI Dashboard Report | `oblk` | Bulk Order Actions |
| `ocsv` | Orders CSV | `cour` | Courier Tracking |
| `fpay` | Failed Payments | `spl` | Split Orders |
| `inv` | SVG Invoice | `icsv` | Insights Export |

**এটাই আপনার প্রশ্নের সরাসরি উত্তর:** আপনি চেয়েছিলেন "প্ল্যানে না থাকলে পেজ মুছে না গিয়ে
*Not available on your current plan* দেখাবে"। এখন বাস্তবতা উল্টো — `pol`, `team`, `inv`,
`profile`, `track` এই পেজগুলো **কোনো গেটেই নেই**, তাই প্ল্যানে না থাকলেও সবসময় খোলা থাকে।
আর অ্যাডমিনে যেগুলো গেট আছে সেগুলো **মুছে ফেলে** (নেভ থেকে বাদ), সেটাও আপনার চাওয়ার উল্টো।

### ৬.৪ গেটিং বাস্তবায়নের সমস্যা (দুই রকম আচরণ)
| স্তর | ফাইল | প্ল্যানে না থাকলে |
|---|---|---|
| স্টোরফ্রন্ট | `assets/js/template-v3.js:291`, `checkout.html:602`, `product.html` | UI থেকে অংশ **সরিয়ে দেয়** |
| অ্যাডমিন | `redesign-admin-dashboard-ui/src/components/Layout.tsx:50` | নেভ আইটেম **ফিল্টার করে বাদ দেয়** |

`Layout.tsx:50`:
```tsx
if (n.feature && !hasFeature(n.feature)) return false;   // ← পুরো লুকিয়ে ফেলে
```
চাওয়া উল্টোটা: `disabled + "Not available on your current plan"` ব্যাজ দেখানো।
একটা `RxGate(code)` কম্পোনেন্ট/হেল্পার বানিয়ে দুই জায়গায় বসালেই সমাধান — কিন্তু সেটা করতে হবে
React সোর্সে, সিঙ্গল-ফাইল বান্ডলে হাতে নয় (§৭)।

---

## ৭. ⚠️ অ্যাডমিন প্যানেল — আসল ডেভেলপার-ব্লকার

`admin/`-এ ২৩টা HTML ফাইল, যার **১৯টা হুবহু একই ৮৫৩ KB মিনিফাইড বান্ডল**:

```
$ md5sum admin/*.html | awk '{print $1}' | sort | uniq -c
     19 6f4318af3cf397a0861fa850ebf09d15      ← ১৯টা ফাইল একই!
      1 37009223…  (salary-slip.html)
      1 502c059c…  (rx-flag-studio.html)
      1 913de7c8…  (demo-id-card.html)
      1 ed847d7f…  (index.html)
```

মানে `admin/products.html`, `admin/settings.html`, `admin/orders.html`… সব **একই** React SPA,
ফাইলনাম দিয়ে রাউট বোঝানো হচ্ছে। আসল সোর্স: `redesign-admin-dashboard-ui/src/` (Vite + React 19 + TS + Tailwind 4)।

⚠️ **রুট `package.json`-এ অ্যাডমিন বিল্ডের কোনো স্ক্রিপ্ট নেই।** তাই:
- সেটিংস বদলাতে হলে হয় ৮৫৩ KB মিনিফাইড ব্লব এডিট করতে হবে, নাহয় `redesign-admin-dashboard-ui`-তে
  `vite build` চালিয়ে আউটপুট হাতে `admin/*.html`-এ কপি করতে হবে — কোনো ডকুমেন্টেড কমান্ড ছাড়া।
- `admin/assets/js/admin-common.js` (১,১৬১ লাইন) **কোনো পেজ লোড করে না** (`grep -c admin-common.js admin/products.html` → `0`)।
- `admin/assets/css/admin.css`, `bulk-product-studio.js` — একইভাবে অব্যবহৃত।

**এই কারণেই** অ্যাডমিনে ফিচার-গেট নতুন, আর স্টোরফ্রন্টে পুরনো — দুই দিক আলাদা পথে চলছে।

**প্রথম কাজ হওয়া উচিত:** `"build:admin": "cd redesign-admin-dashboard-ui && npm ci && vite build"`
স্ক্রিপ্ট যোগ করা, আর Vite-কে সরাসরি `admin/`-এ আউটপুট দিতে বলা। তারপর `admin/*.html` গুলোকে
`.gitignore` করে বিল্ড আর্টিফ্যাক্ট হিসেবে রাখা।

অ্যাডমিন নেভ (React সোর্স `src/nav.tsx`): Overview (Dashboard `kpi`, Insights `ins`) · Sell (Orders `ord`,
Customers `crm`, Products `prd`, Categories `cat`, Brands `mbr`) · Marketing (Banners `bnr`,
Sections `hsec`, Promos `prm`, Reviews `rev`, Tracking `pxl`) · Store setup (Delivery `dz`,
Add-ons `adn`, Theme `thm`, **Settings — কোনো feature key নেই, সবসময় দৃশ্যমান**) · System & Tools
(Staff `stf`, Developer `dev`, Salary `tsal`, ID Card `tid`, Fraud `frd`, Worker `wrk`)।

---

## ৮. চেকআউট ও অর্ডার ফ্লো

`checkout.html` (৩,৩৩৬ লাইন) — ৩ ধাপ: **Your Info → Delivery → Payment**

```
step1  নাম + ফোন
step2  বিভাগ/জেলা/উপজেলা/ঠিকানা → delivery_zone থেকে চার্জ
step3  পেমেন্ট মেথড
         COD (allow_cod / advance_amount)      → cod, adv
         bKash/Nagad ম্যানুয়াল (mfs)            → mfs
         কাস্টম মেথড (custom_payment_methods)   → cpm
         অনলাইন গেটওয়ে (gateway_*)             → ogw
         Binance ম্যানুয়াল UID                  → bnm
         Binance/crypto QR (বিন্যান্স API)       → cry
         Web3 WalletConnect (BSC USDT)          → web3
       ↓
   POST /api/save-order  (অথবা PROXY_API_URL/save-order)
```

- **Coupon:** `/api/verify-promo` → `promos` টেবিল (public/private/repeat, product/category/district targeting, delivery discount)।
- **Pickup:** `?pickup=1` → step2 লুকায়, চার্জ ০। (`pkp` ফিচার)
- **Direct Buy Now:** `?direct=1` → কার্ট বাদ দিয়ে `fbr_direct_order` থেকে। (`dir` ফিচার)
- **Selected checkout:** `?mode=selected` → `fbr_checkout_items`।
- **ব্র্যান্ড-স্প্লিট:** একাধিক ব্র্যান্ড থাকলে কার্ট `order_group_id` দিয়ে কয়েকটা অর্ডারে ভাগ হয় (`spl`, এনফোর্স হয় না)।

⚠️ **মূল্য কোথাও সার্ভারে যাচাই হয় না।** `checkout.html:1943` ও `:3197` ক্লায়েন্টেই `grand_total`
হিসাব করে পাঠায়, আর `functions/api/save-order.js` সেটা হুবহু INSERT করে — `products` থেকে দাম
পড়ে না, কুপন আবার যাচাই করে না, `payment_status`-ও ক্লায়েন্টের কথামতোই বসে। §৯-এর ১ নম্বর ঝুঁকি।

---

## ৯. 🔴 সিকিউরিটি — বর্তমান অবস্থা ও ঝুঁকি

> এই সেকশনটা সৎভাবে লেখা। যেখানে "হতে পারে" লিখেছি, সেটা কোডের fallback থেকে অনুমান —
> আপনার লাইভ Cloudflare env-এ আসলে কী সেট আছে তা আমি দেখতে পাই না। নিজে যাচাই করুন।

### ৯.১ রিপোতে যা সত্যিই আছে (যাচাই করা)

| # | জিনিস | প্রমাণ |
|---|---|---|
| ১ | `.env` ফাইল **গিটে ট্র্যাক করা**, ভেতরে `ADMIN_PASSWORD="admin123"` | `git ls-files .env` |
| ২ | `dev-query.js`-এ **হার্ডকোডেড মাস্টার পাসওয়ার্ড** (XOR করে লুকানো, ৩ লাইনে ফাঁস) | `functions/api/dev-query.js:14` |
| ৩ | Firebase API key কমিট করা | `exampleckout.html:512` |
| ৪ | `bypass_auth.js` — auth চেক `if (false)` করে দেওয়ার স্ক্রিপ্ট | রিপো রুট |
| ৫ | `_redirects`-এ প্লেসহোল্ডার `YOUR_ACCOUNT_ID/YOUR_DB_ID` | `_redirects` |
| ৬ | `robots.txt` ভুল ডোমেইনে সাইটম্যাপ দেখায় (`ranonex.shop`, লাইভ `store.freelancingbyrifat.top`) | `robots.txt:18` |

### ৯.২ কে কী পড়তে/লিখতে পারে (৪০টি এন্ডপয়েন্ট)

```
ADMIN টোকেন  (১৮টি): add-product, admin-query, admin/update-theme, admin/update-tracking,
                     brands, clean-nulls, clear-cache, d1-query, delete-order, delete-product,
                     r2-upload, reset-db, save-review, schema-dump, update-order,
                     update-product, update-settings, verify-token
USER/MOD টোকেন (৪টি): mod/verify, user/me, user/orders, user/update
অ্যানোনিমাস   (১৮টি): admin-login, admin/add-mod ⚠️, ai-generate ⚠️, checkout-data,
                     dev-query 🔴, mod/login, model-proxy 🔴, public-data, public-reviews,
                     save-order 🔴, tracking, update-payment-status 🔴, user/forgot,
                     user/login, user/register, user/reset, verify-promo, verify-tx
```


### ৯.৩ পাঁচটা নির্দিষ্ট দুর্বলতা

**ক) টোকেন সাইনিং কী-র ফলব্যাক 🔴 সবচেয়ে গুরুতর**
```js
// functions/api/_auth-helper.js:97
const secret = env.ADMIN_SECRET_TOKEN || env.JWT_SECRET || 'fbr-secure-ecommerce-secret-key-2026';
```
যদি দুটো env var-ই সেট না থাকে, তবে HMAC কী = পাবলিক রিপোতে লেখা একটা স্ট্রিং। যে কেউ নিজের
কম্পিউটারে ওই স্ট্রিং দিয়ে টোকেন সাইন করে **অ্যাডমিনের সব ক্ষমতা** পেয়ে যাবে — `/api/admin-query`
দিয়ে পুরো ডেটাবেস পড়া/লেখা, `reset-db` দিয়ে সব মুছে ফেলা।

**খ) `admin-query` = যেকোনো SQL 🔴**
`verifyAdminRequest` পাস হলেই যেকোনো স্টেটমেন্ট চলে (`SELECT`-এর কোনো বাধা নেই)। এটা SQL কনসোল
হিসেবে দরকারি, কিন্তু **`Access-Control-Allow-Origin: *`** সহ থাকায় যেকোনো ওয়েবসাইট থেকে ব্রাউজার
টোকেন দিয়ে ডাকা যায়। কমানো: origin allowlist + IP/rate limit।

**গ) `d1-query` — `admins` টেবিলের বাধা এড়ানো যায় 🔴**
```js
if (!adminUser && /\badmins\b/i.test(sqlStr)) → block
```
`SELECT * FROM "admins"` বা `` SELECT * FROM `admins` `` দিলেই রেজেক্স ফাঁকি → পাসওয়ার্ড হ্যাশ/ইমেইল লিক।

**ঘ) `update-payment-status` — সম্পূর্ণ খোলা 🔴**
```js
// কোনো auth নেই
const { id, payment_status, payment_trx_id, status } = body;
UPDATE orders SET payment_status=?, payment_trx_id=?, status=? WHERE id=?
```
যে কেউ যেকোনো অর্ডারের `status` বদলে দিতে পারে (তৈরি না করা অর্ডারও)। এটা লাইভ থাকলে
আপনার অর্ডার-বই অনির্ভরযোগ্য।

**ঙ) `model-proxy`, `dev-query`, `ai-generate`**
- `model-proxy?url=` → যেকোনো `https://` হোস্ট (SSRF), শুধু `.glb/.gltf/.usdz` এক্সটেনশন চেক।
- `dev-query` → পাসওয়ার্ড ফাঁস হলে আনলিমিটেড SQL।
- `ai-generate` → `env.ADMIN_SECRET_TOKEN` **সেট না থাকলেই** পাবলিক; আপনার Gemini কোটা যে কেউ খরচ করবে।

### ৯.৪ ⚠️ সবচেয়ে বড় ঝুঁকি: খোলা **রাইট** অ্যাক্সেস

আপনি ঠিক ধরেছেন — পড়ার চেয়ে **লেখার** ঝুঁকি বেশি, কারণ:

| শুধু পড়তে পারলে | লিখতে পারলে |
|---|---|
| কাস্টমারের নাম/ফোন/ঠিকানা ফাঁস | দাম বদলানো (`update-product`) |
| অর্ডারের হিস্ট্রি ফাঁস | অর্ডার Paid করে দেওয়া (`update-payment-status`) |
| | যেকোনো অর্ডার ডিলিট (`delete-order`) |
| | পুরো ডেটাবেস মুছে ফেলা (`reset-db`) |
| | admin পাসওয়ার্ড বদলানো (`admin/add-mod`) |
| | থিম/ট্র্যাকিংয়ে JS ইনজেক্ট (`update-theme`) → সব ভিজিটরে XSS |

`admin-query` যেহেতু `UPDATE`/`DELETE`/`DROP` সব চালায়, আর সেটা ৯.৩(ক)-এর ফলব্যাক কী দিয়ে
খোলা যায় — তাই **সিকিউরিটির পুরো ছবিটা একটাই দুর্বলতার উপর দাঁড়িয়ে আছে: সাইনিং কী সেট আছে কি না।**

### ৯.৫ সমাধান — অগ্রাধিকার ক্রমে

**১. সাইনিং কী বাধ্যতামূলক করুন** (`_auth-helper.js`)
```js
const secret = env.ADMIN_SECRET_TOKEN || env.JWT_SECRET;
if (!secret) {
  return new Response(JSON.stringify({success:false,error:'Server misconfigured'}),
    { status: 500, headers: CORS });
}
```
সাথে `ADMIN_SECRET_TOKEN` = ৩২+ বাইটের র্যান্ডম। এটা করলেই ৯.৩(ক), (খ), (গ) তিনটাই অনেকটা বন্ধ হয়।

**২. `dev-query.js` ডিলিট করুন।** ওটার কাজ `admin-query.js`-ই করে, কিন্তু টোকেন দিয়ে।
`bypass_auth.js`-ও ডিলিট করুন।

**৩. `_headers`-এ `/api/*` এর জন্য বাধ্যতামূলক auth** — একটা shared middleware বানিয়ে
`functions/api/_middleware.js` হিসেবে বসান, যাতে নতুন এন্ডপয়েন্টেও auth ভুলে যাওয়া না যায়:
```js
// functions/api/_middleware.js
import { verifyAdminRequest } from './_auth-helper.js';
const PUBLIC = new Set(['/api/public-data','/api/public-reviews','/api/checkout-data',
  '/api/save-order','/api/verify-promo','/api/admin-login','/api/verify-tx']);
export async function onRequest(context) {
  const p = new URL(context.request.url).pathname;
  if (PUBLIC.has(p)) return context.next();
  if (p.startsWith('/api/user/') || p.startsWith('/api/mod/')) return context.next();
  const u = await verifyAdminRequest(context.request, context.env);
  if (!u) return new Response('{"success":false,"error":"Unauthorized"}', {status:401});
  return context.next();
}
```

**৪. `update-payment-status`-এ auth + এক-মুখী নিয়ম** — শুধু অ্যাডমিন (অথবা signed gateway callback
`WEBHOOK_SECRET` দিয়ে), আর `Paid` থেকে `Unpaid`-এ ফেরা যাবে না।

**৫. টাকা সার্ভারে হিসাব করুন** — `save-order.js`-এ:
```js
// ক্লায়েন্টের subtotal/grand_total বাদ দিন; শুধু items:[{id, variant, size, qty}] নিন
const ids = items.map(i => i.id);
const rows = await env.DB.prepare(
  `SELECT id, base_price, flash_sale_price, variants FROM products WHERE id IN (${ids.map(()=>'?').join(',')})`
).bind(...ids).all();
// প্রতিটা দাম products থেকে নিন, delivery_zones থেকে চার্জ, promos থেকে ছাড়, তারপর মোট
```
এতে §৮-এর দাম-জালিয়াতি বন্ধ হয়।

**৬. `d1-query` / `admin-query`-তে**: `_token` body থেকে নেওয়া বন্ধ করুন (শুধু header),
`Access-Control-Allow-Origin` কে নিজের ডোমেইনে সীমিত করুন, আর `admins` ব্লক রেজেক্সের বদলে
টেবিল-allowlist ব্যবহার করুন (`PRAGMA`/`sqlite_schema` থেকে পড়ে)।

**৭. `model-proxy`**: হোস্ট allowlist —
```js
const ALLOWED = [/\.r2\.dev$/i, /^yourbucket\./i];
if (!ALLOWED.some(r => r.test(parsedTarget.hostname))) return new Response('Forbidden',{status:403});
```

**৮. `.env` গিট থেকে সরান** — `git rm --cached .env`, পাসওয়ার্ড/টোকেন রোটেট,
`git filter-repo` দিয়ে হিস্টরি থেকে মুছুন (`admin123` ইতিমধ্যেই প্রকাশ্য, ধরে নিন ফাঁস)।

**৯. রেট লিমিট** — `/api/admin-login`, `/api/verify-promo`, `/api/save-order`-এ KV/DO দিয়ে
IP-ভিত্তিক থ্রটল (এখন ব্রুটফোর্স বা অর্ডার-স্প্যামের কোনো বাধা নেই)।

---

## ১০. পারফরম্যান্স — `report.json` যা বলছে

লাইভ সাইটে চালানো Lighthouse 13.5:

| মেট্রিক | মান | স্কোর |
|---|---|---|
| Performance | — | **0.20** |
| LCP | **11.2 s** | 0 |
| TBT | 1,040 ms | 0.26 |
| CLS | 0.399 | 0.25 |
| FCP | 4.6 s | 0.14 |
| মোট বাইট | **9,154 KiB** | 0.5 |
| Bootup time | 1.9 s | 0 |
| Main-thread work | 3.8 s | 0 |

**মূল অপরাধী (নেটওয়ার্ক লগ থেকে):**
1. **একটা 8.26 MB PNG** — `i.ibb.co/bj8SytQ7/Gemini-Generated-Image-…png`। `srcset` নেই,
   width/height নেই (তাই CLS 0.399), `fetchpriority` নেই। এটাই LCP এলিমেন্ট।
2. `Promise.all([p1…p8])` (`index.html:414`) — আটটা প্রমিজ আসলে **একই** `/public-data`
   রেসপন্সের `.then()`, তাই পুরো ক্যাটালগ + সেটিংস + সেকশন না আসা পর্যন্ত কিছুই আঁকে না। টেক্সট
   ডেটার আগে রেন্ডার হওয়া অসম্ভব, কারণ টেক্সট ওই পেলোডের ভেতরেই।
3. বাকি প্রোডাক্ট ৫০টার চাঙ্কে স্ট্রিম হয় লোডার লুকানোর **পরে** ৩০০ ms বিলম্বে (`index.html:487`)।
4. `https://unpkg.com/lucide@latest` — **আনপিনড + SRI ছাড়া**, ১০৫ KB, ব্লকিং (তিনটা পেজে)।
5. `fraud-chack.html`-এ `cdn.tailwindcss.com` (JIT কম্পাইলার, ১২৭ KB) — বাকি সব পেজ প্রি-বিল্ড CSS ব্যবহার করে।
6. GTM + gtag + Meta Pixel + Clarity = ~৪৪০ KB eagerly।

**সস্তা জয়:** ছবিটা WebP/AVIF-এ ২ সাইজে + `width`/`height` + `fetchpriority="high"`;
`lucide` পিন করে self-host; `/public-data?meta=1` দিয়ে ছোট প্রাথমিক পেলোড; মার্কেটিং ট্যাগ
প্রথম ইন্টার্যাকশনের পরে লোড; `product.html:965`-এর `loadImgProgressive()` হেল্পারটা
`index.html` ও `shop.html`-এও ব্যবহার করুন (ওখানে এখন `gallery_images[0]` সোজা `src`-এ যায়)।

⚠️ নোট: `getImgThumb()` (`config.js`) আসলে থাম্বনেইল বানায় **না** — `#rx_thumb=` ফ্র্যাগমেন্ট
বের করে একই URL দেয়। মানে "থাম্ব" = ফুল-সাইজ ছবি। ছবি রিসাইজ করতে হলে আপলোডের সময়
করতে হবে (R2/ImgBB), ক্লায়েন্টে নয়।

---

## ১১. টেস্ট ও CI

**অটোমেটেড টেস্ট: শূন্য।** `git ls-files | grep -E '(test|spec)\.js$'` শুধু `e-commarce/`-এর
ভেতরের ভেন্ডর করা CodeMirror ফাইল মেলে — প্রজেক্টের নিজের একটাও না।

সবচেয়ে সহজে টেস্ট করার মতো কোড:
- `assets/js/feature-flags.js` → `parseFeatureExpression()` / `generateFeatureExpression()`
  pure ফাংশন, round-trip করা যায়, `build.js` আগেই `require()` করে।
- `checkout.html`-এর ডিসকাউন্ট হিসাব (`del_reward: free|amount|percent` + `del_disc_cap`)।
- `functions/api/verify-promo.js`-এর targeting।

CI (`.github/workflows/`):
| ওয়ার্কফ্লো | কাজ | ⚠️ |
|---|---|---|
| `static.yml` | GitHub Pages-এ ডিপ্লয় | Functions ছাড়া, তাই API কাজ করবে না |
| `send-campaign.yml` | Gmail SMTP দিয়ে ইমেইল | — |
| `update-theme.yml` | অ্যাডমিন থেকে `theme.css` কমিট | ইনপুট `echo` করে লেখে (shell interpolation) |
| `update-tracking.yml` | `tracking-config.json` কমিট | একই সমস্যা |

কোনো লিন্ট, `node --check`, বা টেস্ট-গেট নেই।

---

## ১২. লোকাল ডেভেলপমেন্ট

```bash
npm install
npm run dev          # http-server :3000 — শুধু স্ট্যাটিক, API নেই
node server.js       # :8080 — শুধু স্ট্যাটিক
```
⚠️ দুটোর কোনোটাই `/api/*`, `/public-data`, `/checkout-data` সার্ভ করে না, তাই চেকআউট ফ্লো
লোকালি টেস্ট করা যায় না। সঠিক উপায়:

```bash
npm i -g wrangler
wrangler pages dev . --d1=DB=<database-id> --kv=USERS_KV
```
তারপর `localhost:8788`-এ পুরো Functions + D1 বাস্তবসম্মতভাবে চলবে। `build.js` চালালে
`config.js` পুনর্লিখিত হবে — তাই লোকালে `.env` থেকে env দিয়ে চালান।

---

## ১৩. ফাইল ম্যাপ — কোথায় কী বদলাবেন

| কাজ | ফাইল |
|---|---|
| ফিচার/প্ল্যান | `assets/js/feature-flags.js` (+ `rx-flag-studio.html`) |
| কোন ভ্যারিয়েবল ডিপ্লয়ে যায় | `build.js`, `.env.example` |
| হোমপেজ | `index.html` (+ `assets/js/template-v3.js` v3 লেআউটের জন্য) |
| প্রোডাক্ট পেজ | `product.html` |
| শপ/ফিল্টার | `shop.html`, `functions/_lib/render-shop.js` |
| চেকআউট | `checkout.html`, `functions/api/save-order.js` |
| অর্ডার/পেমেন্ট | `functions/api/update-order.js`, `update-payment-status.js` |
| অ্যাডমিন UI | **`redesign-admin-dashboard-ui/src/`** (বান্ডল নয়!) |
| অ্যাডমিন নেভ/গেট | `redesign-admin-dashboard-ui/src/nav.tsx`, `components/Layout.tsx` |
| ব্র্যান্ড/মাল্টি-স্টোর | `functions/_lib/brand.js`, `assets/js/brand-context.js` |
| SEO/সাইটম্যাপ | `functions/sitemap.xml.js`, `functions/_lib/render-*.js` |
| DB স্কিমা | `d1_full_schema.sql` + `migrations/` |
| ক্যাশ/হেডার | `_headers`, `_redirects`, `sw.js` |

---

## ১৪. রিপো হাইজিন — কী কী বাদ দেওয়া যায়

| জিনিস | পরিমাণ | কেন আছে / কেন বাদ |
|---|---|---|
| `e-commarce/` | **২,৫৫৪ ফাইল (~১০ MB, ৮৭%)** | পুরো CodeIgniter 4 ট্রি, কোথাও রেফারেন্স নেই → বাদ |
| `checkout*.html` কপি | ৯টা (`_good`, `live_`, `old_`, `original_`, `original_utf8`, `temp_`, `current_broken`, `example`) | কোনটা আসল বোঝা যায় না → শুধু `checkout.html` রাখুন |
| `fix_*.js`, `patch*.js`, `scratch_*.js`, `apply_*.js` | ৩০+ | এক-বারের রেজেক্স স্ক্রিপ্ট, ভুলে চালালে চেকআউট ভাঙবে → বাদ |
| `*.txt` ডাম্প | `checkout_changes.txt` (1.8 MB), `diff.txt`, `corrupted_lines*.txt`, `align.txt` | কাজ শেষ → বাদ |
| `admin/*.html` (১৯টা) | ৮৫৩ KB × ১৯ = **১৬ MB** | বিল্ড আর্টিফ্যাক্ট → `.gitignore` করে বিল্ডে জেনারেট |
| `public_data.json` | ৪৮ KB, **UTF-16LE BOM** | লিগ্যাসি ফলব্যাক (`index.html:363`)। UTF-16 হলেও `r.json()` পড়ে ফেলে, কিন্তু `fetch().text()` করলে ভাঙবে → UTF-8 করুন বা মুছুন |
| `loading.json`, `blocks.json`, `admin_blocks*.json` | — | স্ক্রিপ্টের ইনপুট, অব্যবহৃত |
| `assets/js/piexif.js`, `image-seo-injector.js`, `r2-uploader.js` | — | কোনো HTML লোড করে না |
| `assets/js/cf-db.js` | — | `/api/cf/<table>` ডাকে, সেই রুট নেই; `CONFIG.CF_WORKER_URL` কখনো সেট হয় না |
| `d1-api-worker/` | — | `wrangler.toml`-এ এখনো `your-database-name-here` |

⚠️ `_headers`-এ ৯টা ডুপ্লিকেট চেকআউট পেজের `noindex` এন্ট্রি আছে — মানে কেউ জানে এগুলো
জঞ্জাল, কিন্তু মুছে না, শুধু লুকানো হয়েছে। ডিলিট করলে `_headers`-ও পরিষ্কার হবে।

---

## ১৫. এগিয়ে যাওয়ার ক্রম (পরামর্শ)

1. **সিকিউরিটি বন্ধ করুন** — §৯.৫ এর ১, ২, ৪, ৮ নম্বর (কয়েক ঘণ্টার কাজ, সবচেয়ে বেশি লাভ)
2. **`npm run build:admin`** যোগ করুন — এরপর অ্যাডমিনের যেকোনো কাজ সম্ভব হবে (§৭)
3. **`RxGate()`** হেল্পার — একটাই ফাংশন, স্টোরফ্রন্ট + অ্যাডমিন দুই জায়গায়; §৬.৩-এর ৩৮টা ফিচার এতেই ঢুকে যাবে
4. **টেস্ট শুরু** — `feature-flags.js` + চেকআউট টোটাল (§১১)
5. **দাম সার্ভারে হিসাব** — `save-order.js` (§৯.৫-৫)
6. **ছবি + `/public-data` পেলোড ভাগ** — Lighthouse ০.২০ → সবচেয়ে বড় লাভ (§১০)
7. **`e-commarce/` ও ৩০+ ফিক্স স্ক্রিপ্ট বাদ** — রিপো অর্ধেক হবে (§১৪)
8. `README`-এর এই ফাইলটা আপডেট রাখুন — প্রতিটা প্ল্যান/ফিচার বদলে §৬ বদলাবে

---

## ১৬. ডকুমেন্ট ম্যাপ (আর কোন ফাইলে কী আছে)

| ফাইল | বিষয় | অবস্থা |
|---|---|---|
| `README.md` | এই ফাইল — বর্তমান সত্য | ✅ |
| `PROJECT_SUMMARY.md` | গল্পের ছলে পুরো প্রজেক্ট | ⚠️ Supabase-ভিত্তিক, পুরনো |
| `APPWRITE_SETUP.md`, `APPWRITE_CHECKLIST.txt` | Appwrite সেটআপ | ⚠️ অব্যবহৃত প্রোভাইডার |
| `AUTH_EMAIL_SETUP.md` | Gmail SMTP + GitHub Actions ইমেইল | ✅ প্রাসঙ্গিক |
| `R2_IMAGE_SETUP.md` | Cloudflare R2 আপলোড | ✅ (`r2m` ফিচার) |
| `GTM_TRACKING_README.md` | GTM/GA4 | ✅ (`pxl` ফিচার) |
| `cloudflare_d1_schema.md` | D1 স্কিমা নোট | ⚠️ `d1_full_schema.sql`-এর সাথে মিলিয়ে দেখুন |
| `SITE_IMPROVEMENT_SUGGESTIONS.md` | পারফরম্যান্স সাজেশন | 📄 ধারণা |
| `image-seyestem.md`, `variabol.md`, `file-location.md`, `project.md` | ছবি/env/ফাইল ম্যাপ | 📄 আংশিক পুরনো |
| `report.json` | Lighthouse রান | 📊 ডেটা |

---

*শেষ আপডেট: ২০২৬-১২-০৯ · কোডবেস `0ecda62` · সব সংখ্যা ওই কমিটে স্ক্রিপ্ট চালিয়ে যাচাই করা।*
