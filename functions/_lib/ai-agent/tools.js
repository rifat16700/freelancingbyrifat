// functions/_lib/ai-agent/tools.js
// Runtime-agnostic store operations shared by REST (/api/agent/*) and MCP (/api/mcp).
// 17 Safe Power Tools — ZERO delete operations anywhere.

import { purgeAndWarmup } from '../../api/cache-helper.js';
import { ensureBrandSchema, autoShareCategoriesForProduct, resolveBrand } from '../brand.js';
import { isSafeHttpUrl, sanitizeCsvArray } from './http-utils.js';

export const ALLOWED_ORDER_STATUSES = [
    'Pending',
    'Confirmed',
    'Processing',
    'Shipped',
    'Delivered',
    'Cancelled',
];

export const ALLOWED_PAYMENT_STATUSES = [
    'Unpaid',
    'Advance Paid',
    'Paid',
];

export const ALLOWED_DEL_REWARDS = ['none', 'free', 'amount', 'percent'];

let _prodColsEnsured = false;

async function ensureProductColumns(env) {
    if (_prodColsEnsured || !env?.DB) return;
    const cols = [
        'sort_order INTEGER DEFAULT 0',
        'flash_sale_end TEXT DEFAULT NULL',
        'video_type TEXT DEFAULT "auto"',
        'sku TEXT DEFAULT NULL',
        'tags TEXT DEFAULT ""',
        'seo_keywords TEXT DEFAULT ""',
        'seo_title TEXT DEFAULT ""',
        'seo_description TEXT DEFAULT ""',
        'slug TEXT DEFAULT ""',
        'brand_id TEXT DEFAULT NULL',
        'show_on_main INTEGER DEFAULT 0',
        'size_guide TEXT DEFAULT NULL',
        'model_3d_url TEXT DEFAULT ""',
        'model_3d_ios_url TEXT DEFAULT ""',
        'product_source TEXT DEFAULT NULL',
    ];
    for (const col of cols) {
        try {
            await env.DB.prepare(`ALTER TABLE products ADD COLUMN ${col}`).run();
        } catch {
            // Column already exists.
        }
    }
    _prodColsEnsured = true;
}

function schedulePurge(ctx, env, origin, urls) {
    if (!env?.CLOUDFLARE_ZONE_ID || !env?.CLOUDFLARE_API_TOKEN || !urls.length) return;
    const uniqueUrls = [...new Set(urls.filter(Boolean))];
    const task = purgeAndWarmup(env, origin, uniqueUrls);
    if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(task);
    }
}

function parseJsonSafe(raw, fallback) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    if (typeof raw !== 'string') return raw;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function slugifyId(text) {
    return String(text || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase();
}

function assertDb(env) {
    if (!env || !env.DB) {
        const err = new Error('Store database is not configured on this runtime.');
        err.status = 500;
        err.code = 'DB_NOT_BOUND';
        err.expose = true;
        throw err;
    }
}

function clampLimit(val, fallback = 20, max = 100) {
    const n = parseInt(String(val ?? fallback), 10);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(n, max);
}

function clampOffset(val) {
    const n = parseInt(String(val ?? 0), 10);
    if (!Number.isFinite(n) || n < 0) return 0;
    return n;
}

function clampSearch(val, maxLen = 100) {
    return String(val || '').trim().slice(0, maxLen);
}

function parseStrictBool(val) {
    if (typeof val === 'boolean') return val;
    if (val === 1 || val === '1' || val === 'true') return true;
    if (val === 0 || val === '0' || val === 'false') return false;
    return null;
}

function normalizeGalleryImages(raw) {
    let arr = raw;
    if (typeof raw === 'string') {
        try {
            arr = JSON.parse(raw);
        } catch {
            return { ok: false, error: 'gallery_images must be a JSON array of http(s) URLs.' };
        }
    }
    if (!Array.isArray(arr)) return { ok: false, error: 'gallery_images must be an array of http(s) URLs.' };
    if (arr.length > 50) return { ok: false, error: 'gallery_images cannot exceed 50 items.' };
    const out = [];
    for (const item of arr) {
        if (typeof item !== 'string' || !isSafeHttpUrl(item)) {
            return { ok: false, error: 'All gallery_images entries must be valid http:// or https:// URLs.' };
        }
        out.push(item.trim());
    }
    return { ok: true, value: JSON.stringify(out) };
}

function normalizeVariants(raw) {
    let arr = raw;
    if (typeof raw === 'string') {
        try {
            arr = JSON.parse(raw);
        } catch {
            return { ok: false, error: 'variants must be a valid JSON array.' };
        }
    }
    if (!Array.isArray(arr)) return { ok: false, error: 'variants must be an array.' };
    if (arr.length > 100) return { ok: false, error: 'variants cannot exceed 100 entries.' };
    return { ok: true, value: JSON.stringify(arr) };
}

function toUtcSqlTimestamp(dateObj) {
    return dateObj.toISOString().slice(0, 19).replace('T', ' ');
}

function computePromoUsageCount(promoCode, countsMap) {
    const target = String(promoCode || '').trim().toUpperCase();
    if (!target) return 0;
    let total = 0;
    for (const [rawOrderCode, cnt] of countsMap.entries()) {
        if (rawOrderCode === target) {
            total += cnt;
        } else if (rawOrderCode.startsWith(`${target}|`)) {
            total += cnt;
        } else if (rawOrderCode.includes('+')) {
            const tokens = rawOrderCode.split('+').map((t) => t.split('|')[0].trim());
            if (tokens.includes(target)) total += cnt;
        }
    }
    return total;
}

async function buildProductPurgeUrls(env, origin, productId, brandIds = []) {
    const urls = [
        `${origin}/`,
        `${origin}/shop`,
        `${origin}/sitemap.xml`,
        `${origin}/api/public-data`,
    ];
    if (productId) {
        urls.push(`${origin}/product?id=${encodeURIComponent(productId)}`);
    }
    for (const bid of new Set(brandIds.filter(Boolean))) {
        try {
            const { brand } = await resolveBrand(env, bid, true);
            if (brand?.slug) {
                urls.push(
                    `${origin}/${brand.slug}/`,
                    `${origin}/${brand.slug}/shop`,
                    `${origin}/api/public-data?brand=${encodeURIComponent(brand.slug)}`
                );
                if (productId) {
                    urls.push(`${origin}/${brand.slug}/product?id=${encodeURIComponent(productId)}`);
                }
            }
        } catch {
            // Best-effort brand cache purge.
        }
    }
    return urls;
}

function normalizeSourceUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    try {
        const u = new URL(s);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
        u.hash = '';
        for (const k of [...u.searchParams.keys()]) {
            if (/^(utm_|fbclid|gclid|ref|mc_eid|mc_cid)/i.test(k)) u.searchParams.delete(k);
        }
        u.hostname = u.hostname.toLowerCase();
        if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
        return u.toString();
    } catch {
        return '';
    }
}

function parseProductSource(raw) {
    if (!raw) return null;
    if (typeof raw === 'object' && !Array.isArray(raw)) {
        const url = normalizeSourceUrl(raw.url || '') || String(raw.url || '').trim();
        const added_by = raw.added_by === 'ai' || raw.addedBy === 'ai' ? 'ai' : 'admin';
        const source_name = String(raw.source_name || raw.sourceName || '').trim();
        const details = String(raw.details || '').trim();
        return url || source_name || details ? { url, added_by, source_name, details } : null;
    }
    const str = String(raw).trim();
    if (!str) return null;
    try {
        const parsed = JSON.parse(str);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parseProductSource(parsed);
        }
    } catch {
        // Legacy plain text source value.
    }
    return { url: normalizeSourceUrl(str), added_by: 'admin', source_name: '', details: str };
}

function normalizeProductSourceInput(rawSource, { defaultAddedBy = 'ai', sourceUrlArg = '' } = {}) {
    let url = '';
    let addedBy = defaultAddedBy === 'admin' ? 'admin' : 'ai';
    let sourceName = '';
    let details = '';

    if (rawSource && typeof rawSource === 'object' && !Array.isArray(rawSource)) {
        url = normalizeSourceUrl(rawSource.url || '');
        if (rawSource.added_by === 'admin' || rawSource.addedBy === 'admin') addedBy = 'admin';
        else if (rawSource.added_by === 'ai' || rawSource.addedBy === 'ai') addedBy = 'ai';
        sourceName = String(rawSource.source_name || rawSource.sourceName || '').trim();
        details = String(rawSource.details || '').trim();
    } else if (typeof rawSource === 'string' && rawSource.trim()) {
        const trimmed = rawSource.trim();
        const maybeUrl = normalizeSourceUrl(trimmed);
        if (maybeUrl) url = maybeUrl;
        else details = trimmed;
    }

    if (sourceUrlArg && String(sourceUrlArg).trim()) {
        const norm = normalizeSourceUrl(sourceUrlArg);
        if (!norm) return { ok: false, error: 'source_url must be a valid http:// or https:// URL.' };
        url = norm;
    }

    if (!url && !sourceName && !details) {
        return { ok: true, value: null, parsed: null };
    }

    if (url && !sourceName) {
        try { sourceName = new URL(url).hostname.replace(/^www\./i, ''); } catch {}
    }
    if (!details && url) {
        details = addedBy === 'ai' ? `Added by AI from ${sourceName || url}` : `Added from ${sourceName || url}`;
    }

    const parsed = { url, added_by: addedBy, source_name: sourceName, details };
    return { ok: true, value: JSON.stringify(parsed), parsed };
}

