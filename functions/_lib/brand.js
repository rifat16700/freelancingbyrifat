// ============================================================
// Multi-Brand Core Helper for Cloudflare Pages Functions
// Handles:
// - Reserved slug validation
// - Safe auto-migration (ensures brands, brand_slug_history & brand_id columns exist)
// - Resolving active brands & slug history (301 redirect support)
// - Merging brand settings with global store settings
// - Rewriting internal anchor links & injecting window.__BRAND__ + theme CSS
// ============================================================

import { hasEnvFeature } from './feature-flags.js';

export const RESERVED_SLUGS = new Set([
    '.well-known', 'api', 'admin', 'assets', 'functions', 'migrations', 'scripts', 'supabase', 'worker', 'wp', '3d',
    'stup-site', 'setup-site', 'stup-site.html', 'setup-site.html', 'proxy-hosting',
    'public-data', 'checkout-data', 'public-reviews',
    'shop', 'product', 'cart', 'checkout', 'track', 'policies', 'return-policy', 'return-policy.html', 'team', 'profile',
    'login', 'register', 'forgot-password', 'success', 'invoice', 'offline', '404',
    // 'fraud-chack' intentionally removed — Fraud Check is now integrated inside /admin/#/orders
    'full-page-demo', 'hero-v2-demo', 'pricing-section', 'premium_e_commerce_pricing',
    'rx-flag-studio', 'rx-flag-studio.html', 'theme-studio', 'theme-studio.html',
    'appwrite-schema-builder', 'sitemap', 'sitemap.xml', 'robots', 'robots.txt',
    // Prevent multi-brand router from intercepting Loader.io verification file, /benchmark-report, static /audio, or public /about & /about-website pages as a 404 brand slug (/load-test intentionally disabled -> 404)
    'benchmark-report',
    'audio', 'audio.html',
    'about', 'about.html', 'about-website', 'about-website.html',
    'loaderio-f823ef5d65a5b82f03e374e535b0aad4', 'loaderio-f823ef5d65a5b82f03e374e535b0aad4.txt', 'loaderio-f823ef5d65a5b82f03e374e535b0aad4.html',
    'favicon', 'favicon.ico', 'sw', 'sw.js', 'index', 'index.html', 'public_data.json'
]);

let _migrationDone = false;

/**
 * Ensures multi-brand tables and columns exist in D1 automatically on first request.
 * Safe to run repeatedly; ignores "duplicate column" errors.
 */
