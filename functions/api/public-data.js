import {
    ensureBrandSchema,
    resolveBrand,
    getAllActiveBrands,
    mergeSettingsWithBrand,
    filterCatalogForBrandContext,
    isCategoryVisibleOnBrand
} from '../_lib/brand.js';

// ── ক্যাশ নীতি (এক জায়গায়, সব রেসপন্সে একই) ──────────────────────────────────
//
//  br  = ব্রাউজার (৩০ সেকেন্ড — admin বদলালে গ্রাহক দ্রুত দেখবে)
//  CDN = Cloudflare edge (১ ঘণ্টা — ফাংশন ২৪ বার/দিনের বেশি চলে না)
//
//  স্ব-নিয়ন্ত্রিত: হেডারেই বলে দেওয়া হচ্ছে, তাই Dashboard-এ আলাদা Cache Rule
//  বানাতে হবে না। রুল বানালেও এটা তার সাথে সাংঘর্ষিক নয় (একই মান)।
const CACHE_TTL       = 3600;   // ১ ঘণ্টা
const BROWSER_TTL     = 30;     // ৩০ সেকেন্ড
const CACHE_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": `public, max-age=${BROWSER_TTL}, s-maxage=${CACHE_TTL}, stale-while-revalidate=120`
};
// ?nocache=1 দিলে ক্যাশ বাইপাস — টেস্টিং/ডিবাগের জন্য (লাইভ ডেটা দেখতে)
const NO_CACHE_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store, no-cache, must-revalidate"
};