async function findProductBySourceUrl(env, normalizedUrl, excludeId = null) {
    if (!normalizedUrl || !env?.DB) return null;
    const rows = await env.DB.prepare(
        'SELECT id, name, slug, sku, product_source FROM products WHERE product_source IS NOT NULL AND product_source != "" AND product_source LIKE ?'
    ).bind(`%${normalizedUrl.slice(0, 180)}%`).all().catch(() => ({ results: [] }));
    for (const r of (rows?.results || [])) {
        if (excludeId && r.id === excludeId) continue;
        const parsed = parseProductSource(r.product_source);
        if (parsed && parsed.url && normalizeSourceUrl(parsed.url) === normalizedUrl) {
            return { ...r, parsed_source: parsed };
        }
    }
    return null;
}

function formatProductRow(row, categoryIds = undefined) {
    const out = {
        id: row.id,
        name: row.name,
        description: row.description || '',
        base_price: Number(row.base_price || 0),
        flash_sale_price: Number(row.flash_sale_price || 0),
        flash_sale_end: row.flash_sale_end || null,
        sku: row.sku || null,
        slug: row.slug || '',
        gallery_images: parseJsonSafe(row.gallery_images, []),
        variants: parseJsonSafe(row.variants, []),
        video_url: row.video_url || '',
        is_active: Boolean(row.is_active),
        is_featured: Boolean(row.is_featured),
        sort_order: Number(row.sort_order || 0),
        tags: row.tags || '',
        seo_title: row.seo_title || '',
        seo_description: row.seo_description || '',
        seo_keywords: row.seo_keywords || '',
        brand_id: row.brand_id || null,
        show_on_main: Boolean(row.show_on_main),
        product_source: parseProductSource(row.product_source),
        created_at: row.created_at || null,
    };
    if (Array.isArray(categoryIds)) out.category_ids = categoryIds;
    return out;
}

function formatOrderRow(o) {
    return {
        ...o,
        cart_total: Number(o.cart_total || 0),
        delivery_charge: Number(o.delivery_charge || 0),
        discount: Number(o.discount || 0),
        subtotal: Number(o.subtotal || 0),
        addon_total: Number(o.addon_total || 0),
        promo_discount: Number(o.promo_discount || 0),
        grand_total: Number(o.grand_total || 0),
        advance_payable: Number(o.advance_payable || 0),
        final_total: Number(o.final_total || 0),
        paid_amount: Number(o.paid_amount || 0),
        items: parseJsonSafe(o.items, []),
        addons: parseJsonSafe(o.addons, []),
    };
}