export async function ensureBrandSchema(env, force = false) {
    if ((!force && _migrationDone) || !env || !env.DB) return;
    _migrationDone = true;
    try {
        await env.DB.prepare(`
            CREATE TABLE IF NOT EXISTS brands (
                id TEXT PRIMARY KEY,
                slug TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                tagline TEXT DEFAULT '',
                logo_url TEXT DEFAULT '',
                favicon_url TEXT DEFAULT '',
                theme_colors TEXT DEFAULT '{}',
                seo_title TEXT DEFAULT '',
                seo_description TEXT DEFAULT '',
                seo_keywords TEXT DEFAULT '',
                seo_og_image TEXT DEFAULT '',
                footer_text TEXT DEFAULT '',
                settings_override TEXT DEFAULT '{}',
                is_active INTEGER DEFAULT 1,
                sort_order INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `).run().catch(() => {});

        // Self-heal older D1 `brands` tables that may be missing newer columns
        try {
            const info = await env.DB.prepare("PRAGMA table_info(brands)").all();
            const existingCols = new Set((info.results || []).map(r => String(r.name || '').toLowerCase()));
            const requiredBrandCols = [
                ['slug', "TEXT DEFAULT ''"],
                ['name', "TEXT DEFAULT ''"],
                ['tagline', "TEXT DEFAULT ''"],
                ['logo_url', "TEXT DEFAULT ''"],
                ['favicon_url', "TEXT DEFAULT ''"],
                ['theme_colors', "TEXT DEFAULT '{}'"],
                ['seo_title', "TEXT DEFAULT ''"],
                ['seo_description', "TEXT DEFAULT ''"],
                ['seo_keywords', "TEXT DEFAULT ''"],
                ['seo_og_image', "TEXT DEFAULT ''"],
                ['footer_text', "TEXT DEFAULT ''"],
                ['settings_override', "TEXT DEFAULT '{}'"],
                ['is_active', "INTEGER DEFAULT 1"],
                ['sort_order', "INTEGER DEFAULT 0"],
                ['created_at', "TEXT DEFAULT CURRENT_TIMESTAMP"]
            ];
            for (const [colName, colDef] of requiredBrandCols) {
                if (!existingCols.has(colName)) {
                    await env.DB.prepare(`ALTER TABLE brands ADD COLUMN ${colName} ${colDef}`).run().catch(() => {});
                }
            }
        } catch (e) {
            // Non-fatal
        }

        await env.DB.prepare(`
            CREATE TABLE IF NOT EXISTS brand_slug_history (
                old_slug TEXT PRIMARY KEY,
                brand_id TEXT NOT NULL,
                changed_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `).run().catch(() => {});

        await env.DB.prepare(`
            CREATE TABLE IF NOT EXISTS home_sections (
                id            TEXT PRIMARY KEY,
                title         TEXT DEFAULT '',
                subtitle      TEXT DEFAULT '',
                type          TEXT DEFAULT 'category',
                section_type  TEXT DEFAULT 'grid',
                category_id   TEXT DEFAULT NULL,
                product_ids   TEXT DEFAULT '[]',
                max_products  INTEGER DEFAULT 10,
                sort_order    INTEGER DEFAULT 0,
                display_order INTEGER DEFAULT 0,
                is_active     INTEGER DEFAULT 1,
                data          TEXT DEFAULT '{}',
                brand_id      TEXT DEFAULT NULL,
                created_at    TEXT DEFAULT CURRENT_TIMESTAMP
            )
        `).run().catch(() => {});

        const alterStmts = [
            "ALTER TABLE products ADD COLUMN brand_id TEXT DEFAULT NULL",
            "ALTER TABLE products ADD COLUMN show_on_main INTEGER DEFAULT 0",
            "ALTER TABLE products ADD COLUMN product_source TEXT DEFAULT NULL",
            "ALTER TABLE categories ADD COLUMN brand_id TEXT DEFAULT NULL",
            "ALTER TABLE categories ADD COLUMN shared_brand_ids TEXT DEFAULT '[]'",
            "ALTER TABLE categories ADD COLUMN share_include_products INTEGER DEFAULT 0",
            "ALTER TABLE categories ADD COLUMN share_url_mode TEXT DEFAULT 'brand'",
            "ALTER TABLE banners ADD COLUMN brand_id TEXT DEFAULT NULL",
            "ALTER TABLE home_sections ADD COLUMN brand_id TEXT DEFAULT NULL",
            "ALTER TABLE home_sections ADD COLUMN type TEXT DEFAULT 'category'",
            "ALTER TABLE home_sections ADD COLUMN section_type TEXT DEFAULT 'grid'",
            "ALTER TABLE home_sections ADD COLUMN category_id TEXT DEFAULT NULL",
            "ALTER TABLE home_sections ADD COLUMN product_ids TEXT DEFAULT '[]'",
            "ALTER TABLE home_sections ADD COLUMN max_products INTEGER DEFAULT 10",
            "ALTER TABLE home_sections ADD COLUMN sort_order INTEGER DEFAULT 0",
            "ALTER TABLE home_sections ADD COLUMN display_order INTEGER DEFAULT 0",
            "ALTER TABLE home_sections ADD COLUMN is_active INTEGER DEFAULT 1",
            "ALTER TABLE home_sections ADD COLUMN data TEXT DEFAULT '{}'",
            "ALTER TABLE orders ADD COLUMN brand_id TEXT DEFAULT NULL",
            "ALTER TABLE orders ADD COLUMN order_group_id TEXT DEFAULT NULL",
            "ALTER TABLE promos ADD COLUMN brand_id TEXT DEFAULT NULL"
        ];
        for (const sql of alterStmts) {
            await env.DB.prepare(sql).run().catch(() => {});
        }
    } catch (e) {
        // Non-fatal
    }
}

/**
 * Safely parses categories.shared_brand_ids into an array of brand IDs (or '__main__').
 */
export function parseSharedBrands(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(x => String(x || '').trim()).filter(Boolean);
    try {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr.map(x => String(x || '').trim()).filter(Boolean);
    } catch (e) {}
    return [];
}

/**
 * Checks whether a category row should be visible on the given brand storefront (or Main Site when brandId is null/empty).
 */
export function isCategoryVisibleOnBrand(cat, brandId) {
    if (!cat) return false;
    const shared = parseSharedBrands(cat.shared_brand_ids);
    const catBrand = (cat.brand_id && String(cat.brand_id).trim()) ? String(cat.brand_id).trim() : null;
    if (brandId) {
        return catBrand === brandId || shared.includes(brandId);
    } else {
        return !catBrand || shared.includes('__main__');
    }
}

/**
 * Automatically adds `brandId` (or '__main__' if product is on main site / showOnMain = 1)
 * to `categories.shared_brand_ids` for each selected category so existing categories are reused
 * without duplicating category rows in D1.
 */
