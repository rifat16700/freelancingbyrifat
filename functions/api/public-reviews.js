import { hasEnvFeature } from '../_lib/feature-flags.js';

const CACHE_TTL = 3600; // 1 hour edge + browser cache

const NO_CACHE_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "CDN-Cache-Control": "no-store"
};

const CACHE_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": `public, max-age=${CACHE_TTL}, s-maxage=${CACHE_TTL}, stale-while-revalidate=120`,
    "CDN-Cache-Control": `public, max-age=${CACHE_TTL}, stale-while-revalidate=120`
};

function buildReviewsCacheKey(url) {
    const clean = new URL(url.origin + url.pathname);
    ['all', 'product_id', 'limit'].forEach((k) => {
        const v = url.searchParams.get(k);
        if (v !== null && v !== '') clean.searchParams.set(k, v.trim());
    });
    return new Request(clean.toString(), { method: 'GET' });
}

function respondWithEdgeCache(context, edgeCache, cacheKey, noCache, bodyStr) {
    const headers = Object.assign({}, noCache ? NO_CACHE_HEADERS : CACHE_HEADERS, {
        "X-Cache": noCache ? "BYPASS" : "MISS"
    });
    const res = new Response(bodyStr, { headers });
    // Store in Cloudflare Workers Cache API so subsequent hits skip D1 completely for 1 hour
    if (edgeCache && !noCache && context.waitUntil) {
        context.waitUntil(edgeCache.put(cacheKey, res.clone()).catch(() => {}));
    }
    return res;
}

export async function onRequestGet(context) {
    const { request, env } = context;
    if (!env.DB) return Response.json({ success: false, error: "Database not configured" });

    // Enforce `rev` feature flag directly in Function without querying D1
    if (!hasEnvFeature(env, 'rev')) {
        return Response.json({ success: true, data: [], by_product: {}, disabled: true });
    }

    const url = new URL(request.url);
    const isAll = url.searchParams.get("all") === "1";
    const productId = (url.searchParams.get("product_id") || "").trim();
    const rawLimit = parseInt(url.searchParams.get("limit") || (isAll ? "500" : "100"), 10);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(rawLimit, isAll ? 1000 : 500)
        : (isAll ? 500 : 100);

    if (!isAll && !productId) {
        return Response.json({ success: false, error: "Missing product_id" });
    }

    const noCache = url.searchParams.get("nocache") === "1" || !hasEnvFeature(env, 'ecch');

    // Check Workers Cache API BEFORE any D1 query so cached hits cost 0 D1 reads for 1 hour
    let edgeCache = null;
    const cacheKey = buildReviewsCacheKey(url);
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

    try {
        if (isAll) {
            const results = await env.DB.prepare(
                "SELECT * FROM reviews WHERE is_approved = 1 ORDER BY created_at DESC LIMIT ?"
            ).bind(limit).all();
            const rows = (results && Array.isArray(results.results)) ? results.results : [];
            const byProduct = {};
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                const pid = String(r.product_id || '').trim();
                if (!pid) continue;
                if (!byProduct[pid]) byProduct[pid] = [];
                byProduct[pid].push(r);
            }
            return respondWithEdgeCache(context, edgeCache, cacheKey, noCache, JSON.stringify({
                success: true,
                mode: "all",
                count: rows.length,
                data: rows,
                by_product: byProduct
            }));
        }

        const stmt = env.DB.prepare(
            "SELECT * FROM reviews WHERE product_id = ? AND is_approved = 1 ORDER BY created_at DESC LIMIT ?"
        ).bind(productId, limit);
        const results = await stmt.all();

        return respondWithEdgeCache(context, edgeCache, cacheKey, noCache, JSON.stringify({
            success: true,
            data: results.results || []
        }));
    } catch (e) {
        return Response.json({ success: false, error: e.message });
    }
}
