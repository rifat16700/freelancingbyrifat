import { purgeAndWarmup } from './cache-helper.js';
import { notifyIndexNow } from '../_lib/indexnow.js';
import { ensureBrandSchema, resolveBrand } from '../_lib/brand.js';
import { verifyAdminRequest } from './_auth-helper.js';

export async function onRequestPost(context) {
    const { request, env } = context;

    const CORS_HEADERS = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
    };

    try {
        const body = await request.json();
        const adminUser = await verifyAdminRequest(request, env, body);
        if (!adminUser) {
            return new Response(JSON.stringify({ success: false, error: "Unauthorized: Valid Admin session token required." }), {
                status: 401,
                headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
            });
        }

        await ensureBrandSchema(env);

        const { id } = body;

        const oldRow = await env.DB.prepare("SELECT brand_id FROM products WHERE id = ?").bind(id).first().catch(() => null);

        const sql = `DELETE FROM products WHERE id=?`;
        const stmt = env.DB.prepare(sql);
        const { results } = await stmt.bind(id).run();

        await env.DB.prepare("DELETE FROM product_categories WHERE product_id = ?").bind(id).run().catch(() => {});

        const origin = new URL(request.url).origin;

        if (env.CLOUDFLARE_ZONE_ID && env.CLOUDFLARE_API_TOKEN) {
            const filesToPurge = [
                origin + "/",
                origin + "/shop",
                origin + "/sitemap.xml",
                origin + "/api/public-data",
                origin + "/api/get-products-list",
                origin + "/api/checkout-data"
            ];

            if (id) {
                filesToPurge.push(
                    origin + "/product?id=" + encodeURIComponent(id),
                    origin + "/api/get-single-product?id=" + id
                );
            }

            if (oldRow?.brand_id) {
                const { brand } = await resolveBrand(env, oldRow.brand_id, true);
                if (brand && brand.slug) {
                    filesToPurge.push(
                        `${origin}/${brand.slug}/`,
                        `${origin}/${brand.slug}/shop`,
                        `${origin}/${brand.slug}/product?id=${encodeURIComponent(id)}`,
                        `${origin}/api/public-data?brand=${encodeURIComponent(brand.slug)}`
                    );
                }
            }

            context.waitUntil(purgeAndWarmup(env, origin, filesToPurge));
        }

        // Notify search engines (IndexNow) so the deleted product URL is dropped fast
        try {
            const notifyUrls = [origin + "/product?id=" + encodeURIComponent(id)];
            if (oldRow?.brand_id) {
                const { brand } = await resolveBrand(env, oldRow.brand_id, true);
                if (brand && brand.slug) {
                    notifyUrls.push(`${origin}/${brand.slug}/product?id=${encodeURIComponent(id)}`);
                }
            }
            notifyIndexNow(context, notifyUrls);
        } catch (e) {}

        return new Response(JSON.stringify({ success: true, result: [{ results }] }), {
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