export async function autoShareCategoriesForProduct(env, categoryIds, brandId, showOnMain = 0) {
    if (!env || !env.DB || !Array.isArray(categoryIds) || categoryIds.length === 0) return;
    await ensureBrandSchema(env);
    for (const cid of categoryIds) {
        if (!cid) continue;
        try {
            const cat = await env.DB.prepare(
                "SELECT id, brand_id, shared_brand_ids FROM categories WHERE id = ? LIMIT 1"
            ).bind(cid).first();
            if (!cat) continue;
            const catBrand = (cat.brand_id && String(cat.brand_id).trim()) ? String(cat.brand_id).trim() : null;
            const shared = parseSharedBrands(cat.shared_brand_ids);
            let changed = false;

            if (brandId) {
                if (catBrand !== brandId && !shared.includes(brandId)) {
                    shared.push(brandId);
                    changed = true;
                }
            }
            if ((!brandId || Number(showOnMain) === 1) && catBrand) {
                if (!shared.includes('__main__')) {
                    shared.push('__main__');
                    changed = true;
                }
            }

            if (changed) {
                await env.DB.prepare(
                    "UPDATE categories SET shared_brand_ids = ? WHERE id = ?"
                ).bind(JSON.stringify(shared), cat.id).run();
            }
        } catch (e) {}
    }
}

/**
 * Determines the canonical brand (or null for Main Site) for a product, taking into account
 * its own `brand_id` AND any shared categories (`share_include_products = 1` + `share_url_mode`).
 */
export function resolveProductCanonicalBrand(product, prodCategories, brandMap, activeBrand = null) {
    if (!product) return { canonicalBrand: null, urlMode: 'main' };

    // Check if any category of this product has product-sharing enabled (`share_include_products = 1`)
    const sharedProductCats = (prodCategories || []).filter(c => c && Number(c.share_include_products) === 1);

    // If a shared category explicitly forces Main Site URL (`share_url_mode === 'main'`) and product is a main site product (or shared to main)
    const forceMainCat = sharedProductCats.find(c => String(c.share_url_mode || '').toLowerCase() === 'main');
    if (forceMainCat && !product.brand_id) {
        return { canonicalBrand: null, urlMode: 'main' };
    }

    // If product directly belongs to an active brand
    if (product.brand_id && brandMap && brandMap.has(product.brand_id)) {
        // Unless a shared category on this brand product explicitly says use 'main' URL mode
        if (forceMainCat) {
            return { canonicalBrand: null, urlMode: 'main' };
        }
        return { canonicalBrand: brandMap.get(product.brand_id), urlMode: 'brand' };
    }

    // If product is a Main Site product (`!product.brand_id`) but belongs to a category shared with a brand in 'brand' URL mode
    const brandModeCat = sharedProductCats.find(c => String(c.share_url_mode || 'brand').toLowerCase() === 'brand');
    if (brandModeCat && brandMap) {
        if (brandModeCat.brand_id && brandMap.has(brandModeCat.brand_id)) {
            return { canonicalBrand: brandMap.get(brandModeCat.brand_id), urlMode: 'brand' };
        }
        const sharedIds = parseSharedBrands(brandModeCat.shared_brand_ids).filter(id => id !== '__main__' && brandMap.has(id));
        if (activeBrand && sharedIds.includes(activeBrand.id)) {
            return { canonicalBrand: activeBrand, urlMode: 'brand' };
        }
        if (sharedIds.length > 0) {
            return { canonicalBrand: brandMap.get(sharedIds[0]), urlMode: 'brand' };
        }
    }

    return { canonicalBrand: null, urlMode: 'main' };
}

/**
 * Filters and enriches products and categories for either a Brand Storefront (`activeBrand`) or Main Site (`null`),
 * respecting both product-level `brand_id`/`show_on_main` and category-level `shared_brand_ids`/`share_include_products`/`share_url_mode`.
 */
export function filterCatalogForBrandContext({
    allCategories = [],
    allProducts = [],
    productCategories = [],
    activeBrand = null,
    brandMap = new Map(),
    mainStoreName = 'Online Store'
}) {
    const catMap = new Map();
    allCategories.forEach(c => { if (c && c.id) catMap.set(c.id, c); });

    const prodToCats = new Map();
    productCategories.forEach(pc => {
        if (!pc || !pc.product_id || !pc.category_id) return;
        const c = catMap.get(pc.category_id);
        if (!c) return;
        if (!prodToCats.has(pc.product_id)) prodToCats.set(pc.product_id, []);
        prodToCats.get(pc.product_id).push(c);
    });

    const targetBrandId = activeBrand ? activeBrand.id : null;
    const visibleCatIdsFromProducts = new Set();

    const enrichProduct = (p) => {
        if (!p) return p;
        const pCats = prodToCats.get(p.id) || [];
        const { canonicalBrand, urlMode } = resolveProductCanonicalBrand(p, pCats, brandMap, activeBrand);
        // Strip private admin/AI-only metadata so product_source never leaks to public storefront browsers.
        const { product_source: _privateSource, ...publicProduct } = p;
        return {
            ...publicProduct,
            brand_slug: canonicalBrand ? canonicalBrand.slug : '',
            brand_name: canonicalBrand ? canonicalBrand.name : (mainStoreName || 'Online Store'),
            canonical_url_mode: urlMode
        };
    };

    const filteredProducts = [];
    for (const p of allProducts) {
        if (!p) continue;
        // Skip products belonging to deleted/inactive brands
        if (p.brand_id && !brandMap.has(p.brand_id)) continue;

        const pCats = prodToCats.get(p.id) || [];
        let visible = false;

        if (targetBrandId) {
            // Viewing a Brand Storefront
            if (p.brand_id === targetBrandId) {
                visible = true;
            } else {
                // Check if any category of this product is shared with this brand and has `share_include_products = 1`
                visible = pCats.some(c => isCategoryVisibleOnBrand(c, targetBrandId) && Number(c.share_include_products) === 1);
            }
        } else {
            // Viewing Main Site
            if (!p.brand_id || Number(p.show_on_main) === 1) {
                visible = true;
            } else {
                // Check if any category of this product is shared with Main Site and has `share_include_products = 1`
                visible = pCats.some(c => isCategoryVisibleOnBrand(c, null) && Number(c.share_include_products) === 1);
            }
        }

        if (visible) {
            pCats.forEach(c => visibleCatIdsFromProducts.add(c.id));
            filteredProducts.push(enrichProduct(p));
        }
    }

    const filteredCategories = allCategories.filter(c => {
        if (!c) return false;
        if (isCategoryVisibleOnBrand(c, targetBrandId)) return true;
        if (visibleCatIdsFromProducts.has(c.id)) return true;
        return false;
    });

    return {
        products: filteredProducts,
        categories: filteredCategories,
        enrichProduct,
        prodToCats
    };
}

