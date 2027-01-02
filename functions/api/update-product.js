import { purgeAndWarmup } from './cache-helper.js';
import { notifyIndexNow } from '../_lib/indexnow.js';
import { ensureBrandSchema, resolveBrand, autoShareCategoriesForProduct } from '../_lib/brand.js';
import { verifyAdminRequest } from './_auth-helper.js';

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
        return s;
    }
}

function serializeProductSource(raw) {
    if (!raw) return null;
    let obj = raw;
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        try { obj = JSON.parse(trimmed); } catch {
            return JSON.stringify({ url: normalizeSourceUrl(trimmed), added_by: 'admin', source_name: '', details: trimmed });
        }
    }
    if (!obj || typeof obj !== 'object') return null;
    const url = normalizeSourceUrl(obj.url || '');
    const added_by = obj.added_by === 'ai' || obj.addedBy === 'ai' ? 'ai' : 'admin';
    const source_name = String(obj.source_name || obj.sourceName || '').trim();
    const details = String(obj.details || '').trim();
    if (!url && !source_name && !details) return null;
    return JSON.stringify({ url, added_by, source_name, details });
}

export async function onRequestPost(context) {
    const { request, env } = context;

    const CORS_HEADERS = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
    };

    try {
        const p = await request.json();
        const adminUser = await verifyAdminRequest(request, env, p);
        if (!adminUser) {
            return new Response(JSON.stringify({ success: false, error: "Unauthorized: Valid Admin session token required." }), {
                status: 401,
                headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
            });
        }

        await ensureBrandSchema(env);

        if (!p.id) throw new Error("Product ID is required for update.");

        // Safe auto-migration for columns in D1
        const prodCols = [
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
            'product_source TEXT DEFAULT NULL'
        ];
        for (const col of prodCols) {
            try { await env.DB.prepare(`ALTER TABLE products ADD COLUMN ${col}`).run(); } catch (e) {}
        }

        // Look up previous brand_id so we can purge old brand URLs if moved
        const oldRow = await env.DB.prepare("SELECT brand_id FROM products WHERE id = ?").bind(p.id).first().catch(() => null);
        const brandId = (p.brand_id && String(p.brand_id).trim() !== '') ? String(p.brand_id).trim() : null;
        const showOnMain = (brandId && p.show_on_main) ? 1 : 0;
        const sizeGuideStr = p.size_guide ? (typeof p.size_guide === 'string' ? p.size_guide : JSON.stringify(p.size_guide)) : null;
        const hasSourceField = Object.prototype.hasOwnProperty.call(p, 'product_source');
        const productSourceStr = hasSourceField ? serializeProductSource(p.product_source) : undefined;

        const sql = hasSourceField
            ? `
            UPDATE products SET
                name=?, description=?, base_price=?, flash_sale_price=?, flash_sale_end=?,
                gallery_images=?, video_url=?, video_type=?, model_3d_url=?, model_3d_ios_url=?, sku=?, variants=?, size_guide=?,
                is_active=?, is_featured=?, is_add_once=?,
                tags=?, seo_keywords=?, seo_title=?, seo_description=?, slug=?,
                brand_id=?, show_on_main=?, product_source=?
            WHERE id=?
        `
            : `
            UPDATE products SET
                name=?, description=?, base_price=?, flash_sale_price=?, flash_sale_end=?,
                gallery_images=?, video_url=?, video_type=?, model_3d_url=?, model_3d_ios_url=?, sku=?, variants=?, size_guide=?,
                is_active=?, is_featured=?, is_add_once=?,
                tags=?, seo_keywords=?, seo_title=?, seo_description=?, slug=?,
                brand_id=?, show_on_main=?
            WHERE id=?
        `;
        const params = [
            p.name,
            p.description || '',
            p.base_price || 0,
            p.flash_sale_price || 0,
            p.flash_sale_end || null,
            typeof p.gallery_images === 'string' ? p.gallery_images : JSON.stringify(p.gallery_images || []),
            p.video_url || '',
            p.video_type || 'auto',
            p.model_3d_url || '',
            p.model_3d_ios_url || '',
            p.sku || null,
            typeof p.variants === 'string' ? p.variants : JSON.stringify(p.variants || []),
            sizeGuideStr,
            p.is_active ? 1 : 0,
            p.is_featured ? 1 : 0,
            p.is_add_once ? 1 : 0,
            p.tags || '',
            p.seo_keywords || p.tags || '',
            p.seo_title || null,
            p.seo_description || null,
            p.slug || null,
            brandId,
            showOnMain,
            ...(hasSourceField ? [productSourceStr] : []),
            p.id
        ];

        const stmt = env.DB.prepare(sql);
        await stmt.bind(...params.map(v => v === undefined ? null : v)).run();

        // Update categories
        await env.DB.prepare(`DELETE FROM product_categories WHERE product_id = ?`).bind(p.id).run();

        if (p.category_ids && p.category_ids.length > 0) {
            const catStmts = p.category_ids.map(cid =>
                env.DB.prepare(`INSERT INTO product_categories (product_id, category_id) VALUES (?, ?)`).bind(p.id, cid)
            );
            await env.DB.batch(catStmts);
            await autoShareCategoriesForProduct(env, p.category_ids, brandId, showOnMain);
        }

        const origin = new URL(request.url).origin;

        // Auto-purge selective Cloudflare Cache
        if (env.CLOUDFLARE_ZONE_ID && env.CLOUDFLARE_API_TOKEN) {
            const filesToPurge = [
                origin + "/",
                origin + "/shop",
                origin + "/product?id=" + encodeURIComponent(p.id),
                origin + "/sitemap.xml",
                origin + "/api/public-data",
                origin + "/api/checkout-data",
                origin + "/api/get-single-product?id=" + p.id
            ];

            const brandIdsToPurge = new Set([brandId, oldRow?.brand_id].filter(Boolean));
            for (const bid of brandIdsToPurge) {
                const { brand } = await resolveBrand(env, bid, true);
                if (brand && brand.slug) {
                    filesToPurge.push(
                        `${origin}/${brand.slug}/`,
                        `${origin}/${brand.slug}/shop`,
                        `${origin}/${brand.slug}/product?id=${encodeURIComponent(p.id)}`,
                        `${origin}/api/public-data?brand=${encodeURIComponent(brand.slug)}`
                    );
                }
            }

            context.waitUntil(purgeAndWarmup(env, origin, filesToPurge));
        }

        // Notify search engines immediately (IndexNow) so the updated product is re-crawled fast
        try {
            const notifyUrls = [origin + "/product?id=" + encodeURIComponent(p.id)];
            const bids = new Set([brandId, oldRow?.brand_id].filter(Boolean));
            for (const bid of bids) {
                const { brand } = await resolveBrand(env, bid, true);
                if (brand && brand.slug) {
                    notifyUrls.push(`${origin}/${brand.slug}/product?id=${encodeURIComponent(p.id)}`);
                }
            }
            notifyIndexNow(context, notifyUrls);
        } catch (e) {}

        return new Response(JSON.stringify({ success: true, result: [{ results: [] }] }), {
            status: 200,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
        });
    } catch (error) {
        return new Response(JSON.stringify({ success: false, error: error.message }), {
            status: 500,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
        });
    }
}

export async function onRequestOptions() {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        }
    });
}