export async function onRequestGet(context) {
    const { env } = context;
    if (!env.DB) return Response.json({ success: false, error: "Database not configured" });

    try {
        await ensureBrandSchema(env);

        const url = new URL(context.request.url);
        const brandParam = (url.searchParams.get("brand") || url.searchParams.get("brand_id") || "").trim();
        const chunkParam = url.searchParams.get("chunk");
        const singlePid = url.searchParams.get("product_id");
        const loadAll = url.searchParams.get("all") === "1";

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
        // ?nocache=1 → ক্যাশ বাইপাস (টেস্টিং: লাইভ ডেটা দেখতে)
        const noCache = url.searchParams.get("nocache") === "1";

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
            const mainStoreName = rawSettings.store_name || 'Ranonex';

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

            return new Response(JSON.stringify({
                success: true,
                product: enrichedFound,
                related_products: enrichedRelated,
                brand: prodBrand || null,
                brands: allBrands,
                settings: prodSettings,
                categories: prodCategories,
                product_categories: product_categories.results || []
            }), { headers: noCache ? NO_CACHE_HEADERS : CACHE_HEADERS });
        }

        const pSettings = env.DB.prepare("SELECT * FROM settings WHERE id = 1");
        const pProductCategories = env.DB.prepare("SELECT * FROM product_categories");
        const pCategories = env.DB.prepare("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order");
        const pProducts = env.DB.prepare("SELECT * FROM products WHERE is_active = 1 ORDER BY is_featured DESC, created_at DESC");
        const pPromos = env.DB.prepare("SELECT id, code, discount, disc_type, disc_val, max_cap, min_spend, del_reward, del_disc_amount, del_disc_cap, applicable_products, applicable_categories, applicable_districts, applicable_payments, usage_limit, expires_at, brand_id FROM promos WHERE is_active = 1 AND LOWER(COALESCE(type, 'public')) = 'public' AND COALESCE(is_repeated_config, 0) = 0 ORDER BY id DESC LIMIT 20");

        let pBanners, pSections;
        if (activeBrand) {
            pBanners = env.DB.prepare("SELECT * FROM banners WHERE is_active = 1 AND brand_id = ? ORDER BY sort_order").bind(activeBrand.id);
            pSections = env.DB.prepare("SELECT * FROM home_sections WHERE is_active = 1 AND brand_id = ? ORDER BY sort_order").bind(activeBrand.id);
        } else {
            pBanners = env.DB.prepare("SELECT * FROM banners WHERE is_active = 1 AND (brand_id IS NULL OR brand_id = '') ORDER BY sort_order");
            pSections = env.DB.prepare("SELECT * FROM home_sections WHERE is_active = 1 AND (brand_id IS NULL OR brand_id = '') ORDER BY sort_order");
        }

        const [rawSettingsRes, banners, categories, products, home_sections, product_categories, allBrands, promosRes] = await Promise.all([
            pSettings.all(),
            pBanners.all().catch(() => ({ results: [] })),
            pCategories.all().catch(() => ({ results: [] })),
            pProducts.all().catch(() => ({ results: [] })),
            pSections.all().catch(() => ({ results: [] })),
            pProductCategories.all().catch(() => ({ results: [] })),
            getAllActiveBrands(env),
            pPromos.all().catch(() => ({ results: [] }))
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
        const mainStoreName = rawSettings.store_name || 'Ranonex';

        const rawVersion = (env.template || env.TEMPLATE || env.TEMPLATE_VERSION || env.VERSION || env.SITE_VERSION || env.THEME_VERSION || '').toString().trim().toLowerCase();
        const templateVersion = (rawVersion === 'v3' || rawVersion === '3') ? 'v3' : ((rawVersion === 'v2' || rawVersion === '2') ? 'v2' : ((rawVersion === 'v1' || rawVersion === '1') ? 'v1' : null));

        let brandColors = env.BRAND_COLORS || env.THEME_COLORS || env.THEME_CSS || null;
        if (activeBrand && activeBrand.theme_colors_obj && Object.keys(activeBrand.theme_colors_obj).length > 0) {
            brandColors = activeBrand.theme_colors;
        }

        const allProductsRaw = products.results || [];
        // ── ⚡ চাঙ্ক রিকোয়েস্ট: এখানেই শেষ, পুরো ক্যাটালগ আর পার্স হয় না ──
        // 2. চাঙ্ক endpoint (?chunk=1, ?chunk=2, ...)
        //
        //    ⚡ এখানেই মূল অপ্টিমাইজেশন: চাঙ্ক চাইলে আর পুরো ক্যাটালগ টেনে
        //    স্লাইস কাটা হয় না — D1-তেই LIMIT/OFFSET দিয়ে শুধু দরকারি ১০০টা
        //    আনা হয়। ইনডেক্স (idx_products_active_sort) থাকায় SQLite সোজা
        //    OFFSET-এ লাফ দিতে পারে, পুরো টেবিল স্ক্যান করে না।
        //
        //    আগে:  ১০০ চাঙ্ক × ৫,০০০ রো = ৫,০০,০০০ রো/রিফ্রেশ
        //    এখন:  ১০০ চাঙ্ক × ১০০ রো   =  ১০,০০০ রো/রিফ্রেশ  (৫০ গুণ কম)
        if (chunkParam) {
            const chunkNum = Math.max(1, parseInt(chunkParam, 10) || 1);
            const offset = INITIAL_PRODUCT_COUNT + (chunkNum - 1) * CHUNK_SIZE;

            // ব্র্যান্ড ফিল্টার থাকলে SQL-এও brand_id বসাতে হবে, নাহলে
            // ব্র্যান্ড-স্পেসিফিক চাঙ্কে অন্য ব্র্যান্ডের প্রোডাক্ট ঢুকে যাবে।
            let chunkRows;
            if (activeBrand) {
                chunkRows = await env.DB.prepare(
                    `SELECT * FROM products
                     WHERE is_active = 1 AND (brand_id = ? OR brand_id IS NULL OR brand_id = '')
                     ORDER BY is_featured DESC, created_at DESC
                     LIMIT ? OFFSET ?`
                ).bind(String(activeBrand.id), CHUNK_SIZE + 1, offset).all()
                    .then(r => r.results || []).catch(() => null);
            } else {
                chunkRows = await env.DB.prepare(
                    `SELECT * FROM products
                     WHERE is_active = 1
                     ORDER BY is_featured DESC, created_at DESC
                     LIMIT ? OFFSET ?`
                ).bind(CHUNK_SIZE + 1, offset).all()
                    .then(r => r.results || []).catch(() => null);
            }


            if (chunkRows) {
                // +১ করে এনেছি — "আরও আছে কি না" জানতে
                const hasExtra = chunkRows.length > CHUNK_SIZE;
                const chunkProducts = hasExtra ? chunkRows.slice(0, CHUNK_SIZE) : chunkRows;

                return new Response(JSON.stringify({
                    success: true,
                    chunk: chunkNum,
                    count: chunkProducts.length,
                    has_more: hasExtra,
                    next_chunk: hasExtra ? (chunkNum + 1) : null,
                    products: chunkProducts
                }), { headers: noCache ? NO_CACHE_HEADERS : CACHE_HEADERS });
            }
            // SQL ব্যর্থ হলে নিচের সাধারণ পথে এগোবে (পুরনো আচরণ, সাইট ভাঙবে না)
        }

        const catalog = filterCatalogForBrandContext({
            allCategories: categories.results || [],
            allProducts: allProductsRaw,
            productCategories: product_categories.results || [],
            activeBrand,
            brandMap,
            mainStoreName
        });

        const allProducts = catalog.products;
        const filteredCategories = catalog.categories;


        // 3. Master JSON load -> First 20 products ONLY for instant 1st impression!
        const initialProducts = loadAll ? allProducts : allProducts.slice(0, INITIAL_PRODUCT_COUNT);
        const remainingCount  = Math.max(0, allProducts.length - initialProducts.length);
        const hasMore         = !loadAll && (remainingCount > 0);
        const totalChunks     = Math.ceil(remainingCount / CHUNK_SIZE);

        const data = {
            settings: mergedSettings,
            main_settings: {
                store_name: rawSettings.store_name || 'Ranonex',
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
            total_products: allProducts.length,
            has_more: hasMore,
            next_chunk: hasMore ? 1 : null,
            total_chunks: totalChunks,
            home_sections: home_sections.results || [],
            product_categories: product_categories.results || [],
            promos: publicPromos,
            tawk_widget_url: env.TAWK_WIDGET_URL || null,
            template_version: templateVersion,
            brand_colors: brandColors
        };

        return new Response(JSON.stringify({ success: true, data }), {
            headers: noCache ? NO_CACHE_HEADERS : CACHE_HEADERS
        });
    } catch (e) {
        return Response.json({ success: false, error: e.message });
    }
}