export function cleanSlug(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
}

export function isReservedSlug(slug) {
    const s = cleanSlug(slug);
    if (!s) return true;
    if (s.includes('.')) return true; // static files (.html, .js, .css, .png, etc.)
    if (RESERVED_SLUGS.has(s)) return true;
    return false;
}

export function isValidBrandSlug(slug) {
    const s = cleanSlug(slug);
    if (!s || isReservedSlug(s)) return false;
    return /^[a-z0-9][a-z0-9-]{1,39}$/.test(s);
}

/**
 * Resolves a brand by slug or id.
 * Returns:
 *   { brand: {...}, redirectSlug: null }          -> active brand matched
 *   { brand: {...}, redirectSlug: 'new-slug' }    -> matched via brand_slug_history (caller should 301)
 *   { brand: null, redirectSlug: null }           -> not found or inactive
 */
export async function resolveBrand(env, slugOrId, allowById = false) {
    if (!env || !env.DB || !slugOrId) return { brand: null, redirectSlug: null };
    const s = cleanSlug(slugOrId);
    if (!s) return { brand: null, redirectSlug: null };

    if (!allowById && isReservedSlug(s)) {
        return { brand: null, redirectSlug: null };
    }

    await ensureBrandSchema(env);

    try {
        let brand = await env.DB.prepare(
            "SELECT * FROM brands WHERE lower(slug) = ? AND is_active = 1 LIMIT 1"
        ).bind(s).first();

        if (!brand && allowById) {
            brand = await env.DB.prepare(
                "SELECT * FROM brands WHERE id = ? AND is_active = 1 LIMIT 1"
            ).bind(slugOrId.trim()).first();
        }

        if (brand) {
            return { brand: normalizeBrandRow(brand), redirectSlug: null };
        }

        // Check slug history for 301 redirect if admin renamed the brand path
        const hist = await env.DB.prepare(
            "SELECT brand_id FROM brand_slug_history WHERE lower(old_slug) = ? LIMIT 1"
        ).bind(s).first().catch(() => null);

        if (hist && hist.brand_id) {
            const targetBrand = await env.DB.prepare(
                "SELECT * FROM brands WHERE id = ? AND is_active = 1 LIMIT 1"
            ).bind(hist.brand_id).first().catch(() => null);
            if (targetBrand && targetBrand.slug && targetBrand.slug.toLowerCase() !== s) {
                return { brand: normalizeBrandRow(targetBrand), redirectSlug: targetBrand.slug };
            }
        }
    } catch (e) {}

    return { brand: null, redirectSlug: null };
}

export async function getAllActiveBrands(env) {
    if (!env || !env.DB) return [];
    await ensureBrandSchema(env);
    try {
        const res = await env.DB.prepare(
            "SELECT * FROM brands WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC"
        ).all();
        return (res?.results || []).map(normalizeBrandRow);
    } catch (e) {
        return [];
    }
}

