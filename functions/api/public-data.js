import {
    ensureBrandSchema,
    resolveBrand,
    getAllActiveBrands,
    mergeSettingsWithBrand,
    filterCatalogForBrandContext,
    isCategoryVisibleOnBrand,
    getSubBrandEnvColors
} from '../_lib/brand.js';
import { resolveEnvFeatures } from '../_lib/feature-flags.js';

// ── ক্যাশ নীতি (এক জায়গায়, সব রেসপন্সে একই) ──────────────────────────────────
//
//  br  = ব্রাউজার (০ সেকেন্ড — ব্রাউজার সবসময় Cloudflare edge থেকে নেবে)
//  CDN = Cloudflare edge (১ ঘণ্টা — ফাংশন ২৪ বার/দিনের বেশি চলে না)
//
//  স্ব-নিয়ন্ত্রিত: হেডারেই বলে দেওয়া হচ্ছে, তাই Dashboard-এ আলাদা Cache Rule
//  বানাতে হবে না। রুল বানালেও এটা তার সাথে সাংঘর্ষিক নয় (একই মান)।
const CACHE_TTL = 3600;     // ১ ঘণ্টা (Cloudflare Edge + Workers Cache API)
const BROWSER_TTL = 0;      // ০ সেকেন্ড (অ্যাডমিন ক্যাশ পার্জের সাথে সাথেই ব্রাউজার আপডেট পাবে; D1 লোড ১ ঘণ্টা এজ ক্যাশে সেভ থাকে)
const CACHE_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": `public, max-age=${BROWSER_TTL}, s-maxage=${CACHE_TTL}, stale-while-revalidate=120`,
    "CDN-Cache-Control": `public, max-age=${CACHE_TTL}, stale-while-revalidate=120`
};
// ?nocache=1 দিলে ক্যাশ বাইপাস — টেস্টিং/ডিবাগের জন্য (লাইভ ডেটা দেখতে)
const NO_CACHE_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "CDN-Cache-Control": "no-store"
};

function buildPublicDataCacheKey(url) {
    const clean = new URL(url.origin + url.pathname);
    ['brand', 'brand_id', 'chunk', 'product_id', 'all', 'limit'].forEach((k) => {
        const v = url.searchParams.get(k);
        if (v !== null && v !== '') clean.searchParams.set(k, v.trim());
    });
    return new Request(clean.toString(), { method: 'GET' });
}

function respondWithEdgeCache(context, cache, cacheKey, noCache, bodyStr, extraHeaders) {
    const base = noCache ? NO_CACHE_HEADERS : CACHE_HEADERS;
    const headers = Object.assign({}, base, extraHeaders || {}, {
        "X-Cache": noCache ? "BYPASS" : "MISS"
    });
    const res = new Response(bodyStr, { headers });
    // Store in Cloudflare Workers Cache API so subsequent hits skip D1 completely for 1 hour
    if (cache && !noCache && context.waitUntil) {
        context.waitUntil(cache.put(cacheKey, res.clone()).catch(() => {}));
    }
    return res;
}

