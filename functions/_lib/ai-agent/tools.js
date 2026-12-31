// functions/_lib/ai-agent/tools.js
// Runtime-agnostic store operations shared by REST (/api/agent/*) and MCP (/api/mcp).
// Safe MVP: supports read, create, partial update, batch sort, order status updates, and SEO. Delete is disabled.

import { purgeAndWarmup } from '../../api/cache-helper.js';
import { ensureBrandSchema, autoShareCategoriesForProduct, resolveBrand } from '../brand.js';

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

let _prodColsEnsured = false;

async function ensureProductColumns(env) {
    if (_prodColsEnsured || !env?.DB) return;
    _prodColsEnsured = true;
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
    ];
    for (const col of cols) {
        try {
            await env.DB.prepare(`ALTER TABLE products ADD COLUMN ${col}`).run();
        } catch {
            // Column already exists.
        }
    }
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
        const err = new Error('D1 database binding (DB) is not configured on this runtime.');
        err.status = 500;
        err.code = 'DB_NOT_BOUND';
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
        created_at: row.created_at || null,
    };
    if (Array.isArray(categoryIds)) out.category_ids = categoryIds;
    return out;
}

export const AGENT_TOOLS = [
    {
        name: 'verify_connection',
        description: 'Verify API key validity, inspect daily quota usage, store name, and available tools.',
        scope: 'meta:read',
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
        },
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
                quota: ctx.quota || null,
                runtime: ctx.runtime || 'cf-pages',
                tools: AGENT_TOOLS.map((t) => ({ name: t.name, scope: t.scope })),
            };
        },
    },
    {
        name: 'list_categories',
        description: 'List active store categories with their IDs (call before creating/updating products with categories).',
        scope: 'catalog:read',
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
        },
        async execute(_args, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            const res = await ctx.env.DB.prepare(
                'SELECT id, name, icon_url, sort_order, is_active, brand_id FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
            ).all().catch(async () => {
                // Fallback if brand_id column is unavailable on older schema.
                return ctx.env.DB.prepare(
                    'SELECT id, name, icon_url, sort_order, is_active FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
                ).all();
            });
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
        description: 'Search, filter, and paginate store products.',
        scope: 'catalog:read',
        inputSchema: {
            type: 'object',
            properties: {
                search: { type: 'string', description: 'Match against name, sku, slug, or tags' },
                category_id: { type: 'string' },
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
            if (args.search) {
                const q = `%${String(args.search).trim()}%`;
                where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.slug LIKE ? OR p.tags LIKE ?)');
                params.push(q, q, q, q);
            }
            if (args.category_id) {
                where.push('EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id = ?)');
                params.push(String(args.category_id).trim());
            }
            if (typeof args.is_active === 'boolean') {
                where.push('p.is_active = ?');
                params.push(args.is_active ? 1 : 0);
            }
            if (typeof args.is_featured === 'boolean') {
                where.push('p.is_featured = ?');
                params.push(args.is_featured ? 1 : 0);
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

            const products = (res?.results || []).map((row) => formatProductRow(row));
            return { ok: true, count: products.length, limit, offset, products };
        },
    },
    {
        name: 'get_product',
        description: 'Fetch full details of a single product by id, slug, or sku.',
        scope: 'catalog:read',
        inputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string', description: 'Product ID, slug, or SKU' },
            },
            required: ['id'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureProductColumns(ctx.env);
            const key = String(args.id || '').trim();
            if (!key) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Product id is required.' };
            }
            const row = await ctx.env.DB.prepare(
                'SELECT * FROM products WHERE id = ? OR slug = ? OR sku = ? LIMIT 1'
            ).bind(key, key, key).first();
            if (!row) {
                return { ok: false, status: 404, code: 'NOT_FOUND', error: `Product "${key}" not found.` };
            }
            const catRes = await ctx.env.DB.prepare(
                'SELECT category_id FROM product_categories WHERE product_id = ?'
            ).bind(row.id).all().catch(() => ({ results: [] }));
            const categoryIds = (catRes?.results || []).map((c) => c.category_id);
            return { ok: true, product: formatProductRow(row, categoryIds) };
        },
    },
    {
        name: 'create_product',
        description: 'Create a new product in the catalog. Validates name and non-negative base_price, assigns categories, and purges storefront cache.',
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
            if (!name) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Product name is required.' };
            }
            if (!Number.isFinite(basePrice) || basePrice < 0) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'base_price must be a number >= 0.' };
            }

            let productId = args.id ? slugifyId(args.id) : '';
            if (!productId) {
                if (args.sku && String(args.sku).trim() !== '') {
                    productId = slugifyId(args.sku);
                    const existing = await ctx.env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(productId).first().catch(() => null);
                    if (existing) productId = `${productId}-${Math.floor(100 + Math.random() * 900)}`;
                } else {
                    const maxRes = await ctx.env.DB.prepare("SELECT id FROM products WHERE id LIKE 'prod_%'").all();
                    let maxNum = 0;
                    for (const row of maxRes?.results || []) {
                        const n = parseInt(String(row.id).replace('prod_', ''), 10);
                        if (!isNaN(n) && n > maxNum) maxNum = n;
                    }
                    productId = `prod_${maxNum + 1}`;
                }
            }

            const brandId = args.brand_id && String(args.brand_id).trim() !== '' ? String(args.brand_id).trim() : null;
            const showOnMain = brandId && args.show_on_main ? 1 : 0;
            const flashSalePrice = args.flash_sale_price !== undefined ? Math.max(0, Number(args.flash_sale_price) || 0) : 0;
            const isActive = args.is_active === undefined ? 1 : (args.is_active ? 1 : 0);
            const isFeatured = args.is_featured ? 1 : 0;
            const sortOrder = Number.isFinite(Number(args.sort_order)) ? parseInt(String(args.sort_order), 10) : 0;
            const tags = String(args.tags || '');
            const seoKeywords = String(args.seo_keywords || tags);
            const galleryStr = typeof args.gallery_images === 'string' ? args.gallery_images : JSON.stringify(args.gallery_images || []);
            const variantsStr = typeof args.variants === 'string' ? args.variants : JSON.stringify(args.variants || []);

            await ctx.env.DB.prepare(`
                INSERT INTO products (
                    id, name, description, base_price, flash_sale_price, flash_sale_end,
                    gallery_images, video_url, video_type, sku, variants,
                    is_active, is_featured, sort_order,
                    tags, seo_keywords, seo_title, seo_description, slug,
                    brand_id, show_on_main, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'auto', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            `).bind(
                productId,
                name,
                String(args.description || ''),
                basePrice,
                flashSalePrice,
                args.flash_sale_end || null,
                galleryStr,
                String(args.video_url || ''),
                args.sku ? String(args.sku).trim() : null,
                variantsStr,
                isActive,
                isFeatured,
                sortOrder,
                tags,
                seoKeywords,
                String(args.seo_title || ''),
                String(args.seo_description || ''),
                args.slug ? slugifyId(args.slug) : '',
                brandId,
                showOnMain
            ).run();

            if (Array.isArray(args.category_ids) && args.category_ids.length > 0) {
                const catIds = [...new Set(args.category_ids.map((c) => String(c).trim()).filter(Boolean))];
                if (catIds.length) {
                    await ctx.env.DB.batch(
                        catIds.map((cid) =>
                            ctx.env.DB.prepare('INSERT OR IGNORE INTO product_categories (product_id, category_id) VALUES (?, ?)').bind(productId, cid)
                        )
                    );
                    await autoShareCategoriesForProduct(ctx.env, catIds, brandId, showOnMain);
                }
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
        description: 'Partially update an existing product. Only fields provided in the payload are modified so existing images/variants are preserved.',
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
            },
            required: ['id'],
            additionalProperties: false,
        },
        async execute(args = {}, ctx) {
            assertDb(ctx.env);
            await ensureBrandSchema(ctx.env);
            await ensureProductColumns(ctx.env);

            const id = String(args.id || '').trim();
            if (!id) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Product id is required.' };
            }
            const existing = await ctx.env.DB.prepare('SELECT id, brand_id, show_on_main FROM products WHERE id = ?').bind(id).first();
            if (!existing) {
                return { ok: false, status: 404, code: 'NOT_FOUND', error: `Product "${id}" not found.` };
            }

            const sets = [];
            const params = [];
            const assign = (col, val) => {
                sets.push(`${col} = ?`);
                params.push(val);
            };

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
            if (args.flash_sale_price !== undefined) assign('flash_sale_price', Math.max(0, Number(args.flash_sale_price) || 0));
            if (args.flash_sale_end !== undefined) assign('flash_sale_end', args.flash_sale_end || null);
            if (args.sku !== undefined) assign('sku', args.sku ? String(args.sku).trim() : null);
            if (args.slug !== undefined) assign('slug', args.slug ? slugifyId(args.slug) : '');
            if (args.gallery_images !== undefined) {
                assign('gallery_images', typeof args.gallery_images === 'string' ? args.gallery_images : JSON.stringify(args.gallery_images || []));
            }
            if (args.variants !== undefined) {
                assign('variants', typeof args.variants === 'string' ? args.variants : JSON.stringify(args.variants || []));
            }
            if (args.video_url !== undefined) assign('video_url', String(args.video_url || ''));
            if (args.is_active !== undefined) assign('is_active', args.is_active ? 1 : 0);
            if (args.is_featured !== undefined) assign('is_featured', args.is_featured ? 1 : 0);
            if (args.sort_order !== undefined) assign('sort_order', parseInt(String(args.sort_order), 10) || 0);
            if (args.tags !== undefined) assign('tags', String(args.tags || ''));
            if (args.seo_title !== undefined) assign('seo_title', String(args.seo_title || ''));
            if (args.seo_description !== undefined) assign('seo_description', String(args.seo_description || ''));
            if (args.seo_keywords !== undefined) assign('seo_keywords', String(args.seo_keywords || ''));

            let nextBrandId = existing.brand_id;
            if (args.brand_id !== undefined) {
                nextBrandId = args.brand_id && String(args.brand_id).trim() !== '' ? String(args.brand_id).trim() : null;
                assign('brand_id', nextBrandId);
            }
            let nextShowOnMain = existing.show_on_main;
            if (args.show_on_main !== undefined) {
                nextShowOnMain = nextBrandId && args.show_on_main ? 1 : 0;
                assign('show_on_main', nextShowOnMain);
            }

            if (sets.length > 0) {
                await ctx.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id).run();
            }

            if (Array.isArray(args.category_ids)) {
                await ctx.env.DB.prepare('DELETE FROM product_categories WHERE product_id = ?').bind(id).run();
                const catIds = [...new Set(args.category_ids.map((c) => String(c).trim()).filter(Boolean))];
                if (catIds.length) {
                    await ctx.env.DB.batch(
                        catIds.map((cid) =>
                            ctx.env.DB.prepare('INSERT OR IGNORE INTO product_categories (product_id, category_id) VALUES (?, ?)').bind(id, cid)
                        )
                    );
                    await autoShareCategoriesForProduct(ctx.env, catIds, nextBrandId, nextShowOnMain);
                }
            }

            if (sets.length === 0 && !Array.isArray(args.category_ids)) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'No updatable fields provided.' };
            }

            const purgeUrls = await buildProductPurgeUrls(ctx.env, ctx.origin, id, [existing.brand_id, nextBrandId]);
            schedulePurge(ctx, ctx.env, ctx.origin, purgeUrls);

            return {
                ok: true,
                id,
                updated_fields: sets.map((s) => s.split(' = ')[0]).concat(Array.isArray(args.category_ids) ? ['category_ids'] : []),
                message: 'Product updated and cache purge scheduled.',
            };
        },
    },
    {
        name: 'sort_products',
        description: 'Batch update sort_order and/or is_featured for up to 100 products in a single request (saves daily quota).',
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
                    sets.push('is_featured = ?');
                    params.push(item.is_featured ? 1 : 0);
                }
                if (sets.length) {
                    stmts.push(ctx.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id));
                }
            }
            if (stmts.length === 0) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'No valid sort updates provided.' };
            }
            await ctx.env.DB.batch(stmts);
            schedulePurge(ctx, ctx.env, ctx.origin, [`${ctx.origin}/`, `${ctx.origin}/shop`, `${ctx.origin}/api/public-data`]);
            return { ok: true, updated_count: stmts.length, message: 'Batch product sort completed.' };
        },
    },
    {
        name: 'list_orders',
        description: 'List recent customer orders with optional status, payment_status, phone, or search filters.',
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
            if (args.status) {
                where.push('status = ?');
                params.push(String(args.status));
            }
            if (args.payment_status) {
                where.push('payment_status = ?');
                params.push(String(args.payment_status));
            }
            if (args.phone) {
                where.push('customer_phone LIKE ?');
                params.push(`%${String(args.phone).trim()}%`);
            }
            if (args.search) {
                const q = `%${String(args.search).trim()}%`;
                where.push('(id LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)');
                params.push(q, q, q);
            }
            const limit = clampLimit(args.limit, 20, 100);
            const offset = clampOffset(args.offset);
            const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
            const res = await ctx.env.DB.prepare(
                `SELECT id, customer_name, customer_phone, customer_email, division, district, upazila, address, grand_total, payment_method, payment_status, payment_trx_id, status, promo_code, items, created_at FROM orders ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`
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
        name: 'update_order',
        description: 'Update order status, payment_status, payment_trx_id, or verify_note. Deleting orders is prohibited.',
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
            if (!id) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Order id is required.' };
            }
            const existing = await ctx.env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(id).first();
            if (!existing) {
                return { ok: false, status: 404, code: 'NOT_FOUND', error: `Order "${id}" not found.` };
            }

            const sets = [];
            const params = [];
            if (args.status !== undefined) {
                if (!ALLOWED_ORDER_STATUSES.includes(args.status)) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Invalid status. Allowed: ${ALLOWED_ORDER_STATUSES.join(', ')}` };
                }
                sets.push('status = ?');
                params.push(args.status);
            }
            if (args.payment_status !== undefined) {
                if (!ALLOWED_PAYMENT_STATUSES.includes(args.payment_status)) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Invalid payment_status. Allowed: ${ALLOWED_PAYMENT_STATUSES.join(', ')}` };
                }
                sets.push('payment_status = ?');
                params.push(args.payment_status);
            }
            if (args.payment_trx_id !== undefined) {
                sets.push('payment_trx_id = ?');
                params.push(String(args.payment_trx_id || ''));
            }
            if (args.verify_note !== undefined) {
                sets.push('verify_note = ?');
                params.push(String(args.verify_note || ''));
            }
            if (sets.length === 0) {
                return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide at least one field to update.' };
            }
            await ctx.env.DB.prepare(`UPDATE orders SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id).run();
            return {
                ok: true,
                id,
                updated_fields: sets.map((s) => s.split(' = ')[0]),
                message: 'Order updated successfully.',
            };
        },
    },
    {
        name: 'update_seo',
        description: 'Update SEO metadata for a specific product or the main store settings.',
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
                if (!id) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'id is required when target is "product".' };
                }
                const existing = await ctx.env.DB.prepare('SELECT id, brand_id FROM products WHERE id = ?').bind(id).first();
                if (!existing) {
                    return { ok: false, status: 404, code: 'NOT_FOUND', error: `Product "${id}" not found.` };
                }
                const sets = [];
                const params = [];
                if (args.seo_title !== undefined) { sets.push('seo_title = ?'); params.push(String(args.seo_title || '')); }
                if (args.seo_description !== undefined) { sets.push('seo_description = ?'); params.push(String(args.seo_description || '')); }
                if (args.seo_keywords !== undefined) { sets.push('seo_keywords = ?'); params.push(String(args.seo_keywords || '')); }
                if (args.slug !== undefined) { sets.push('slug = ?'); params.push(slugifyId(args.slug)); }
                if (args.tags !== undefined) { sets.push('tags = ?'); params.push(String(args.tags || '')); }
                if (!sets.length) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide at least one SEO field to update.' };
                }
                await ctx.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...params, id).run();
                const urls = await buildProductPurgeUrls(ctx.env, ctx.origin, id, [existing.brand_id]);
                schedulePurge(ctx, ctx.env, ctx.origin, urls);
                return { ok: true, target: 'product', id, updated_fields: sets.map((s) => s.split(' = ')[0]) };
            }

            if (target === 'store') {
                // Uses settings.seo_* columns matching d1_full_schema.sql.
                const sets = [];
                const params = [];
                if (args.seo_title !== undefined) { sets.push('seo_title = ?'); params.push(String(args.seo_title || '')); }
                if (args.seo_description !== undefined) { sets.push('seo_description = ?'); params.push(String(args.seo_description || '')); }
                if (args.seo_keywords !== undefined) { sets.push('seo_keywords = ?'); params.push(String(args.seo_keywords || '')); }
                if (!sets.length) {
                    return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Provide at least one SEO field to update.' };
                }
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

export async function executeAgentTool(name, args, ctx) {
    const tool = TOOL_MAP.get(name);
    if (!tool) {
        return { ok: false, status: 404, code: 'UNKNOWN_TOOL', error: `Unknown tool "${name}".` };
    }
    try {
        return await tool.execute(args || {}, ctx);
    } catch (e) {
        return {
            ok: false,
            status: e?.status || 500,
            code: e?.code || 'INTERNAL_ERROR',
            error: e?.message || 'Tool execution failed.',
        };
    }
}