export function normalizeBrandRow(b) {
    if (!b) return null;
    let themeColors = {};
    let settingsOverride = {};
    try {
        themeColors = typeof b.theme_colors === 'string' ? JSON.parse(b.theme_colors || '{}') : (b.theme_colors || {});
    } catch (e) { themeColors = {}; }
    try {
        settingsOverride = typeof b.settings_override === 'string' ? JSON.parse(b.settings_override || '{}') : (b.settings_override || {});
    } catch (e) { settingsOverride = {}; }

    return {
        ...b,
        slug: cleanSlug(b.slug),
        prefix: '/' + cleanSlug(b.slug),
        meta_title: b.seo_title || '',
        meta_description: b.seo_description || '',
        meta_keywords: b.seo_keywords || '',
        og_image: b.seo_og_image || '',
        theme_primary_color: themeColors.primary || '',
        theme_accent_color: themeColors.accent || '',
        whatsapp_number: settingsOverride.whatsapp_number || '',
        facebook_url: settingsOverride.facebook_url || '',
        instagram_url: settingsOverride.instagram_url || '',
        youtube_url: settingsOverride.youtube_url || '',
        social_links: {
            whatsapp: settingsOverride.whatsapp_number || '',
            phone: settingsOverride.whatsapp_number || '',
            facebook: settingsOverride.facebook_url || '',
            instagram: settingsOverride.instagram_url || '',
            youtube: settingsOverride.youtube_url || ''
        },
        theme_colors_obj: themeColors,
        settings_override_obj: settingsOverride
    };
}

/**
 * Merges global store settings with brand overrides (R3 & R4).
 * Payment, delivery, Telegram remain shared; name, logo, favicon, SEO, and optional social links override.
 */
export function mergeSettingsWithBrand(globalSettings, brand) {
    const base = { ...(globalSettings || {}) };
    if (!brand) return base;

    const mainStoreName = base.store_name || 'Online Store';
    const ov = brand.settings_override_obj || {};

    base.main_store_name = mainStoreName;
    base.main_logo_url = base.logo_url || '';
    base.store_name = brand.name || mainStoreName;

    if (brand.logo_url && brand.logo_url.trim()) base.logo_url = brand.logo_url.trim();
    if (brand.favicon_url && brand.favicon_url.trim()) {
        base.favicon_url = brand.favicon_url.trim();
    } else if (brand.logo_url && brand.logo_url.trim()) {
        // Avoid inheriting the main store's favicon when a sub-brand provides its own logo
        base.favicon_url = brand.logo_url.trim();
    }
    if (brand.footer_text && brand.footer_text.trim()) base.footer_text = brand.footer_text.trim();

    // SEO co-promotion (R4): merge brand + main keywords, format title/description
    base.seo_title = buildBrandSeoTitle(globalSettings, brand);
    base.seo_description = buildBrandSeoDescription(globalSettings, brand);
    base.seo_keywords = mergeBrandKeywords(globalSettings?.seo_keywords, brand.seo_keywords, brand.name, mainStoreName);
    if (brand.seo_og_image && brand.seo_og_image.trim()) {
        base.seo_og_image = brand.seo_og_image.trim();
    } else if (brand.logo_url && brand.logo_url.trim()) {
        base.seo_og_image = brand.logo_url.trim();
    }

    // Optional social/contact overrides from Brand editor (blank fields inherit Main Store settings automatically)
    const allowedOverrides = ['whatsapp_number', 'facebook_url', 'instagram_url', 'youtube_url', 'tiktok_url', 'support_email', 'messaging_apps', 'footer_text'];
    for (const key of allowedOverrides) {
        if (ov[key] !== undefined && ov[key] !== null && String(ov[key]).trim() !== '') {
            base[key] = ov[key];
        }
    }

    base.brand_id = brand.id;
    base.brand_slug = brand.slug;
    base.brand_name = brand.name;
    base.brand_tagline = brand.tagline || '';

    return base;
}

export function buildBrandSeoTitle(globalSettings, brand) {
    const mainName = globalSettings?.store_name || 'Online Store';
    if (!brand) {
        return globalSettings?.seo_title || `${mainName} — Online Shopping in Bangladesh`;
    }
    if (brand.seo_title && brand.seo_title.trim()) {
        const t = brand.seo_title.trim();
        return t.toLowerCase().includes(mainName.toLowerCase()) ? t : `${t} | ${mainName}`;
    }
    const tagline = (brand.tagline && brand.tagline.trim()) ? brand.tagline.trim() : `Official ${brand.name} Store`;
    return `${brand.name} — ${tagline} | ${mainName}`;
}

export function buildBrandSeoDescription(globalSettings, brand) {
    const mainName = globalSettings?.store_name || 'Online Store';
    const mainDesc = globalSettings?.seo_description || globalSettings?.footer_text || `Best quality products, fastest delivery, and cash on delivery all over Bangladesh.`;
    if (!brand) return mainDesc;
    if (brand.seo_description && brand.seo_description.trim()) {
        return brand.seo_description.trim();
    }
    return `${brand.name}${brand.tagline ? ' — ' + brand.tagline : ''}. An official ${mainName} brand store. ${mainDesc}`;
}