export const AGENT_TOOLS = [
    {
        name: 'verify_connection',
        title: 'Verify Store Connection',
        description: 'Check live store connectivity, authentication validity, store identity, and available tools. Use for any natural-language request (text or voice, any language) asking about connection status or gateway health.',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'meta:read',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        async execute(_args, ctx) {
            assertDb(ctx.env);
            const row = await ctx.env.DB.prepare('SELECT store_name, currency, site_url FROM settings WHERE id = 1').first().catch(() => null);
            return {
                ok: true,
                connected: true,
                store_name: row?.store_name || '',
                currency: row?.currency || '৳',
                site_url: row?.site_url || ctx.origin,
                origin: ctx.origin,
                auth_mode: ctx.auth?.mode || 'env_key',
                scopes: ctx.auth?.scopes || ['*'],
                runtime: ctx.runtime || 'cf-pages',
                tools_count: AGENT_TOOLS.length,
                tools: AGENT_TOOLS.map((t) => ({ name: t.name, scope: t.scope })),
            };
        },
    },
    {
        name: 'get_store_analytics',
        title: 'Store Sales & KPI Analytics',
        description: 'Retrieve aggregated live store KPIs: today and 7-day order counts and revenue (excluding cancelled), pending order and review backlogs, active/hidden/featured product counts, and top categories. Choose this over list_orders whenever the user asks for totals, summaries, or business performance (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'orders:read',
        inputSchema: {
            type: 'object',
            properties: {
                tz_offset_hours: { type: 'integer', minimum: -12, maximum: 14, default: 6, description: 'Timezone offset from UTC (6 = Asia/Dhaka).' },
                top_categories_limit: { type: 'integer', minimum: 1, maximum: 20, default: 5 },
                brand_id: { type: 'string', description: 'Optional brand ID filter, or "main" for main store only.' },
            },
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            const rawTz = parseInt(String(args.tz_offset_hours ?? 6), 10);
            const tzOffset = Number.isFinite(rawTz) ? Math.max(-12, Math.min(14, rawTz)) : 6;
            const catLimit = clampLimit(args.top_categories_limit, 5, 20);
            const brandId = args.brand_id ? String(args.brand_id).trim() : '';

            // Compute UTC boundaries matching SQLite CURRENT_TIMESTAMP ('YYYY-MM-DD HH:MM:SS').
            const nowMs = Date.now();
            const shifted = new Date(nowMs + tzOffset * 3600 * 1000);
            const todayStartLocalMs = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
            const todayStartUtc = toUtcSqlTimestamp(new Date(todayStartLocalMs - tzOffset * 3600 * 1000));
            const sevenDaysStartUtc = toUtcSqlTimestamp(new Date(todayStartLocalMs - 6 * 86400 * 1000 - tzOffset * 3600 * 1000));

            let orderWhere = '';
            const orderExtra = [];
            let prodWhere = '';
            const prodExtra = [];
            if (brandId === 'main') {
                orderWhere = `WHERE (brand_id IS NULL OR brand_id = '')`;
                prodWhere = `WHERE (brand_id IS NULL OR brand_id = '')`;
            } else if (brandId) {
                orderWhere = `WHERE brand_id = ?`;
                orderExtra.push(brandId);
                prodWhere = `WHERE brand_id = ?`;
                prodExtra.push(brandId);
            }

            const orderSql = `
                SELECT
                    COUNT(CASE WHEN datetime(created_at) >= datetime(?) AND LOWER(COALESCE(status, '')) != 'cancelled' THEN 1 END) AS today_orders,
                    COALESCE(SUM(CASE WHEN datetime(created_at) >= datetime(?) AND LOWER(COALESCE(status, '')) != 'cancelled' THEN COALESCE(grand_total, 0) ELSE 0 END), 0) AS today_revenue,
                    COUNT(CASE WHEN datetime(created_at) >= datetime(?) AND LOWER(COALESCE(status, '')) = 'cancelled' THEN 1 END) AS today_cancelled,
                    COUNT(CASE WHEN datetime(created_at) >= datetime(?) AND LOWER(COALESCE(status, '')) != 'cancelled' THEN 1 END) AS last_7d_orders,
                    COALESCE(SUM(CASE WHEN datetime(created_at) >= datetime(?) AND LOWER(COALESCE(status, '')) != 'cancelled' THEN COALESCE(grand_total, 0) ELSE 0 END), 0) AS last_7d_revenue,
                    COUNT(CASE WHEN datetime(created_at) >= datetime(?) AND LOWER(COALESCE(status, '')) = 'cancelled' THEN 1 END) AS last_7d_cancelled,
                    COUNT(CASE WHEN LOWER(COALESCE(status, '')) = 'pending' THEN 1 END) AS pending_orders,
                    COUNT(*) AS total_orders
                FROM orders ${orderWhere}`;
            const orderBinds = [todayStartUtc, todayStartUtc, todayStartUtc, sevenDaysStartUtc, sevenDaysStartUtc, sevenDaysStartUtc, ...orderExtra];

            const prodSql = `
                SELECT
                    COUNT(CASE WHEN is_active = 1 THEN 1 END) AS active_products,
                    COUNT(CASE WHEN COALESCE(is_active, 0) = 0 THEN 1 END) AS inactive_products,
                    COUNT(CASE WHEN is_active = 1 AND is_featured = 1 THEN 1 END) AS featured_products,
                    COUNT(*) AS total_products
                FROM products ${prodWhere}`;

            const catSql = `
                SELECT c.id, c.name,
                    COUNT(CASE WHEN p.is_active = 1 THEN 1 END) AS active_product_count,
                    COUNT(p.id) AS total_product_count
                FROM categories c
                LEFT JOIN product_categories pc ON pc.category_id = c.id
                LEFT JOIN products p ON p.id = pc.product_id
                WHERE c.is_active = 1
                GROUP BY c.id, c.name
                ORDER BY active_product_count DESC, c.name ASC
                LIMIT ?`;

            const revSql = `SELECT COUNT(*) AS pending_reviews FROM reviews WHERE COALESCE(is_approved, 0) = 0`;
            const settingsSql = `SELECT store_name, currency FROM settings WHERE id = 1`;

            let orderRow, prodRow, catRes, revRow, settingsRow;
            try {
                const batch = await ctx.env.DB.batch([
                    ctx.env.DB.prepare(orderSql).bind(...orderBinds),
                    ctx.env.DB.prepare(prodSql).bind(...prodExtra),
                    ctx.env.DB.prepare(catSql).bind(catLimit),
                    ctx.env.DB.prepare(revSql),
                    ctx.env.DB.prepare(settingsSql),
                ]);
                orderRow = batch[0]?.results?.[0] || {};
                prodRow = batch[1]?.results?.[0] || {};
                catRes = batch[2]?.results || [];
                revRow = batch[3]?.results?.[0] || {};
                settingsRow = batch[4]?.results?.[0] || {};
            } catch {
                // Fallback without brand_id filter for older schemas.
                orderRow = await ctx.env.DB.prepare(orderSql.replace(orderWhere, '')).bind(todayStartUtc, todayStartUtc, todayStartUtc, sevenDaysStartUtc, sevenDaysStartUtc, sevenDaysStartUtc).first().catch(() => ({}));
                prodRow = await ctx.env.DB.prepare(prodSql.replace(prodWhere, '')).first().catch(() => ({}));
                catRes = (await ctx.env.DB.prepare(catSql).bind(catLimit).all().catch(() => ({ results: [] }))).results || [];
                revRow = await ctx.env.DB.prepare(revSql).first().catch(() => ({}));
                settingsRow = await ctx.env.DB.prepare(settingsSql).first().catch(() => ({}));
            }

            return {
                ok: true,
                store_name: settingsRow?.store_name || '',
                currency: settingsRow?.currency || '৳',
                tz_offset_hours: tzOffset,
                today: {
                    orders: Number(orderRow.today_orders || 0),
                    revenue: Number(orderRow.today_revenue || 0),
                    cancelled: Number(orderRow.today_cancelled || 0),
                },
                last_7_days: {
                    orders: Number(orderRow.last_7d_orders || 0),
                    revenue: Number(orderRow.last_7d_revenue || 0),
                    cancelled: Number(orderRow.last_7d_cancelled || 0),
                },
                pending_orders: Number(orderRow.pending_orders || 0),
                total_orders: Number(orderRow.total_orders || 0),
                pending_reviews: Number(revRow.pending_reviews || 0),
                products: {
                    active: Number(prodRow.active_products || 0),
                    inactive: Number(prodRow.inactive_products || 0),
                    featured: Number(prodRow.featured_products || 0),
                    total: Number(prodRow.total_products || 0),
                },
                top_categories: catRes.map((c) => ({
                    id: c.id,
                    name: c.name,
                    active_product_count: Number(c.active_product_count || 0),
                    total_product_count: Number(c.total_product_count || 0),
                })),
                generated_at: new Date().toISOString(),
            };
        },
    },
    {
        name: 'list_categories',
        title: 'List Store Categories',
        description: 'Retrieve active store categories and their canonical IDs. Always call this before assigning or changing product category_ids, or for any catalog structure inquiry (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'catalog:read',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        async execute(_args, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            const res = await ctx.env.DB.prepare(
                'SELECT id, name, icon_url, sort_order, is_active, brand_id FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
            ).all().catch(async () => ctx.env.DB.prepare(
                'SELECT id, name, icon_url, sort_order, is_active FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
            ).all());
            const categories = (res?.results || []).map((c) => ({
                id: c.id,
                name: c.name,
                icon_url: c.icon_url || '',
                sort_order: Number(c.sort_order || 0),
                is_active: Boolean(c.is_active),
                brand_id: c.brand_id || null,
            }));
            return { ok: true, count: categories.length, categories };
        },
    },
    {
        name: 'list_products',
        title: 'Browse & Search Products',
        description: 'Search, filter, sort, and paginate live catalog products by text, category, active/featured state, or ordering. Choose this over get_product when discovering items or listing multiple products (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'catalog:read',
        inputSchema: {
            type: 'object',
            properties: {
                search: { type: 'string', description: 'Match against name, sku, slug, or tags' },
                category_id: { type: 'string' },
                source_url: { type: 'string', description: 'Filter by private product_source URL (exact normalized match).' },
                is_active: { type: 'boolean' },
                is_featured: { type: 'boolean' },
                sort: { type: 'string', enum: ['newest', 'price_asc', 'price_desc', 'featured', 'sort_order'] },
                limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
                offset: { type: 'integer', minimum: 0, default: 0 },
            },
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureProductColumns(ctx.env);

            const where = [];
            const params = [];
            const search = clampSearch(args.search);
            if (search) {
                const q = `%${search}%`;
                where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.slug LIKE ? OR p.tags LIKE ?)');
                params.push(q, q, q, q);
            }
            if (args.category_id) {
                where.push('EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id = ?)');
                params.push(String(args.category_id).trim());
            }
            if (args.is_active !== undefined) {
                const b = parseStrictBool(args.is_active);
                if (b !== null) { where.push('p.is_active = ?'); params.push(b ? 1 : 0); }
            }
            if (args.is_featured !== undefined) {
                const b = parseStrictBool(args.is_featured);
                if (b !== null) { where.push('p.is_featured = ?'); params.push(b ? 1 : 0); }
            }
            const sourceUrlFilter = args.source_url ? normalizeSourceUrl(args.source_url) : '';
            if (args.source_url && sourceUrlFilter) {
                where.push('p.product_source IS NOT NULL AND p.product_source LIKE ?');
                params.push(`%${sourceUrlFilter.slice(0, 180)}%`);
            }

            const sortMap = {
                newest: 'p.created_at DESC',
                price_asc: 'p.base_price ASC',
                price_desc: 'p.base_price DESC',
                featured: 'p.is_featured DESC, p.sort_order ASC, p.created_at DESC',
                sort_order: 'p.sort_order ASC, p.is_featured DESC, p.created_at DESC',
            };
            const orderSql = sortMap[args.sort] || sortMap.newest;
            const limit = clampLimit(args.limit, 20, 100);
            const offset = clampOffset(args.offset);
            const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

            const res = await ctx.env.DB.prepare(
                `SELECT p.* FROM products p ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`
            ).bind(...params, limit, offset).all();

            let products = (res?.results || []).map((row) => formatProductRow(row));
            if (sourceUrlFilter) {
                products = products.filter((pr) => pr.product_source?.url && normalizeSourceUrl(pr.product_source.url) === sourceUrlFilter);
            }
            return { ok: true, count: products.length, limit, offset, products };
        },
    },
    {
        name: 'get_product',
        title: 'Get Single Product Details',
        description: 'Fetch complete live details for a single product identified by id, slug, or sku. Choose this over list_products when inspecting one known item (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'catalog:read',
        inputSchema: {
            type: 'object',
            properties: { id: { type: 'string', description: 'Product ID, slug, or SKU' } },
            required: ['id'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureProductColumns(ctx.env);
            const key = String(args.id || '').trim();
            if (!key) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Product id is required.' };
            const row = await ctx.env.DB.prepare(
                'SELECT * FROM products WHERE id = ? OR slug = ? OR sku = ? LIMIT 1'
            ).bind(key, key, key).first();
            if (!row) return { ok: false, status: 404, code: 'NOT_FOUND', error: `Product "${key}" not found.` };
            const catRes = await ctx.env.DB.prepare(
                'SELECT category_id FROM product_categories WHERE product_id = ?'
            ).bind(row.id).all().catch(() => ({ results: [] }));
            return { ok: true, product: formatProductRow(row, (catRes?.results || []).map((c) => c.category_id)) };
        },
    },
    {
        name: 'create_product',
        title: 'Create & Publish Product',
        description: 'Create and publish a new product in the live store catalog, validate pricing and http(s) media URLs, assign categories, and purge cache. Note: flash_sale_price is the discount amount subtracted from base_price, not the final selling price.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        scope: 'catalog:write',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                description: { type: 'string' },
                base_price: { type: 'number', minimum: 0 },
                flash_sale_price: { type: 'number', minimum: 0, description: 'Discount amount in BDT subtracted from base_price (e.g. if base_price is 2450 and final sale price is 1890, pass 560, NOT 1890).' },
                flash_sale_end: { type: 'string' },
                sku: { type: 'string' },
                slug: { type: 'string' },
                gallery_images: { type: 'array', items: { type: 'string' } },
                variants: { type: 'array', items: { type: 'object' } },
                video_url: { type: 'string' },
                is_active: { type: 'boolean', default: true },
                is_featured: { type: 'boolean', default: false },
                sort_order: { type: 'integer', default: 0 },
                category_ids: { type: 'array', items: { type: 'string' } },
                tags: { type: 'string' },
                seo_title: { type: 'string' },
                seo_description: { type: 'string' },
                seo_keywords: { type: 'string' },
                brand_id: { type: 'string' },
                show_on_main: { type: 'boolean', default: false },
                source_url: { type: 'string', description: 'Private reseller/partner source URL (never exposed publicly; blocks duplicates unless allow_duplicate_source is true).' },
                product_source: {
                    type: ['object', 'string', 'null'],
                    description: 'Private admin/AI metadata: { url, added_by: "ai"|"admin", source_name, details }. Never exposed on public storefront.',
                    properties: {
                        url: { type: 'string' },
                        added_by: { type: 'string', enum: ['ai', 'admin'] },
                        source_name: { type: 'string' },
                        details: { type: 'string' },
                    },
                },
                allow_duplicate_source: { type: 'boolean', default: false, description: 'Set true only when intentionally creating another product from the same source URL.' },
            },
            required: ['name', 'base_price'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            await ensureProductColumns(ctx.env);

            const name = String(args.name || '').trim();
            const basePrice = Number(args.base_price);
            if (!name) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Product name is required.' };
            if (!Number.isFinite(basePrice) || basePrice < 0) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'base_price must be a number >= 0.' };
            }

            let flashSalePrice = 0;
            if (args.flash_sale_price !== undefined) {
                const fsp = Number(args.flash_sale_price);
                if (!Number.isFinite(fsp) || fsp < 0) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'flash_sale_price must be a number >= 0.' };
                }
                flashSalePrice = fsp;
            }

            let galleryStr = '[]';
            if (args.gallery_images !== undefined) {
                const gal = normalizeGalleryImages(args.gallery_images);
                if (!gal.ok) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: gal.error };
                galleryStr = gal.value;
            }

            let variantsStr = '[]';
            if (args.variants !== undefined) {
                const vr = normalizeVariants(args.variants);
                if (!vr.ok) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: vr.error };
                variantsStr = vr.value;
            }

            let videoUrl = '';
            if (args.video_url !== undefined && String(args.video_url).trim() !== '') {
                if (!isSafeHttpUrl(String(args.video_url))) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'video_url must be a valid http:// or https:// URL.' };
                }
                videoUrl = String(args.video_url).trim();
            }

            let catIds = [];
            if (args.category_ids !== undefined) {
                const sanitized = sanitizeCsvArray(args.category_ids, 30);
                if (!sanitized) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'category_ids must be an array (max 30).' };
                catIds = sanitized;
            }

            let productId = args.id ? slugifyId(args.id) : '';
            if (!productId) {
                if (args.sku && String(args.sku).trim() !== '') {
                    productId = slugifyId(args.sku);
                    const existing = await ctx.env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(productId).first().catch(() => null);
                    if (existing) productId = `${productId}-${Date.now().toString(36).slice(-4)}`;
                } else {
                    productId = `prod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
                }
            }

            const brandId = args.brand_id && String(args.brand_id).trim() !== '' ? String(args.brand_id).trim() : null;
            const showOnMainBool = args.show_on_main === undefined ? false : parseStrictBool(args.show_on_main);
            if (showOnMainBool === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'show_on_main must be boolean.' };
            const isActiveBool = args.is_active === undefined ? true : parseStrictBool(args.is_active);
            if (isActiveBool === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'is_active must be boolean.' };
            const isFeaturedBool = args.is_featured === undefined ? false : parseStrictBool(args.is_featured);
            if (isFeaturedBool === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'is_featured must be boolean.' };

            const showOnMain = brandId && showOnMainBool ? 1 : 0;
            const sortOrder = Number.isFinite(Number(args.sort_order)) ? parseInt(String(args.sort_order), 10) : 0;
            const tags = String(args.tags || '');
            const seoKeywords = String(args.seo_keywords || tags);

            const srcNorm = normalizeProductSourceInput(args.product_source, {
                defaultAddedBy: 'ai',
                sourceUrlArg: args.source_url || '',
            });
            if (!srcNorm.ok) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: srcNorm.error };
            const allowDup = parseStrictBool(args.allow_duplicate_source) === true;
            if (srcNorm.parsed?.url && !allowDup) {
                const dup = await findProductBySourceUrl(ctx.env, srcNorm.parsed.url);
                if (dup) {
                    return {
                        ok: false,
                        status: 409,
                        code: 'DUPLICATE_SOURCE_URL',
                        error: `A product already exists from this source URL ("${dup.name}", id: ${dup.id}). Pass allow_duplicate_source: true only if intentional.`,
                        existing_product: {
                            id: dup.id,
                            name: dup.name,
                            slug: dup.slug || '',
                            sku: dup.sku || null,
                            product_url: `${ctx.origin}/product?id=${encodeURIComponent(dup.slug || dup.id)}`,
                            product_source: dup.parsed_source,
                        },
                    };
                }
            }

            await ctx.env.DB.prepare(`
                INSERT INTO products (
                    id, name, description, base_price, flash_sale_price, flash_sale_end,
                    gallery_images, video_url, video_type, sku, variants,
                    is_active, is_featured, sort_order,
                    tags, seo_keywords, seo_title, seo_description, slug,
                    brand_id, show_on_main, product_source, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'auto', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            `).bind(
                productId, name, String(args.description || ''), basePrice, flashSalePrice, args.flash_sale_end || null,
                galleryStr, videoUrl, args.sku ? String(args.sku).trim() : null, variantsStr,
                isActiveBool ? 1 : 0, isFeaturedBool ? 1 : 0, sortOrder,
                tags, seoKeywords, String(args.seo_title || ''), String(args.seo_description || ''),
                args.slug ? slugifyId(args.slug) : '', brandId, showOnMain, srcNorm.value
            ).run();

            if (catIds.length > 0) {
                await ctx.env.DB.batch(
                    catIds.map((cid) => ctx.env.DB.prepare('INSERT OR IGNORE INTO product_categories (product_id, category_id) VALUES (?, ?)').bind(productId, cid))
                );
                await autoShareCategoriesForProduct(ctx.env, catIds, brandId, showOnMain);
            }

            const purgeUrls = await buildProductPurgeUrls(ctx.env, ctx.origin, productId, [brandId]);
            schedulePurge(ctx, ctx.env, ctx.origin, purgeUrls);

            return {
                ok: true,
                status: 201,
                id: productId,
                product_url: `${ctx.origin}/product?id=${encodeURIComponent(productId)}`,
                message: 'Product created and storefront cache purge scheduled.',
            };
        },
    },
    {
        name: 'update_product',
        title: 'Update Single Product',
        description: 'Partially update one existing live product by exact id. Only provided fields change; omit gallery_images, variants, and category_ids to preserve them. Choose bulk_update_products when changing multiple items at once.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'catalog:write',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                description: { type: 'string' },
                base_price: { type: 'number', minimum: 0 },
                flash_sale_price: { type: 'number', minimum: 0, description: 'Discount amount in BDT subtracted from base_price (e.g. if base_price is 2450 and final sale price is 1890, pass 560, NOT 1890).' },
                flash_sale_end: { type: ['string', 'null'] },
                sku: { type: ['string', 'null'] },
                slug: { type: 'string' },
                gallery_images: { type: 'array', items: { type: 'string' } },
                variants: { type: 'array', items: { type: 'object' } },
                video_url: { type: 'string' },
                is_active: { type: 'boolean' },
                is_featured: { type: 'boolean' },
                sort_order: { type: 'integer' },
                category_ids: { type: 'array', items: { type: 'string' } },
                tags: { type: 'string' },
                seo_title: { type: 'string' },
                seo_description: { type: 'string' },
                seo_keywords: { type: 'string' },
                brand_id: { type: ['string', 'null'] },
                show_on_main: { type: 'boolean' },
                source_url: { type: 'string', description: 'Convenience setter for private product_source.url.' },
                product_source: {
                    type: ['object', 'string', 'null'],
                    description: 'Private admin/AI metadata: { url, added_by: "ai"|"admin", source_name, details }. Pass null to clear.',
                },
            },
            required: ['id'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            await ensureProductColumns(ctx.env);

            const id = String(args.id || '').trim();
            if (!id) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Product id is required.' };
            const existing = await ctx.env.DB.prepare('SELECT id, brand_id, show_on_main FROM products WHERE id = ?').bind(id).first();
            if (!existing) return { ok: false, status: 404, code: 'NOT_FOUND', error: `Product "${id}" not found.` };

            const sets = [];
            const params = [];
            const assign = (col, val) => { sets.push(`${col} = ?`); params.push(val); };

            if (args.name !== undefined) {
                const nm = String(args.name).trim();
                if (!nm) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'name cannot be empty.' };
                assign('name', nm);
            }
            if (args.description !== undefined) assign('description', String(args.description));
            if (args.base_price !== undefined) {
                const bp = Number(args.base_price);
                if (!Number.isFinite(bp) || bp < 0) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'base_price must be >= 0.' };
                assign('base_price', bp);
            }
            if (args.flash_sale_price !== undefined) {
                const fsp = Number(args.flash_sale_price);
                if (!Number.isFinite(fsp) || fsp < 0) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'flash_sale_price must be >= 0.' };
                assign('flash_sale_price', fsp);
            }
            if (args.flash_sale_end !== undefined) assign('flash_sale_end', args.flash_sale_end || null);
            if (args.sku !== undefined) assign('sku', args.sku ? String(args.sku).trim() : null);
            if (args.slug !== undefined) assign('slug', args.slug ? slugifyId(args.slug) : '');
            if (args.gallery_images !== undefined) {
                const gal = normalizeGalleryImages(args.gallery_images);
                if (!gal.ok) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: gal.error };
                assign('gallery_images', gal.value);
            }
            if (args.variants !== undefined) {
                const vr = normalizeVariants(args.variants);
                if (!vr.ok) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: vr.error };
                assign('variants', vr.value);
            }
            if (args.video_url !== undefined) {
                const vu = String(args.video_url || '').trim();
                if (vu && !isSafeHttpUrl(vu)) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'video_url must be a valid http:// or https:// URL.' };
                }
                assign('video_url', vu);
            }
            if (args.is_active !== undefined) {
                const b = parseStrictBool(args.is_active);
                if (b === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'is_active must be boolean.' };
                assign('is_active', b ? 1 : 0);
            }
            if (args.is_featured !== undefined) {
                const b = parseStrictBool(args.is_featured);
                if (b === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'is_featured must be boolean.' };
                assign('is_featured', b ? 1 : 0);
            }
            if (args.sort_order !== undefined) assign('sort_order', parseInt(String(args.sort_order), 10) || 0);
            if (args.tags !== undefined) assign('tags', String(args.tags || ''));
            if (args.seo_title !== undefined) assign('seo_title', String(args.seo_title || ''));
            if (args.seo_description !== undefined) assign('seo_description', String(args.seo_description || ''));
            if (args.seo_keywords !== undefined) assign('seo_keywords', String(args.seo_keywords || ''));
            if (args.product_source !== undefined || args.source_url !== undefined) {
                const srcNorm = normalizeProductSourceInput(args.product_source, {
                    defaultAddedBy: 'ai',
                    sourceUrlArg: args.source_url || '',
                });
                if (!srcNorm.ok) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: srcNorm.error };
                assign('product_source', srcNorm.value);
            }

            let nextBrandId = existing.brand_id;
            if (args.brand_id !== undefined) {
                nextBrandId = args.brand_id && String(args.brand_id).trim() !== '' ? String(args.brand_id).trim() : null;
                assign('brand_id', nextBrandId);
            }
            let nextShowOnMain = existing.show_on_main;
            if (args.show_on_main !== undefined) {
                const b = parseStrictBool(args.show_on_main);
                if (b === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'show_on_main must be boolean.' };
                nextShowOnMain = nextBrandId && b ? 1 : 0;
                assign('show_on_main', nextShowOnMain);
            }

            if (args.category_ids !== undefined) {
                const catIds = sanitizeCsvArray(args.category_ids, 30);
                if (!catIds) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'category_ids must be an array (max 30).' };
                await ctx.env.DB.prepare('DELETE FROM product_categories WHERE product_id = ?').bind(id).run();
                if (catIds.length) {
                    await ctx.env.DB.batch(
                        catIds.map((cid) => ctx.env.DB.prepare('INSERT OR IGNORE INTO product_categories (product_id, category_id) VALUES (?, ?)').bind(id, cid))
                    );
                    await autoShareCategoriesForProduct(ctx.env, catIds, nextBrandId, nextShowOnMain);
                }
            }

            if (sets.length === 0 && args.category_ids === undefined) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'No updatable fields provided.' };
            }
            if (sets.length > 0) {
                await ctx.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id).run();
            }

            const purgeUrls = await buildProductPurgeUrls(ctx.env, ctx.origin, id, [existing.brand_id, nextBrandId]);
            schedulePurge(ctx, ctx.env, ctx.origin, purgeUrls);

            return {
                ok: true,
                id,
                updated_fields: sets.map((s) => s.split(' = ')[0]).concat(args.category_ids !== undefined ? ['category_ids'] : []),
                message: 'Product updated and cache purge scheduled.',
            };
        },
    },
    {
        name: 'bulk_update_products',
        title: 'Bulk Update Products',
        description: 'Batch update base_price, flash_sale_price (discount amount), is_active, or is_featured for up to 50 products in one call. Prefer this over repeated update_product calls for faster batch updates.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'catalog:write',
        inputSchema: {
            type: 'object',
            properties: {
                items: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 50,
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            base_price: { type: 'number', minimum: 0 },
                            flash_sale_price: { type: 'number', minimum: 0, description: 'Discount amount subtracted from base_price.' },
                            is_active: { type: 'boolean' },
                            is_featured: { type: 'boolean' },
                        },
                        required: ['id'],
                        additionalProperties: false,
                    },
                },
            },
            required: ['items'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            const items = Array.isArray(args.items) ? args.items : [];
            if (items.length === 0 || items.length > 50) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'items must contain between 1 and 50 entries.' };
            }

            const validItems = [];
            for (const item of items) {
                const id = String(item?.id || '').trim();
                if (!id) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Each item requires a non-empty id.' };
                const bp = item.base_price !== undefined ? Number(item.base_price) : undefined;
                const fsp = item.flash_sale_price !== undefined ? Number(item.flash_sale_price) : undefined;
                if (bp !== undefined && (!Number.isFinite(bp) || bp < 0)) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Invalid base_price for "${id}".` };
                }
                if (fsp !== undefined && (!Number.isFinite(fsp) || fsp < 0)) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Invalid flash_sale_price for "${id}".` };
                }
                if (bp !== undefined && fsp !== undefined && fsp >= bp && bp > 0) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `flash_sale_price (discount) for "${id}" must be less than base_price.` };
                }
                const act = item.is_active !== undefined ? parseStrictBool(item.is_active) : undefined;
                const feat = item.is_featured !== undefined ? parseStrictBool(item.is_featured) : undefined;
                if (act === null || feat === null) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Boolean fields must be true/false for "${id}".` };
                }
                if (bp === undefined && fsp === undefined && act === undefined && feat === undefined) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `No updatable fields provided for "${id}".` };
                }
                validItems.push({ id, bp, fsp, act, feat });
            }

            const ids = [...new Set(validItems.map((x) => x.id))];
            const placeholders = ids.map(() => '?').join(', ');
            const foundRes = await ctx.env.DB.prepare(
                `SELECT id, brand_id FROM products WHERE id IN (${placeholders})`
            ).bind(...ids).all().catch(async () => ctx.env.DB.prepare(`SELECT id FROM products WHERE id IN (${placeholders})`).bind(...ids).all());

            const foundMap = new Map((foundRes?.results || []).map((r) => [r.id, r.brand_id || null]));
            const missingIds = ids.filter((id) => !foundMap.has(id));
            const stmts = [];
            const touchedBrands = [];
            for (const x of validItems) {
                if (!foundMap.has(x.id)) continue;
                const sets = [];
                const params = [];
                if (x.bp !== undefined) { sets.push('base_price = ?'); params.push(x.bp); }
                if (x.fsp !== undefined) { sets.push('flash_sale_price = ?'); params.push(x.fsp); }
                if (x.act !== undefined) { sets.push('is_active = ?'); params.push(x.act ? 1 : 0); }
                if (x.feat !== undefined) { sets.push('is_featured = ?'); params.push(x.feat ? 1 : 0); }
                stmts.push(ctx.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...params, x.id));
                const b = foundMap.get(x.id);
                if (b) touchedBrands.push(b);
            }

            if (stmts.length === 0) {
                return { ok: false, status: 404, code: 'NOT_FOUND', error: 'None of the provided product IDs exist.', missing_ids: missingIds };
            }
            await ctx.env.DB.batch(stmts);
            const purgeUrls = await buildProductPurgeUrls(ctx.env, ctx.origin, null, touchedBrands);
            schedulePurge(ctx, ctx.env, ctx.origin, purgeUrls);
            return {
                ok: true,
                updated_count: stmts.length,
                missing_ids: missingIds,
                message: 'Bulk product update completed and cache purge scheduled.',
            };
        },
    },
    {
        name: 'sort_products',
        title: 'Reorder & Feature Products',
        description: 'Batch update display sort_order and/or is_featured flags for up to 100 products in one call. Prefer this over repeated update_product calls for merchandising or ranking changes.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'catalog:write',
        inputSchema: {
            type: 'object',
            properties: {
                items: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 100,
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            sort_order: { type: 'integer' },
                            is_featured: { type: 'boolean' },
                        },
                        required: ['id'],
                    },
                },
            },
            required: ['items'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureProductColumns(ctx.env);
            const items = Array.isArray(args.items) ? args.items : [];
            if (items.length === 0 || items.length > 100) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'items must contain between 1 and 100 entries.' };
            }

            const stmts = [];
            for (const item of items) {
                const id = String(item?.id || '').trim();
                if (!id) continue;
                const sets = [];
                const params = [];
                if (item.sort_order !== undefined) {
                    sets.push('sort_order = ?');
                    params.push(parseInt(String(item.sort_order), 10) || 0);
                }
                if (item.is_featured !== undefined) {
                    const b = parseStrictBool(item.is_featured);
                    if (b !== null) { sets.push('is_featured = ?'); params.push(b ? 1 : 0); }
                }
                if (sets.length) {
                    stmts.push(ctx.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id));
                }
            }
            if (stmts.length === 0) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'No valid sort updates provided.' };
            await ctx.env.DB.batch(stmts);
            schedulePurge(ctx, ctx.env, ctx.origin, [`${ctx.origin}/`, `${ctx.origin}/shop`, `${ctx.origin}/api/public-data`]);
            return { ok: true, updated_count: stmts.length, message: 'Batch product sort completed.' };
        },
    },
    {
        name: 'list_orders',
        title: 'List Customer Orders',
        description: 'Retrieve live customer orders sorted newest-first, with optional status, payment_status, phone, or search filters. Choose this for latest/recent/filtered order lists (use limit: 1 for the most recent order), or get_store_analytics for revenue totals (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'orders:read',
        inputSchema: {
            type: 'object',
            properties: {
                status: { type: 'string', enum: ALLOWED_ORDER_STATUSES },
                payment_status: { type: 'string', enum: ALLOWED_PAYMENT_STATUSES },
                phone: { type: 'string' },
                search: { type: 'string', description: 'Match order id, customer_name, or customer_phone' },
                limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
                offset: { type: 'integer', minimum: 0, default: 0 },
            },
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            const where = [];
            const params = [];
            if (args.status) { where.push('status = ?'); params.push(String(args.status)); }
            if (args.payment_status) { where.push('payment_status = ?'); params.push(String(args.payment_status)); }
            const phone = clampSearch(args.phone, 32);
            if (phone) { where.push('customer_phone LIKE ?'); params.push(`%${phone}%`); }
            const search = clampSearch(args.search);
            if (search) {
                const q = `%${search}%`;
                where.push('(id LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)');
                params.push(q, q, q);
            }
            const limit = clampLimit(args.limit, 20, 100);
            const offset = clampOffset(args.offset);
            const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
            const res = await ctx.env.DB.prepare(
                `SELECT id, customer_name, customer_phone, customer_email, division, district, upazila, address, grand_total, payment_method, payment_status, payment_trx_id, status, promo_code, items, created_at FROM orders ${whereSql} ORDER BY datetime(created_at) DESC LIMIT ? OFFSET ?`
            ).bind(...params, limit, offset).all();
            const orders = (res?.results || []).map((o) => ({
                ...o,
                grand_total: Number(o.grand_total || 0),
                items: parseJsonSafe(o.items, []),
            }));
            return { ok: true, count: orders.length, limit, offset, orders };
        },
    },
    {
        name: 'get_order',
        title: 'Get Single Order Details',
        description: 'Fetch full details for one specific order by exact order id or the latest order matching a customer phone number. Choose this over list_orders when looking up a known order or customer (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'orders:read',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string', description: 'Exact order ID.' },
                phone: { type: 'string', description: 'Customer phone (returns latest matching order when id is omitted).' },
            },
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            const id = String(args.id || '').trim();
            const phoneRaw = String(args.phone || '').trim();
            if (!id && !phoneRaw) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide either order id or phone.' };
            }

            const baseCols = `id, customer_name, customer_phone, customer_email, division, district, upazila, address,
                cart_total, delivery_charge, discount, subtotal, addon_total, promo_code, promo_discount,
                grand_total, advance_payable, final_total, paid_amount, payment_method, payment_status,
                payment_trx_id, payment_sender, transaction_id, status, verify_note, verified_by, verified_at,
                order_type, items, addons, created_at`;

            let row = null;
            if (id) {
                row = await ctx.env.DB.prepare(`SELECT ${baseCols}, brand_id, order_group_id FROM orders WHERE id = ? LIMIT 1`)
                    .bind(id).first().catch(async () => ctx.env.DB.prepare(`SELECT ${baseCols} FROM orders WHERE id = ? LIMIT 1`).bind(id).first());
            } else {
                const digits = phoneRaw.replace(/\D+/g, '');
                if (digits.length < 6) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Phone must contain at least 6 digits.' };
                }
                const needle = `%${digits.length >= 10 ? digits.slice(-10) : digits}%`;
                const phoneWhere = `REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(customer_phone, ''), ' ', ''), '-', ''), '+', ''), '(', '') LIKE ?`;
                row = await ctx.env.DB.prepare(`SELECT ${baseCols}, brand_id, order_group_id FROM orders WHERE ${phoneWhere} ORDER BY datetime(created_at) DESC, rowid DESC LIMIT 1`)
                    .bind(needle).first().catch(async () => ctx.env.DB.prepare(`SELECT ${baseCols} FROM orders WHERE ${phoneWhere} ORDER BY datetime(created_at) DESC, rowid DESC LIMIT 1`).bind(needle).first());
            }

            if (!row) return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Order not found.' };

            // Best-effort optional late-migrated columns (never fail base order lookup).
            let extras = {};
            try {
                const extRow = await ctx.env.DB.prepare(
                    'SELECT payment_proof, secondary_phone, courier_name, tracking_number, tracking_url, admin_note, cancel_reason, fraud_risk_level FROM orders WHERE id = ? LIMIT 1'
                ).bind(row.id).first();
                if (extRow) extras = extRow;
            } catch {
                // Optional columns not present on this database.
            }

            return { ok: true, order: { ...formatOrderRow(row), ...extras } };
        },
    },
    {
        name: 'update_order',
        title: 'Update Order Status',
        description: 'Update an existing order status, payment_status, payment_trx_id, or verification note. Deleting orders is disabled; summarize changes and confirm with the owner before executing.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'orders:write',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string' },
                status: { type: 'string', enum: ALLOWED_ORDER_STATUSES },
                payment_status: { type: 'string', enum: ALLOWED_PAYMENT_STATUSES },
                payment_trx_id: { type: 'string' },
                verify_note: { type: 'string' },
            },
            required: ['id'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            const id = String(args.id || '').trim();
            if (!id) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Order id is required.' };
            const existing = await ctx.env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(id).first();
            if (!existing) return { ok: false, status: 404, code: 'NOT_FOUND', error: `Order "${id}" not found.` };

            const sets = [];
            const params = [];
            if (args.status !== undefined) {
                if (!ALLOWED_ORDER_STATUSES.includes(args.status)) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Invalid status. Allowed: ${ALLOWED_ORDER_STATUSES.join(', ')}` };
                }
                sets.push('status = ?'); params.push(args.status);
            }
            if (args.payment_status !== undefined) {
                if (!ALLOWED_PAYMENT_STATUSES.includes(args.payment_status)) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Invalid payment_status. Allowed: ${ALLOWED_PAYMENT_STATUSES.join(', ')}` };
                }
                sets.push('payment_status = ?'); params.push(args.payment_status);
            }
            if (args.payment_trx_id !== undefined) { sets.push('payment_trx_id = ?'); params.push(String(args.payment_trx_id || '')); }
            if (args.verify_note !== undefined) { sets.push('verify_note = ?'); params.push(String(args.verify_note || '')); }
            if (!sets.length) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide at least one field to update.' };

            await ctx.env.DB.prepare(`UPDATE orders SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id).run();
            return { ok: true, id, updated_fields: sets.map((s) => s.split(' = ')[0]), message: 'Order updated successfully.' };
        },
    },
    {
        name: 'list_promos',
        title: 'List Promo & Coupon Codes',
        description: 'List live coupon and promo codes with dynamically computed usage counts (excludes protected internal repeat-reward configuration). Use for any discount code or campaign lookup (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'promos:read',
        inputSchema: {
            type: 'object',
            properties: {
                search: { type: 'string', description: 'Match promo code.' },
                is_active: { type: 'boolean' },
                type: { type: 'string', enum: ['public', 'private'] },
                include_expired: { type: 'boolean', default: true },
                limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
                offset: { type: 'integer', minimum: 0, default: 0 },
            },
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);

            const where = ['COALESCE(p.is_repeated_config, 0) = 0'];
            const params = [];
            const search = clampSearch(args.search, 64).toUpperCase();
            if (search) { where.push('UPPER(p.code) LIKE ?'); params.push(`%${search}%`); }
            if (args.is_active !== undefined) {
                const b = parseStrictBool(args.is_active);
                if (b !== null) { where.push('p.is_active = ?'); params.push(b ? 1 : 0); }
            }
            if (args.type === 'public' || args.type === 'private') {
                where.push("LOWER(COALESCE(p.type, 'public')) = ?");
                params.push(args.type);
            }
            const limit = clampLimit(args.limit, 50, 100);
            const offset = clampOffset(args.offset);
            const includeExpired = args.include_expired !== false;

            const baseSelect = `p.id, p.code, p.type, p.discount, p.disc_type, p.disc_val, p.max_cap, p.min_spend,
                p.del_reward, p.del_disc_amount, p.del_disc_cap, p.applicable_products, p.applicable_categories,
                p.applicable_districts, p.applicable_payments, p.is_active, p.usage_limit, p.expires_at, p.created_at`;

            const res = await ctx.env.DB.prepare(
                `SELECT ${baseSelect}, p.brand_id FROM promos p WHERE ${where.join(' AND ')} ORDER BY datetime(p.created_at) DESC, p.id DESC LIMIT ? OFFSET ?`
            ).bind(...params, includeExpired ? limit : 200, includeExpired ? offset : 0).all().catch(async () =>
                ctx.env.DB.prepare(
                    `SELECT ${baseSelect} FROM promos p WHERE ${where.join(' AND ')} ORDER BY datetime(p.created_at) DESC, p.id DESC LIMIT ? OFFSET ?`
                ).bind(...params, includeExpired ? limit : 200, includeExpired ? offset : 0).all()
            );

            // Compute used_count dynamically from non-cancelled orders (no usage_count column exists).
            const usageRes = await ctx.env.DB.prepare(
                `SELECT UPPER(promo_code) AS promo_code, COUNT(*) AS cnt FROM orders WHERE promo_code IS NOT NULL AND promo_code != '' AND LOWER(COALESCE(status, '')) != 'cancelled' GROUP BY UPPER(promo_code)`
            ).all().catch(() => ({ results: [] }));
            const countsMap = new Map((usageRes?.results || []).map((r) => [String(r.promo_code || ''), Number(r.cnt || 0)]));

            const now = Date.now();
            let promos = (res?.results || []).map((p) => {
                const expMs = p.expires_at ? Date.parse(p.expires_at) : NaN;
                const isExpired = Number.isFinite(expMs) && expMs < now;
                return {
                    id: p.id,
                    code: p.code,
                    type: p.type || 'public',
                    disc_type: p.disc_type || 'flat',
                    disc_val: Number(p.disc_val ?? p.discount ?? 0),
                    max_cap: p.max_cap !== null && p.max_cap !== undefined ? Number(p.max_cap) : null,
                    min_spend: p.min_spend !== null && p.min_spend !== undefined ? Number(p.min_spend) : 0,
                    del_reward: p.del_reward || 'none',
                    del_disc_amount: p.del_disc_amount !== null && p.del_disc_amount !== undefined ? Number(p.del_disc_amount) : null,
                    del_disc_cap: p.del_disc_cap !== null && p.del_disc_cap !== undefined ? Number(p.del_disc_cap) : null,
                    applicable_products: parseJsonSafe(p.applicable_products, []),
                    applicable_categories: parseJsonSafe(p.applicable_categories, []),
                    applicable_districts: parseJsonSafe(p.applicable_districts, []),
                    applicable_payments: parseJsonSafe(p.applicable_payments, []),
                    is_active: Boolean(p.is_active),
                    is_expired: isExpired,
                    usage_limit: p.usage_limit !== null && p.usage_limit !== undefined ? Number(p.usage_limit) : null,
                    used_count: computePromoUsageCount(p.code, countsMap),
                    expires_at: p.expires_at || null,
                    brand_id: p.brand_id || null,
                    created_at: p.created_at || null,
                };
            });

            if (!includeExpired) {
                promos = promos.filter((p) => !p.is_expired).slice(offset, offset + limit);
            }
            return { ok: true, count: promos.length, limit, offset, promos };
        },
    },
    {
        name: 'upsert_promo',
        title: 'Create or Update Promo Code',
        description: 'Create, partially update, or toggle the active state of a live coupon or promo code. Deletion is disabled and internal repeat-reward configuration is protected.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'promos:write',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string', description: 'Existing promo ID to update.' },
                code: { type: 'string', description: 'Unique promo code (uppercased automatically).' },
                type: { type: 'string', enum: ['public', 'private'], default: 'public' },
                disc_type: { type: 'string', enum: ['flat', 'percent'] },
                disc_val: { type: 'number', minimum: 0 },
                max_cap: { type: ['number', 'null'], minimum: 0 },
                min_spend: { type: ['number', 'null'], minimum: 0 },
                del_reward: { type: 'string', enum: ALLOWED_DEL_REWARDS },
                del_disc_amount: { type: ['number', 'null'], minimum: 0 },
                del_disc_cap: { type: ['number', 'null'], minimum: 0 },
                applicable_products: { type: 'array', items: { type: 'string' } },
                applicable_categories: { type: 'array', items: { type: 'string' } },
                applicable_districts: { type: 'array', items: { type: 'string' } },
                applicable_payments: { type: 'array', items: { type: 'string' } },
                is_active: { type: 'boolean' },
                usage_limit: { type: ['integer', 'null'], minimum: 0 },
                expires_at: { type: ['string', 'null'] },
                brand_id: { type: ['string', 'null'] },
            },
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);

            const reqId = args.id ? String(args.id).trim() : '';
            const normCode = args.code !== undefined ? String(args.code || '').trim().toUpperCase() : '';
            if (!reqId && !normCode) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide either promo id or code.' };
            }
            if (normCode) {
                if (normCode.length > 64 || normCode === '__REPEATED_CFG__' || normCode.includes('|') || normCode.includes('+')) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Invalid promo code format.' };
                }
            }

            let existing = null;
            if (reqId) {
                existing = await ctx.env.DB.prepare('SELECT id, code, is_repeated_config, brand_id FROM promos WHERE id = ? LIMIT 1').bind(reqId).first();
            } else {
                existing = await ctx.env.DB.prepare('SELECT id, code, is_repeated_config, brand_id FROM promos WHERE UPPER(code) = ? LIMIT 1').bind(normCode).first();
            }

            if (existing && Number(existing.is_repeated_config || 0) === 1) {
                return { ok: false, status: 403, code: 'PROTECTED_RESOURCE', error: 'Cannot modify internal repeat-customer reward config.' };
            }

            if (args.type !== undefined && args.type !== 'public' && args.type !== 'private') {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'type must be "public" or "private".' };
            }
            if (args.disc_type !== undefined && args.disc_type !== 'flat' && args.disc_type !== 'percent') {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'disc_type must be "flat" or "percent".' };
            }
            if (args.del_reward !== undefined && !ALLOWED_DEL_REWARDS.includes(args.del_reward)) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `del_reward must be one of: ${ALLOWED_DEL_REWARDS.join(', ')}` };
            }
            if (args.disc_val !== undefined) {
                const dv = Number(args.disc_val);
                if (!Number.isFinite(dv) || dv < 0) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'disc_val must be >= 0.' };
                if (args.disc_type === 'percent' && dv > 100) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Percentage disc_val must be <= 100.' };
            }
            if (args.del_reward === 'percent' && args.del_disc_amount !== undefined && args.del_disc_amount !== null) {
                const dda = Number(args.del_disc_amount);
                if (!Number.isFinite(dda) || dda < 0 || dda > 100) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Delivery percent discount must be 0..100.' };
                }
            }
            if (args.expires_at !== undefined && args.expires_at !== null && String(args.expires_at).trim() !== '') {
                if (isNaN(Date.parse(String(args.expires_at)))) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Invalid expires_at date string.' };
                }
            }

            const normBrand = args.brand_id === undefined ? undefined : (['', 'all', 'main'].includes(String(args.brand_id || '').trim().toLowerCase()) ? null : String(args.brand_id).trim());

            const arrFields = ['applicable_products', 'applicable_categories', 'applicable_districts', 'applicable_payments'];
            const sanitizedArrs = {};
            for (const f of arrFields) {
                if (args[f] !== undefined) {
                    const s = sanitizeCsvArray(args[f], 100);
                    if (!s) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `${f} must be an array (max 100).` };
                    sanitizedArrs[f] = JSON.stringify(s);
                }
            }

            if (existing) {
                if (normCode && normCode !== String(existing.code || '').toUpperCase()) {
                    const clash = await ctx.env.DB.prepare('SELECT id FROM promos WHERE UPPER(code) = ? AND id != ? LIMIT 1').bind(normCode, existing.id).first();
                    if (clash) return { ok: false, status: 409, code: 'CONFLICT', error: `Promo code "${normCode}" already exists.` };
                }
                const sets = [];
                const params = [];
                const assign = (col, val) => { sets.push(`${col} = ?`); params.push(val); };
                if (normCode) assign('code', normCode);
                if (args.type !== undefined) assign('type', args.type);
                if (args.disc_type !== undefined) assign('disc_type', args.disc_type);
                if (args.disc_val !== undefined) {
                    const dv = Number(args.disc_val);
                    assign('disc_val', dv);
                    assign('discount', dv); // Keep synced with legacy column used by checkout/admin.
                }
                if (args.max_cap !== undefined) assign('max_cap', args.max_cap === null ? null : Math.max(0, Number(args.max_cap)));
                if (args.min_spend !== undefined) assign('min_spend', args.min_spend === null ? 0 : Math.max(0, Number(args.min_spend)));
                if (args.del_reward !== undefined) assign('del_reward', args.del_reward);
                if (args.del_disc_amount !== undefined) assign('del_disc_amount', args.del_disc_amount === null ? null : Math.max(0, Number(args.del_disc_amount)));
                if (args.del_disc_cap !== undefined) assign('del_disc_cap', args.del_disc_cap === null ? null : Math.max(0, Number(args.del_disc_cap)));
                for (const f of arrFields) {
                    if (sanitizedArrs[f] !== undefined) assign(f, sanitizedArrs[f]);
                }
                if (args.is_active !== undefined) {
                    const b = parseStrictBool(args.is_active);
                    if (b === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'is_active must be boolean.' };
                    assign('is_active', b ? 1 : 0);
                }
                if (args.usage_limit !== undefined) assign('usage_limit', args.usage_limit === null ? null : Math.max(0, parseInt(String(args.usage_limit), 10) || 0));
                if (args.expires_at !== undefined) assign('expires_at', args.expires_at || null);
                if (normBrand !== undefined) assign('brand_id', normBrand);

                if (!sets.length) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'No updatable fields provided.' };
                await ctx.env.DB.prepare(`UPDATE promos SET ${sets.join(', ')} WHERE id = ? AND COALESCE(is_repeated_config, 0) = 0`).bind(...params, existing.id).run();
                schedulePurge(ctx, ctx.env, ctx.origin, [`${ctx.origin}/api/checkout-data`, `${ctx.origin}/api/public-data`]);
                return { ok: true, action: 'updated', status: 200, id: existing.id, code: normCode || existing.code, updated_fields: sets.map((s) => s.split(' = ')[0]) };
            }

            // Create new promo
            if (!normCode) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'code is required when creating a new promo.' };
            const newId = reqId ? slugifyId(reqId) : `prm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
            const dv = args.disc_val !== undefined ? Number(args.disc_val) : 0;
            const isActiveBool = args.is_active === undefined ? true : parseStrictBool(args.is_active);
            if (isActiveBool === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'is_active must be boolean.' };

            await ctx.env.DB.prepare(`
                INSERT INTO promos (
                    id, code, type, discount, disc_type, disc_val, max_cap, min_spend,
                    del_reward, del_disc_amount, del_disc_cap,
                    applicable_products, applicable_categories, applicable_districts, applicable_payments,
                    is_active, usage_limit, expires_at, brand_id, is_repeated_config, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, CURRENT_TIMESTAMP)
            `).bind(
                newId, normCode, args.type || 'public', dv, args.disc_type || 'flat', dv,
                args.max_cap ?? null, args.min_spend ?? 0, args.del_reward || 'none',
                args.del_disc_amount ?? null, args.del_disc_cap ?? null,
                sanitizedArrs.applicable_products || '[]', sanitizedArrs.applicable_categories || '[]',
                sanitizedArrs.applicable_districts || '[]', sanitizedArrs.applicable_payments || '[]',
                isActiveBool ? 1 : 0, args.usage_limit ?? null, args.expires_at || null, normBrand ?? null
            ).run();

            schedulePurge(ctx, ctx.env, ctx.origin, [`${ctx.origin}/api/checkout-data`, `${ctx.origin}/api/public-data`]);
            return { ok: true, action: 'created', status: 201, id: newId, code: normCode, message: 'Promo created and cache purge scheduled.' };
        },
    },
    {
        name: 'list_reviews',
        title: 'List Customer Reviews',
        description: 'Retrieve customer product reviews for inspection or moderation, filtered by approval status, product_id, rating, or search text (text or voice, any language).',
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'reviews:read',
        inputSchema: {
            type: 'object',
            properties: {
                status: { type: 'string', enum: ['pending', 'approved', 'all'], default: 'all' },
                product_id: { type: 'string' },
                rating: { type: 'integer', minimum: 1, maximum: 5 },
                search: { type: 'string', description: 'Match customer_name, customer_phone, or review_text.' },
                limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
                offset: { type: 'integer', minimum: 0, default: 0 },
            },
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            const where = [];
            const params = [];
            if (args.status === 'pending') where.push('COALESCE(r.is_approved, 0) = 0');
            else if (args.status === 'approved') where.push('r.is_approved = 1');
            if (args.product_id) { where.push('r.product_id = ?'); params.push(String(args.product_id).trim()); }
            if (args.rating !== undefined) {
                const rt = parseInt(String(args.rating), 10);
                if (Number.isFinite(rt) && rt >= 1 && rt <= 5) { where.push('r.rating = ?'); params.push(rt); }
            }
            const search = clampSearch(args.search);
            if (search) {
                const q = `%${search}%`;
                where.push('(r.customer_name LIKE ? OR r.customer_phone LIKE ? OR r.review_text LIKE ?)');
                params.push(q, q, q);
            }
            const limit = clampLimit(args.limit, 30, 100);
            const offset = clampOffset(args.offset);
            const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
            const res = await ctx.env.DB.prepare(
                `SELECT r.id, r.product_id, p.name AS product_name, r.customer_name, r.customer_phone, r.rating, r.review_text, r.review_image, r.is_approved, r.created_at FROM reviews r LEFT JOIN products p ON p.id = r.product_id ${whereSql} ORDER BY datetime(r.created_at) DESC, r.rowid DESC LIMIT ? OFFSET ?`
            ).bind(...params, limit, offset).all();
            const reviews = (res?.results || []).map((r) => ({
                ...r,
                rating: Number(r.rating || 5),
                is_approved: Boolean(r.is_approved),
                review_image: r.review_image || null,
            }));
            return { ok: true, count: reviews.length, limit, offset, reviews };
        },
    },
    {
        name: 'moderate_review',
        title: 'Approve or Hide Reviews',
        description: 'Approve/publish or hide customer reviews (single id or batch up to 50). Deletion is disabled; use is_approved: false to hide a review.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'reviews:write',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string', description: 'Single review ID.' },
                ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 50, description: 'Batch review IDs (max 50).' },
                is_approved: { type: 'boolean', description: 'true = approve & publish, false = hide.' },
            },
            required: ['is_approved'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            const approved = parseStrictBool(args.is_approved);
            if (approved === null) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'is_approved must be boolean.' };

            let targetIds = [];
            if (args.id) targetIds = [String(args.id).trim()];
            else if (Array.isArray(args.ids)) targetIds = sanitizeCsvArray(args.ids, 50) || [];
            if (targetIds.length === 0) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide review id or ids (max 50).' };
            }

            const ph = targetIds.map(() => '?').join(', ');
            const foundRes = await ctx.env.DB.prepare(`SELECT id, product_id FROM reviews WHERE id IN (${ph})`).bind(...targetIds).all();
            const found = foundRes?.results || [];
            const foundIds = new Set(found.map((r) => r.id));
            const missingIds = targetIds.filter((id) => !foundIds.has(id));

            if (found.length === 0) {
                return { ok: false, status: 404, code: 'NOT_FOUND', error: 'No matching reviews found.', missing_ids: missingIds };
            }

            await ctx.env.DB.batch(
                found.map((r) => ctx.env.DB.prepare('UPDATE reviews SET is_approved = ? WHERE id = ?').bind(approved ? 1 : 0, r.id))
            );

            const purgeUrls = [
                `${ctx.origin}/api/public-data?chunk=reviews`,
                `${ctx.origin}/api/public-reviews?all=1`,
            ];
            for (const pid of new Set(found.map((r) => r.product_id).filter(Boolean))) {
                purgeUrls.push(`${ctx.origin}/api/public-reviews?product_id=${encodeURIComponent(pid)}`);
            }
            schedulePurge(ctx, ctx.env, ctx.origin, purgeUrls);

            return {
                ok: true,
                is_approved: approved,
                updated_count: found.length,
                missing_ids: missingIds,
                message: approved ? 'Review(s) approved and cache purge scheduled.' : 'Review(s) hidden and cache purge scheduled.',
            };
        },
    },
    {
        name: 'update_seo',
        title: 'Update Product or Store SEO',
        description: 'Update live SEO metadata (title, description, keywords, slug) for a specific product or main store settings. Keep seo_title <= 60 chars and seo_description <= 155 chars.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        scope: 'seo:write',
        inputSchema: {
            type: 'object',
            properties: {
                target: { type: 'string', enum: ['product', 'store'] },
                id: { type: 'string', description: 'Required when target is "product"' },
                seo_title: { type: 'string' },
                seo_description: { type: 'string' },
                seo_keywords: { type: 'string' },
                slug: { type: 'string', description: 'Product slug (product target only)' },
                tags: { type: 'string', description: 'Comma-separated tags (product target only)' },
            },
            required: ['target'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            const target = String(args.target || '').trim();
            if (target === 'product') {
                await ensureProductColumns(ctx.env);
                const id = String(args.id || '').trim();
                if (!id) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'id is required when target is "product".' };
                const existing = await ctx.env.DB.prepare('SELECT id, brand_id FROM products WHERE id = ?').bind(id).first();
                if (!existing) return { ok: false, status: 404, code: 'NOT_FOUND', error: `Product "${id}" not found.` };
                const sets = [];
                const params = [];
                if (args.seo_title !== undefined) { sets.push('seo_title = ?'); params.push(String(args.seo_title || '')); }
                if (args.seo_description !== undefined) { sets.push('seo_description = ?'); params.push(String(args.seo_description || '')); }
                if (args.seo_keywords !== undefined) { sets.push('seo_keywords = ?'); params.push(String(args.seo_keywords || '')); }
                if (args.slug !== undefined) { sets.push('slug = ?'); params.push(slugifyId(args.slug)); }
                if (args.tags !== undefined) { sets.push('tags = ?'); params.push(String(args.tags || '')); }
                if (!sets.length) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide at least one SEO field to update.' };
                await ctx.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id).run();
                const urls = await buildProductPurgeUrls(ctx.env, ctx.origin, id, [existing.brand_id]);
                schedulePurge(ctx, ctx.env, ctx.origin, urls);
                return { ok: true, target: 'product', id, updated_fields: sets.map((s) => s.split(' = ')[0]) };
            }

            if (target === 'store') {
                const sets = [];
                const params = [];
                if (args.seo_title !== undefined) { sets.push('seo_title = ?'); params.push(String(args.seo_title || '')); }
                if (args.seo_description !== undefined) { sets.push('seo_description = ?'); params.push(String(args.seo_description || '')); }
                if (args.seo_keywords !== undefined) { sets.push('seo_keywords = ?'); params.push(String(args.seo_keywords || '')); }
                if (!sets.length) return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide at least one SEO field to update.' };
                await ctx.env.DB.prepare(`UPDATE settings SET ${sets.join(', ')} WHERE id = 1`).bind(...params).run();
                schedulePurge(ctx, ctx.env, ctx.origin, [`${ctx.origin}/`, `${ctx.origin}/shop`, `${ctx.origin}/api/public-data`]);
                return { ok: true, target: 'store', updated_fields: sets.map((s) => s.split(' = ')[0]) };
            }

            return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'target must be "product" or "store".' };
        },
    },
];