export async function onRequestGet(context) {
    const { env } = context;
    if (!env.DB) return Response.json({ success: false, error: "Database not configured" });

    try {
        const url = new URL(context.request.url);
        const { flags: envFeatures } = resolveEnvFeatures(env);
        // ?nocache=1 বা `ecch` ফিচার অফ থাকলে ক্যাশ বাইপাস
        const noCache = url.searchParams.get("nocache") === "1" || envFeatures.ecch === false;

        // Check Workers Cache API BEFORE ensureBrandSchema or any D1 query so cached hits cost 0 D1 reads.
        let edgeCache = null;
        const cacheKey = buildPublicDataCacheKey(url);
        if (!noCache) {
            try {
                edgeCache = (typeof caches !== 'undefined' && caches.default) ? caches.default : null;
                if (edgeCache) {
                    const hit = await edgeCache.match(cacheKey);
                    if (hit) {
                        const hitHeaders = new Headers(hit.headers);
                        hitHeaders.set("X-Cache", "HIT");
                        return new Response(hit.body, { status: hit.status, headers: hitHeaders });
                    }
                }
            } catch (e) {
                edgeCache = null;
            }
        }

        await ensureBrandSchema(env);

        const brandParam = (url.searchParams.get("brand") || url.searchParams.get("brand_id") || "").trim();
        const chunkParam = url.searchParams.get("chunk");
        const singlePid = url.searchParams.get("product_id");
        const rawFeatureFlagsExpr = String((env && (env.FEATURE_FLAGS || env.FEATURES || env.PACKAGE || env.SITE_FEATURES)) || 'all').trim();
        // Disable SQL chunking if `chnk` flag is explicitly off in env.FEATURE_FLAGS
        const loadAll = url.searchParams.get("all") === "1" || envFeatures.chnk === false;

        // ── চাঙ্কিং সেটিংস ───────────────────────────────────────────────────
        // ১ম রিকোয়েস্টে মাত্র ২০টি → প্রথম impression ব্লাজিং ফাস্ট (১ RTT)
        // এরপর প্রতি চাঙ্কে ১০০টি → কম কল, কম লেটেন্সি, কম ফাংশন খরচ
        //
        //   ৫,০০০ প্রোডাক্ট  =  ২০ + (৫০ × ১০০)  →  ৫০ চাঙ্ক
        //   ১০,০০০ প্রোডাক্ট =  ২০ + (১০০ × ১০০) → ১০০ চাঙ্ক
        //
        // Workers Free: ১,০০,০০০ রিকোয়েস্ট/দিন। ২৪ বার রিফ্রেশে ৫০ চাঙ্ক =
        // ১,২০০ কল/দিন — বাজেটের ১.২%।
        const INITIAL_PRODUCT_COUNT = 20;
        const CHUNK_SIZE = 100;

        let activeBrand = null;
        if (brandParam) {
            const resolved = await resolveBrand(env, brandParam, true);
            activeBrand = resolved.brand;
        }

        // 1. Single product lookup FIRST (for product page direct access — NEVER fetches full product catalog!)
        if (singlePid) {
            const sPidClean = String(singlePid).trim();
            const sPidLower = sPidClean.toLowerCase();

            const [rawSettingsRes, categories, product_categories, allBrands, found] = await Promise.all([
                env.DB.prepare("SELECT * FROM settings WHERE id = 1").all().catch(() => ({ results: [] })),
                env.DB.prepare("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order").all().catch(() => ({ results: [] })),
                env.DB.prepare("SELECT * FROM product_categories").all().catch(() => ({ results: [] })),
                getAllActiveBrands(env),
                env.DB.prepare(
                    "SELECT * FROM products WHERE is_active = 1 AND (id = ? OR lower(sku) = ? OR lower(slug) = ?) LIMIT 1"
                ).bind(sPidClean, sPidLower, sPidLower).first().catch(() => null)
            ]);

            const brandMap = new Map(allBrands.map(b => [b.id, b]));
            const rawSettings = (rawSettingsRes.results && rawSettingsRes.results.length) ? rawSettingsRes.results[0] : {};
            const mainStoreName = rawSettings.store_name || 'Store';

            // Fetch up to 12 related products (lightweight query — never full DB)
            let relatedRaw = [];
            if (found) {
                const relRes = await env.DB.prepare(
                    found.brand_id
                        ? "SELECT * FROM products WHERE is_active = 1 AND id != ? AND brand_id = ? ORDER BY is_featured DESC, created_at DESC LIMIT 12"
                        : "SELECT * FROM products WHERE is_active = 1 AND id != ? ORDER BY is_featured DESC, created_at DESC LIMIT 12"
                ).bind(...(found.brand_id ? [found.id, found.brand_id] : [found.id])).all().catch(() => ({ results: [] }));
                relatedRaw = relRes.results || [];
            }

            const miniCatalog = filterCatalogForBrandContext({
                allCategories: categories.results || [],
                allProducts: found ? [found, ...relatedRaw] : relatedRaw,
                productCategories: product_categories.results || [],
                activeBrand,
                brandMap,
                mainStoreName
            });

            const enrichedFound = found ? miniCatalog.enrichProduct(found) : null;
            const enrichedRelated = relatedRaw.map(r => miniCatalog.enrichProduct(r));
            const prodBrand = (enrichedFound && enrichedFound.brand_slug)
                ? (allBrands.find(b => b.slug === enrichedFound.brand_slug) || activeBrand)
                : activeBrand;
            const prodSettings = mergeSettingsWithBrand(rawSettings, prodBrand || null);

            const prodCategories = (categories.results || []).filter(c =>
                isCategoryVisibleOnBrand(c, prodBrand ? prodBrand.id : null)
            );

            return respondWithEdgeCache(context, edgeCache, cacheKey, noCache, JSON.stringify({
                success: true,
                product: enrichedFound,
                related_products: enrichedRelated,
                brand: prodBrand || null,
                brands: allBrands,
                settings: prodSettings,
                categories: prodCategories,
                product_categories: product_categories.results || []
            }));
        }

        // ── 1b. ⚡ কাস্টমার ভিডিও রিভিউ লেজি চাঙ্ক (?chunk=videos) — ১ ঘণ্টা এজ ক্যাশ ──
        // Chunk 0 (প্রাথমিক ২০টি প্রোডাক্ট লোড) হালকা রাখতে এবং <=২০ প্রোডাক্টের ছোট স্টোরেও
        // ভিডিও লোড নিশ্চিত করতে (যেখানে ?chunk=1 কখনো কল হয় না) আলাদা এজ-ক্যাশড চাঙ্ক ব্যবহার করা হয়েছে।
        if (chunkParam === "videos") {
            let videoRows = [];
            let dbFailed = false;
            try {
                const vRes = await env.DB.prepare(
                    "SELECT id, title, video_url, sort_order, is_active, created_at FROM customer_videos WHERE is_active = 1 ORDER BY sort_order ASC, created_at DESC LIMIT 60"
                ).all();
                videoRows = (vRes && Array.isArray(vRes.results)) ? vRes.results : [];
            } catch (err) {
                // Only treat missing table as empty; avoid caching transient D1 failures for 1h
                const msg = String((err && err.message) || '');
                if (!/no such table/i.test(msg)) dbFailed = true;
                videoRows = [];
            }
            return respondWithEdgeCache(context, edgeCache, cacheKey, noCache || dbFailed, JSON.stringify({
                success: true,
                chunk: "videos",
                count: videoRows.length,
                videos: videoRows
            }), { "X-Cache-Mode": (noCache || dbFailed) ? "bypass" : "edge-1h" });
        }

        // ── 1c. ⚡ বাল্ক কাস্টমার রিভিউ চাঙ্ক (?chunk=reviews) — ১ ঘণ্টা এজ + ডোমেইন ক্যাশ ──
        // /api/public-data এর আওতায় রাখায় বিদ্যমান Cloudflare Domain Cache Rule অটো-ক্যাশ করে।
        // TODO(reviews-cache): Customer-submitted product reviews stay in this dedicated single cached
        // Function call (separate from Chunk 0 video reviews) — follow-up review caching work planned here.
        if (chunkParam === "reviews") {
            if (envFeatures.rev === false) {
                return respondWithEdgeCache(context, edgeCache, cacheKey, noCache, JSON.stringify({
                    success: true,
                    chunk: "reviews",
                    count: 0,
                    data: [],
                    by_product: {},
                    disabled: true
                }), { "X-Cache-Mode": noCache ? "bypass" : "edge-1h" });
            }
            const rawLim = parseInt(url.searchParams.get("limit") || "500", 10);
            const revLimit = Number.isFinite(rawLim) && rawLim > 0 ? Math.min(rawLim, 1000) : 500;
            let revRows = [];
            let dbFailed = false;
            try {
                const rRes = await env.DB.prepare(
                    "SELECT * FROM reviews WHERE is_approved = 1 ORDER BY created_at DESC LIMIT ?"
                ).bind(revLimit).all();
                revRows = (rRes && Array.isArray(rRes.results)) ? rRes.results : [];
            } catch (err) {
                const msg = String((err && err.message) || '');
                if (!/no such table/i.test(msg)) dbFailed = true;
                revRows = [];
            }
            const byProduct = {};
            for (let i = 0; i < revRows.length; i++) {
                const row = revRows[i];
                const pid = String(row.product_id || '').trim();
                if (!pid) continue;
                if (!byProduct[pid]) byProduct[pid] = [];
                byProduct[pid].push(row);
            }
            return respondWithEdgeCache(context, edgeCache, cacheKey, noCache || dbFailed, JSON.stringify({
                success: true,
                chunk: "reviews",
                count: revRows.length,
                data: revRows,
                by_product: byProduct
            }), { "X-Cache-Mode": (noCache || dbFailed) ? "bypass" : "edge-1h" });
        }

        // ── 2. ⚡ আসল SQL চাঙ্কিং (?chunk=1, ?chunk=2, ...) — পূর্ণ ক্যাটালগের আগেই রিটার্ন! ──
        // আগে পূর্ণ products টেবিল টেনে তারপর chunkParam চেক হচ্ছিল, তাই D1 রিড কমেনি।
        // এখন শুধু LIMIT 101 OFFSET ... + হালকা ক্যাটাগরি/ব্র্যান্ড ম্যাপ পড়ে সঙ্গে সঙ্গে রিটার্ন করে।
        if (chunkParam) {
            const chunkNum = Math.max(1, parseInt(chunkParam, 10) || 1);
            const offset = INITIAL_PRODUCT_COUNT + (chunkNum - 1) * CHUNK_SIZE;

            const pChunkQuery = activeBrand
                ? env.DB.prepare(
                    `SELECT * FROM products
                     WHERE is_active = 1 AND (brand_id = ? OR brand_id IS NULL OR brand_id = '')
                     ORDER BY is_featured DESC, created_at DESC
                     LIMIT ? OFFSET ?`
                ).bind(String(activeBrand.id), CHUNK_SIZE + 1, offset)
                : env.DB.prepare(
                    `SELECT * FROM products
                     WHERE is_active = 1
                     ORDER BY is_featured DESC, created_at DESC
                     LIMIT ? OFFSET ?`
                ).bind(CHUNK_SIZE + 1, offset);

            const [chunkRes, catRes, pcRes, allBrandsChunk, settingsNameRes] = await Promise.all([
                pChunkQuery.all().catch(() => ({ results: [] })),
                env.DB.prepare("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order").all().catch(() => ({ results: [] })),
                env.DB.prepare("SELECT * FROM product_categories").all().catch(() => ({ results: [] })),
                getAllActiveBrands(env),
                env.DB.prepare("SELECT store_name FROM settings WHERE id = 1 LIMIT 1").first().catch(() => null)
            ]);

            const chunkRows = chunkRes.results || [];
            const hasExtra = chunkRows.length > CHUNK_SIZE;
            const rawSlice = hasExtra ? chunkRows.slice(0, CHUNK_SIZE) : chunkRows;

            const brandMapChunk = new Map(allBrandsChunk.map(b => [b.id, b]));
            const chunkCatalog = filterCatalogForBrandContext({
                allCategories: catRes.results || [],
                allProducts: rawSlice,
                productCategories: pcRes.results || [],
                activeBrand,
                brandMap: brandMapChunk,
                mainStoreName: (settingsNameRes && settingsNameRes.store_name) || 'Store'
            });

            const chunkPayload = {
                success: true,
                chunk: chunkNum,
                count: chunkCatalog.products.length,
                has_more: hasExtra,
                next_chunk: hasExtra ? (chunkNum + 1) : null,
                products: chunkCatalog.products
            };
            // Return resolved env feature flags on chunk=1 (0 extra DB queries) so Admin syncRuntimeFeatures()
            // never gets stuck on stale localStorage['rx_site_config'] when FEATURE_FLAGS changes to 'all'.
            if (chunkNum === 1) {
                chunkPayload.site_config = {
                    features: envFeatures,
                    feature_flags_raw: rawFeatureFlagsExpr
                };
            }
            return respondWithEdgeCache(context, edgeCache, cacheKey, noCache, JSON.stringify(chunkPayload));
        }

        const pSettings = env.DB.prepare("SELECT * FROM settings WHERE id = 1");
        const pProductCategories = env.DB.prepare("SELECT * FROM product_categories");
        const pCategories = env.DB.prepare("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order");
        // মেইন সাইটের ১ম লোডে মাত্র ২০টা রো + index-only COUNT(*) পড়ি (৫,০০০ রো পড়ি না)
        const fastInitialOnly = (!loadAll && !activeBrand);
        const pProducts = fastInitialOnly
            ? env.DB.prepare("SELECT * FROM products WHERE is_active = 1 ORDER BY is_featured DESC, created_at DESC LIMIT ?").bind(INITIAL_PRODUCT_COUNT + 1)
            : env.DB.prepare("SELECT * FROM products WHERE is_active = 1 ORDER BY is_featured DESC, created_at DESC");
        const pCount = fastInitialOnly
            ? env.DB.prepare("SELECT COUNT(*) AS cnt FROM products WHERE is_active = 1").first().catch(() => ({ cnt: 0 }))
            : Promise.resolve(null);
        const pPromos = env.DB.prepare("SELECT id, code, discount, disc_type, disc_val, max_cap, min_spend, del_reward, del_disc_amount, del_disc_cap, applicable_products, applicable_categories, applicable_districts, applicable_payments, usage_limit, expires_at, brand_id FROM promos WHERE is_active = 1 AND LOWER(COALESCE(type, 'public')) = 'public' AND COALESCE(is_repeated_config, 0) = 0 ORDER BY id DESC LIMIT 20");
        // Include customer_videos inside Chunk 0 so storefront loads videos, social links & contact email in 1 single edge-cached Function call.
        const pVideos = env.DB.prepare("SELECT id, title, video_url, sort_order, is_active, created_at FROM customer_videos WHERE is_active = 1 ORDER BY sort_order ASC, created_at DESC LIMIT 60");

        let pBanners, pSections;
        if (activeBrand) {
            pBanners = env.DB.prepare("SELECT * FROM banners WHERE is_active = 1 AND brand_id = ? ORDER BY sort_order").bind(activeBrand.id);
            pSections = env.DB.prepare("SELECT * FROM home_sections WHERE is_active = 1 AND brand_id = ? ORDER BY sort_order").bind(activeBrand.id);
        } else {
            pBanners = env.DB.prepare("SELECT * FROM banners WHERE is_active = 1 AND (brand_id IS NULL OR brand_id = '') ORDER BY sort_order");
            pSections = env.DB.prepare("SELECT * FROM home_sections WHERE is_active = 1 AND (brand_id IS NULL OR brand_id = '') ORDER BY sort_order");
        }

        const [rawSettingsRes, banners, categories, products, countRes, home_sections, product_categories, allBrands, promosRes, videosRes] = await Promise.all([
            pSettings.all(),
            pBanners.all().catch(() => ({ results: [] })),
            pCategories.all().catch(() => ({ results: [] })),
            pProducts.all().catch(() => ({ results: [] })),
            pCount,
            pSections.all().catch(() => ({ results: [] })),
            pProductCategories.all().catch(() => ({ results: [] })),
            getAllActiveBrands(env),
            pPromos.all().catch(() => ({ results: [] })),
            pVideos.all().catch(() => ({ results: [] }))
        ]);

        const activeBrandId = activeBrand ? String(activeBrand.id) : null;
        const nowMs = Date.now();
        const publicPromos = (promosRes.results || []).filter(pr => {
            if (pr.expires_at) {
                const t = Date.parse(pr.expires_at);
                if (!Number.isNaN(t) && t < nowMs) return false;
            }
            const rawBid = pr.brand_id ? String(pr.brand_id).trim() : '';
            const pBid = rawBid.toLowerCase() === 'main' ? '' : rawBid;
            if (activeBrandId) {
                if (pBid && pBid !== activeBrandId) return false;
            } else {
                if (pBid) return false;
            }
            return true;
        });

        const brandMap = new Map(allBrands.map(b => [b.id, b]));
        const rawSettings = (rawSettingsRes.results && rawSettingsRes.results.length) ? rawSettingsRes.results[0] : {};
        const mergedSettings = mergeSettingsWithBrand(rawSettings, activeBrand);
        const mainStoreName = rawSettings.store_name || 'Store';

        const rawVersion = (env.template || env.TEMPLATE || env.TEMPLATE_VERSION || env.VERSION || env.SITE_VERSION || env.THEME_VERSION || '').toString().trim().toLowerCase();
        const templateVersion = (rawVersion === 'v3' || rawVersion === '3') ? 'v3' : ((rawVersion === 'v2' || rawVersion === '2') ? 'v2' : ((rawVersion === 'v1' || rawVersion === '1') ? 'v1' : null));

        // Env-driven storefront toggles (ride along in the 1h edge-cached public-data payload with 0 DB overhead)
        const rawLangEnv = (env.LANGUAGE || env.language || env.DEFAULT_LANG || env.SITE_LANG || 'en').toString().trim().toLowerCase();
        const defaultLang = (rawLangEnv === 'bn' || rawLangEnv === 'bangla' || rawLangEnv === 'bengali' || rawLangEnv === 'বাংলা') ? 'bn' : 'en';
        const rawStepsEnv = (env.CHECKOUT_STEPS || env.CHECKOUT_STEP_MODE || '3').toString().trim();
        const checkoutSteps = (rawStepsEnv === '2' && envFeatures.ck2s !== false) ? 2 : 3;

        let brandColors = env.BRAND_COLORS || env.THEME_COLORS || env.THEME_CSS || null;
        if (activeBrand) {
            const envSubColors = getSubBrandEnvColors(env, activeBrand.slug);
            const hasDbColors = activeBrand.theme_colors_obj && Object.keys(activeBrand.theme_colors_obj).length > 0;
            if (envSubColors || hasDbColors) {
                brandColors = JSON.stringify({
                    ...(activeBrand.theme_colors_obj || {}),
                    ...(envSubColors || {})
                });
            }
        }

        const allProductsRaw = products.results || [];
        const rawInitialSlice = fastInitialOnly ? allProductsRaw.slice(0, INITIAL_PRODUCT_COUNT) : allProductsRaw;

        const catalog = filterCatalogForBrandContext({
            allCategories: categories.results || [],
            allProducts: rawInitialSlice,
            productCategories: product_categories.results || [],
            activeBrand,
            brandMap,
            mainStoreName
        });

        const allProducts = catalog.products;
        const filteredCategories = catalog.categories;

        // 3. Master JSON load -> First 20 products ONLY for instant 1st impression!
        const initialProducts = (loadAll || fastInitialOnly) ? allProducts : allProducts.slice(0, INITIAL_PRODUCT_COUNT);
        const totalProductsCount = fastInitialOnly
            ? Math.max(initialProducts.length, Number((countRes && countRes.cnt) || 0))
            : allProducts.length;
        const remainingCount = Math.max(0, totalProductsCount - (fastInitialOnly ? rawInitialSlice.length : initialProducts.length));
        const hasMore = fastInitialOnly ? (allProductsRaw.length > INITIAL_PRODUCT_COUNT) : (!loadAll && remainingCount > 0);
        const totalChunks = hasMore ? Math.max(1, Math.ceil(remainingCount / CHUNK_SIZE)) : 0;

        // Build sanitized floating Support Dock metadata from ai_config / settings / messaging_apps.
        // Never expose API keys here; only tell the client whether GEMINI_LIVE_API_KEY exists in env.
        let parsedAiCfg = {};
        try {
            parsedAiCfg = (typeof mergedSettings.ai_config === 'string' && mergedSettings.ai_config.trim())
                ? JSON.parse(mergedSettings.ai_config)
                : ((mergedSettings.ai_config && typeof mergedSettings.ai_config === 'object') ? mergedSettings.ai_config : {});
        } catch (e) {
            parsedAiCfg = {};
        }
        let parsedMsgApps = [];
        try {
            parsedMsgApps = (typeof mergedSettings.messaging_apps === 'string' && mergedSettings.messaging_apps.trim())
                ? JSON.parse(mergedSettings.messaging_apps)
                : (Array.isArray(mergedSettings.messaging_apps) ? mergedSettings.messaging_apps : []);
        } catch (e) {
            parsedMsgApps = [];
        }
        const findMsgContact = (keyName) => {
            const found = parsedMsgApps.find(a => a && String(a.key || '').toLowerCase() === keyName && a.enabled && a.contact);
            return found ? String(found.contact).trim() : '';
        };
        const dockCfg = (parsedAiCfg && parsedAiCfg.supportDock && typeof parsedAiCfg.supportDock === 'object')
            ? parsedAiCfg.supportDock
            : null;
        const hasEnvAiKey = Boolean(env && (env.GEMINI_LIVE_API_KEY || env.GEMINI_API_KEY));
        const rawWa = String(mergedSettings.whatsapp_number || rawSettings.whatsapp_number || '').trim();
        // Hydrate TikTok & Contact Email from ai_config so no D1 schema migration is required across client DBs.
        mergedSettings.tiktok_url = String(mergedSettings.tiktok_url || parsedAiCfg.tiktokUrl || '').trim();
        mergedSettings.support_email = String(mergedSettings.support_email || parsedAiCfg.supportEmail || '').trim();
        const supportDock = {
            whatsapp: dockCfg
                ? (dockCfg.whatsappEnabled !== false ? String(dockCfg.whatsapp || rawWa || '').trim() : '')
                : (findMsgContact('whatsapp') || rawWa),
            telegram: dockCfg
                ? (dockCfg.telegramEnabled !== false ? String(dockCfg.telegram || '').trim() : '')
                : findMsgContact('telegram'),
            call: dockCfg
                ? (dockCfg.callEnabled !== false ? String(dockCfg.call || '').trim() : '')
                : '',
            imo: dockCfg
                ? (dockCfg.imoEnabled !== false ? String(dockCfg.imo || '').trim() : '')
                : findMsgContact('imo'),
            ai_enabled: dockCfg
                ? Boolean(dockCfg.aiEnabled !== false && (envFeatures.aic !== false || envFeatures.aiv !== false))
                : Boolean((parsedAiCfg.chatEnabled !== false || parsedAiCfg.voiceEnabled !== false) && (envFeatures.aic !== false || envFeatures.aiv !== false)),
            has_env_ai_key: hasEnvAiKey
        };

        const data = {
            settings: mergedSettings,
            main_settings: {
                store_name: rawSettings.store_name || 'Store',
                logo_url: rawSettings.logo_url || '',
                favicon_url: rawSettings.favicon_url || ''
            },
            brand: activeBrand || null,
            brands: allBrands,
            banners: banners.results || [],
            categories: filteredCategories,
            products: initialProducts,
            initial_count: initialProducts.length,
            chunk_size: CHUNK_SIZE,
            total_products: totalProductsCount,
            has_more: hasMore,
            next_chunk: hasMore ? 1 : null,
            total_chunks: totalChunks,
            home_sections: home_sections.results || [],
            product_categories: product_categories.results || [],
            promos: publicPromos,
            videos: (videosRes && Array.isArray(videosRes.results)) ? videosRes.results : [],
            tawk_widget_url: env.TAWK_WIDGET_URL || null,
            template_version: templateVersion,
            brand_colors: brandColors,
            site_config: {
                checkout_steps: checkoutSteps,
                default_lang: defaultLang,
                features: envFeatures,
                feature_flags_raw: rawFeatureFlagsExpr,
                // Ride along cached D1 whatsapp_number, support_dock & ai_max_discount (0 extra API calls)
                whatsapp_number: rawWa,
                support_dock: supportDock,
                ai_max_discount: (() => {
                    const v = Number(parsedAiCfg?.maxAiDiscount);
                    if (Number.isFinite(v) && v >= 0) return Math.min(5000, Math.round(v));
                    return 50;
                })()
            }
        };

        return respondWithEdgeCache(context, edgeCache, cacheKey, noCache, JSON.stringify({ success: true, data }));
    } catch (e) {
        return Response.json({ success: false, error: e.message });
    }
}