export function mergeBrandKeywords(mainKeywords, brandKeywords, brandName, mainName) {
    const parts = [];
    if (brandName) parts.push(brandName);
    if (brandKeywords) parts.push(...String(brandKeywords).split(','));
    if (mainName) parts.push(mainName);
    if (mainKeywords) parts.push(...String(mainKeywords).split(','));
    parts.push('online shopping bangladesh', 'ecommerce');

    const seen = new Set();
    const out = [];
    for (const raw of parts) {
        const k = String(raw || '').trim();
        if (!k) continue;
        const lower = k.toLowerCase();
        if (!seen.has(lower)) {
            seen.add(lower);
            out.push(k);
        }
    }
    return out.join(', ');
}

/**
 * Reads per-sub-brand color overrides from Cloudflare Env Vars:
 *   1. BRAND_COLORS_<SLUG> (uppercase, non-alphanumerics -> `_`, e.g. /royal-watch -> BRAND_COLORS_ROYAL_WATCH)
 *   2. SUB_BRAND_COLORS JSON map (e.g. {"watches":{"primary":"#0f766e"}})
 */
export function getSubBrandEnvColors(env, slug) {
    if (!env || !slug) return null;
    const rawSlug = String(slug).trim().toLowerCase().replace(/^\/+|\/+$/g, '').split('/')[0];
    if (!rawSlug) return null;
    const normKey = rawSlug.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!normKey) return null;

    const parseVal = (raw) => {
        if (!raw) return null;
        if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
        const trimmed = String(raw).trim();
        if (!trimmed) return null;
        try {
            if (trimmed.startsWith('{')) return JSON.parse(trimmed);
            if (trimmed.includes(':') || trimmed.includes('--')) {
                const map = {};
                trimmed.replace(/:root\s*\{/, '').replace(/\}/, '').split(';').forEach((pair) => {
                    const idx = pair.indexOf(':');
                    if (idx > 0) {
                        const k = pair.slice(0, idx).trim().replace(/^--/, '').replace(/-/g, '_');
                        const v = pair.slice(idx + 1).trim();
                        if (k && v) map[k] = v;
                    }
                });
                return Object.keys(map).length > 0 ? map : null;
            }
        } catch (e) {}
        return null;
    };

    // Priority 1: Direct BRAND_COLORS_<SLUG> env var
    const envVarName = 'BRAND_COLORS_' + normKey.toUpperCase();
    if (env[envVarName]) {
        const parsed = parseVal(env[envVarName]);
        if (parsed) return parsed;
    }

    // Priority 2: SUB_BRAND_COLORS JSON map fallback
    if (env.SUB_BRAND_COLORS) {
        try {
            const map = typeof env.SUB_BRAND_COLORS === 'string' ? JSON.parse(env.SUB_BRAND_COLORS) : env.SUB_BRAND_COLORS;
            if (map && typeof map === 'object') {
                const entry = map[rawSlug] || map[normKey];
                const parsed = parseVal(entry);
                if (parsed) return parsed;
                // Case-insensitive / separator-insensitive fallback scan
                for (const k of Object.keys(map)) {
                    const kn = String(k).trim().toLowerCase().replace(/^\/+|\/+$/g, '').split('/')[0].replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
                    if (kn === normKey) {
                        const p = parseVal(map[k]);
                        if (p) return p;
                    }
                }
            }
        } catch (e) {}
    }

    return null;
}

/**
 * Generates <script>window.__BRAND__=...</script> and optional theme CSS overrides to prepend into <head>.
 * Merges DB brand.theme_colors_obj with Cloudflare BRAND_COLORS_<SLUG> / SUB_BRAND_COLORS overrides.
 */
