# Freelancing By Rifat — E-Commerce Platform

একাধিক ক্লায়েন্টকে বিক্রি/হস্তান্তর করার জন্য বানানো একটা বাংলাদেশ-কেন্দ্রিক e-commerce টেমপ্লেট।
স্টোরফ্রন্ট স্ট্যাটিক HTML, ব্যাকএন্ড Cloudflare Pages Functions + D1, অ্যাডমিন প্যানেল React (সোর্স) →
সিঙ্গল-ফাইল বান্ডল (ডিপ্লয়), আর পেমেন্ট গেটওয়ের জন্য আলাদা PHP প্রক্সি — এই চারটা আলাদা স্তর একসাথে আছে।

> **এই ডকুমেন্টের উদ্দেশ্য:** রিপোতে এতদিন কোনো `README.md` ছিল না, আর `PROJECT_SUMMARY.md` লেখা হয়েছে
> পুরনো Supabase-ভিত্তিক স্থাপত্য ধরে নিয়ে — যা এখন আর সত্য নয়। তাই এখানে **বর্তমান কোডে যা আসলে আছে**
> সেটাই লেখা হয়েছে, ইচ্ছা বা প্ল্যান নয়। যেখানে কোড আর দাবি মেলে না, সেটাও লেখা আছে (`⚠️` চিহ্ন দিয়ে)।
> প্রমাণ ছাড়া কিছু লেখা হয়নি — প্রতিটা সংখ্যার পাশে ফাইল/পাথ দেওয়া আছে যাতে নিজে যাচাই করতে পারেন।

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