const TOOL_MAP = new Map(AGENT_TOOLS.map((t) => [t.name, t]));

export function getAgentTool(name) {
    return TOOL_MAP.get(name) || null;
}

function sanitizeToolErrorDetail(err) {
    const raw = String((err && err.message) || err || 'Unknown error');
    return raw
        .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
        .replace(/\b(rx_oauth_|rx_agts_|rx_|AIza)[A-Za-z0-9._-]+/g, '$1[REDACTED]')
        .slice(0, 240);
}

export async function executeAgentTool(name, args, ctx) {
    const tool = TOOL_MAP.get(name);
    if (!tool) {
        return { ok: false, status: 404, code: 'UNKNOWN_TOOL', tool: name, error: `Unknown tool "${name}".` };
    }
    try {
        return await tool.execute(args || {}, ctx);
    } catch (e) {
        // Expose sanitized runtime/DB error detail so clients show the real error instead of guessing "quota exceeded".
        const status = e?.status || 500;
        const detail = sanitizeToolErrorDetail(e);
        const safeError = e?.expose || status < 500 ? (e?.message || 'Request failed.') : `Internal server error: ${detail}`;
        if (status >= 500 && !e?.expose) console.error(`[ai-agent:${name}]`, e?.message || e);
        return {
            ok: false,
            status,
            code: e?.code || 'INTERNAL_ERROR',
            tool: name,
            error: safeError,
            error_detail: detail,
            timestamp: new Date().toISOString(),
        };
    }
}