export function buildBrandHeadInjection(brand, globalSettings, env = null) {
    const mainName = globalSettings?.store_name || 'Online Store';
    const envSubColors = brand ? getSubBrandEnvColors(env, brand.slug) : null;
    const mergedColors = brand
        ? { ...(brand.theme_colors_obj || {}), ...(envSubColors || {}) }
        : {};

    const payload = brand ? {
        id: brand.id,
        slug: brand.slug,
        name: brand.name,
        tagline: brand.tagline || '',
        logo_url: brand.logo_url || '',
        favicon_url: brand.favicon_url || '',
        prefix: '/' + brand.slug,
        theme_colors: mergedColors,
        main_store_name: mainName
    } : {
        id: null,
        slug: '',
        name: mainName,
        tagline: '',
        logo_url: globalSettings?.logo_url || '',
        favicon_url: globalSettings?.favicon_url || '',
        prefix: '',
        theme_colors: {},
        main_store_name: mainName
    };

    const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
    let html = `\n    <script>window.__BRAND__ = ${safeJson};</script>`;

    if (brand && Object.keys(mergedColors).length > 0) {
        const cssMap = {
            primary: '--primary',
            primary_light: '--primary-light',
            primaryLight: '--primary-light',
            primary_dark: '--primary-dark',
            primaryDark: '--primary-dark',
            accent: '--accent',
            bg: '--bg',
            bg_light: '--bg-light',
            bgLight: '--bg-light',
            bg_card: '--bg-card',
            bgCard: '--bg-card',
            bg_subtle: '--bg-subtle',
            bgSubtle: '--bg-subtle',
            footer_bg: '--footer-bg',
            footerBg: '--footer-bg',
            border: '--border',
            border_light: '--border-light',
            borderLight: '--border-light',
            text_dark: '--text-dark',
            textDark: '--text-dark',
            text_body: '--text-body',
            textBody: '--text-body',
            text_muted: '--text-muted',
            textMuted: '--text-muted'
        };
        const safeColorRe = /^[#a-zA-Z0-9(),.\s%-]+$/;
        const seen = new Set();
        const rules = [];
        for (const [k, v] of Object.entries(mergedColors)) {
            const cssVar = cssMap[k];
            if (!cssVar || seen.has(cssVar)) continue;
            const val = String(v || '').trim();
            if (val && safeColorRe.test(val)) {
                seen.add(cssVar);
                rules.push(`${cssVar}: ${val} !important;`);
            }
        }
        if (rules.length > 0) {
            html += `\n    <style id="brandThemeOverride">:root { ${rules.join(' ')} }</style>`;
        }
    }
    return html;
}

/**
 * Rewrites static <a href="..."> inside HTMLRewriter so links stay within the current brand prefix.
 * Account/Auth pages (/login, /register, /profile, /forgot-password) remain shared at root.
 */
export function rewriteAnchorHref(href, brand) {
    if (!href || typeof href !== 'string') return null;
    const prefix = brand ? ('/' + brand.slug) : '';

    let clean = href.trim();
    if (clean === 'index.html' || clean === '/index.html' || clean === '/') {
        return prefix ? (prefix + '/') : '/';
    }
    if (clean.startsWith('shop.html')) clean = '/shop' + clean.slice('shop.html'.length);
    else if (clean.startsWith('/shop.html')) clean = '/shop' + clean.slice('/shop.html'.length);
    else if (clean.startsWith('product.html')) clean = '/product' + clean.slice('product.html'.length);
    else if (clean.startsWith('/product.html')) clean = '/product' + clean.slice('/product.html'.length);
    else if (clean === 'cart.html' || clean === '/cart.html') clean = '/cart';
    else if (clean === 'checkout.html' || clean === '/checkout.html') clean = '/checkout';
    else if (clean === 'policies.html' || clean === '/policies.html') clean = '/policies';
    else if (clean === 'team.html' || clean === '/team.html') clean = '/team';
    else if (clean === 'track.html' || clean === '/track.html') clean = '/track';
    else if (clean === 'success.html' || clean === '/success.html') clean = '/success';

    if (!prefix) return clean !== href ? clean : null;

    // Prefix brand-scoped routes
    const brandScopedPrefixes = ['/shop', '/product', '/cart', '/checkout', '/policies', '/team', '/track', '/success'];
    for (const p of brandScopedPrefixes) {
        if (clean === p || clean.startsWith(p + '?') || clean.startsWith(p + '#')) {
            return prefix + clean;
        }
    }
    return clean !== href ? clean : null;
}

export function escapeAttr(str) {
    return (str || '').toString()
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Serves the custom in-site 404.html page with HTTP 404 status.
 * - If `validBrand` is provided (user typed a wrong path under an active brand, e.g. /gadgets/wrong),
 *   the "Continue Shopping" button directs to `/<brand>/shop`.
 * - If `validBrand` is null (brand does not exist or is inactive),
 *   the "Continue Shopping" button directs to `/shop` (default main site shop).
 */
export async function serveNotFoundPage(context, validBrand = null) {
    const { request, env } = context;
    const targetShopUrl = (validBrand && validBrand.slug) ? `/${validBrand.slug}/shop` : '/shop';
    const targetLabel = (validBrand && validBrand.name) ? `Continue Shopping (${validBrand.name})` : 'Continue Shopping';
    try {
        let nfRes = await env.ASSETS.fetch(new Request(new URL('/404.html', request.url), { method: 'GET' }));
        if (!nfRes || nfRes.status === 301 || nfRes.status === 302 || nfRes.status === 307 || nfRes.status === 308 || !nfRes.body) {
            const loc = nfRes?.headers?.get('Location');
            if (loc) {
                nfRes = await env.ASSETS.fetch(new Request(new URL(loc, request.url), { method: 'GET' }));
            } else {
                nfRes = await env.ASSETS.fetch(new Request(new URL('/404', request.url), { method: 'GET' }));
            }
        }
        if (nfRes && nfRes.body) {
            const rewriter = new HTMLRewriter()
                .on('head', {
                    element(e) {
                        const script = `<script>window.__404_SHOP_URL__=${JSON.stringify(targetShopUrl)};window.__404_BRAND_NAME__=${JSON.stringify(validBrand?.name || '')};</script>`;
                        e.prepend(script, { html: true });
                    }
                })
                .on('a.btn-continue', {
                    element(e) {
                        e.setAttribute('href', targetShopUrl);
                    }
                });
            const transformed = rewriter.transform(nfRes);
            return new Response(transformed.body, {
                status: 404,
                headers: { 'Content-Type': 'text/html; charset=utf-8' }
            });
        }
    } catch (e) {}
    return Response.redirect(new URL(targetShopUrl, request.url).toString(), 302);
}

/**
 * Redirects URLs that mistakenly duplicate the site hostname as the first path segment
 * (e.g. `https://www.ranonex.shop/ranonex.shop/shop.html?cat=...` -> 301 `/shop?cat=...`).
 * Prevents Googlebot and legacy broken internal links from hitting `[brand]` as a 404.
 * Normal brand/static routes exit at zero extra DB cost because this runs before `resolveBrand`.
 */
export function redirectDuplicateHostPath(request, rawSlug, pathParts = [], env = null) {
    // Allow disabling 301 duplicate-host redirect via `dred` feature flag in env
    if (env && !hasEnvFeature(env, 'dred')) {
        return null;
    }
    const u = new URL(request.url);
    const host = u.hostname.toLowerCase();
    const bareHost = host.replace(/^www\./, '');
    const slugLower = String(rawSlug || '').toLowerCase();

    if (!slugLower || (slugLower !== host && slugLower !== bareHost && slugLower !== ('www.' + bareHost))) {
        return null;
    }

    const cleanRoutes = new Map([
        ['index.html', '/'],
        ['shop.html', '/shop'],
        ['product.html', '/product'],
        ['cart.html', '/cart'],
        ['checkout.html', '/checkout'],
        ['track.html', '/track'],
        ['policies.html', '/policies'],
        ['return-policy.html', '/return-policy'],
        ['team.html', '/team'],
        ['success.html', '/success'],
        ['login.html', '/login'],
        ['register.html', '/register'],
        ['profile.html', '/profile'],
        ['forgot-password.html', '/forgot-password']
    ]);

    const segments = (Array.isArray(pathParts) ? pathParts : [pathParts])
        .map(s => String(s || '').trim())
        .filter(Boolean);

    let cleanPath = '/' + segments.join('/');
    if (segments.length > 0) {
        const firstLower = segments[0].toLowerCase();
        if (cleanRoutes.has(firstLower)) {
            const mapped = cleanRoutes.get(firstLower);
            const rest = segments.slice(1).join('/');
            cleanPath = rest ? (mapped === '/' ? '/' + rest : mapped + '/' + rest) : mapped;
        }
    }

    u.pathname = cleanPath || '/';
    return Response.redirect(u.toString(), 301);
}

/**
 * Sets consistent Cloudflare Edge Cache headers on public SSR HTML responses
 * so Googlebot & repeat visitors hit the edge with zero D1/Worker overhead.
 * Browser cache stays max-age=0 so Cloudflare zone purges take effect immediately.
 * Pass ?nocache=1 to bypass edge caching during live debugging.
 */
export function inferIconMimeType(urlStr) {
    const lower = String(urlStr || '').toLowerCase().split('?')[0].split('#')[0];
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.ico')) return 'image/x-icon';
    return '';
}

/**
 * Builds dynamic favicon & touch-icon HTML tags from a store's DB favicon_url || logo_url.
 * Infers the real MIME type (important for .webp logos uploaded via auto-WebP) and avoids
 * hardcoding any default static icon URL.
 */
export function buildDynamicIconTags(faviconUrl) {
    const clean = String(faviconUrl || '').trim();
    if (!clean || /^data:|^blob:/i.test(clean)) return '';
    // Omit type="image/x-icon" for dynamic /favicon.ico because functions/favicon.ico.js
    // proxies the real D1 logo (often image/webp or image/png) with its actual Content-Type header.
    const lowerPath = clean.toLowerCase().split('?')[0];
    const mime = lowerPath.endsWith('/favicon.ico') ? '' : inferIconMimeType(clean);
    const typeAttr = mime ? ` type="${mime}"` : '';
    const escUrl = escapeAttr(clean);
    return `    <link rel="icon"${typeAttr} href="${escUrl}">\n    <link rel="shortcut icon"${typeAttr} href="${escUrl}">\n    <link rel="apple-touch-icon" href="${escUrl}">`;
}

export function applyEdgeCacheHeaders(headers, request, sMaxAge = 3600) {
    if (!headers) return;
    let bypass = false;
    try {
        bypass = new URL(request.url).searchParams.get('nocache') === '1';
    } catch (e) {}
    if (bypass) {
        headers.set('Cache-Control', 'private, no-store, max-age=0');
        headers.delete('CDN-Cache-Control');
        headers.set('X-SSR-SEO', '1-bypass');
        return;
    }
    const ttl = Math.max(60, parseInt(sMaxAge, 10) || 3600);
    headers.set('Cache-Control', `public, max-age=0, s-maxage=${ttl}, stale-while-revalidate=300`);
    headers.set('CDN-Cache-Control', `public, max-age=${ttl}, stale-while-revalidate=300`);
    headers.set('X-SSR-SEO', '1');
}



