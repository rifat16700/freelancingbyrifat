import { verifyAdminRequest } from './_auth-helper.js';

export async function onRequestPost(context) {
    const { request, env } = context;

    const CORS_HEADERS = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
    };

    const adminUser = await verifyAdminRequest(request, env);
    if (!adminUser) {
        return new Response(JSON.stringify({ success: false, error: "Unauthorized: Valid Admin session token required." }), {
            status: 401,
            headers: {
                ...CORS_HEADERS,
                'Content-Type': 'application/json'
            }
        });
    }

    try {
        // Evict Workers Cache API keys in the current colo so /favicon.ico and /api/public-data refresh immediately
        try {
            if (typeof caches !== 'undefined' && caches.default) {
                const origin = new URL(request.url).origin;
                context.waitUntil(Promise.allSettled([
                    caches.default.delete(new Request(origin + "/favicon.ico", { method: "GET" })),
                    caches.default.delete(new Request(origin + "/api/public-data", { method: "GET" })),
                    caches.default.delete(new Request(origin + "/api/public-data?chunk=reviews", { method: "GET" })),
                    caches.default.delete(new Request(origin + "/api/public-data?chunk=videos", { method: "GET" }))
                ]));
            }
        } catch (e) {}

        const zoneId = env.CLOUDFLARE_ZONE_ID;
        const apiToken = env.CLOUDFLARE_API_TOKEN;

        if (!zoneId || !apiToken) {
            return new Response(JSON.stringify({ success: false, error: "Cloudflare credentials not configured." }), {
                status: 500,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'application/json'
                }
            });
        }

        const purgeResponse = await fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ purge_everything: true })
        });

        const purgeData = await purgeResponse.json();

        if (purgeData.success) {
            return new Response(JSON.stringify({ success: true, message: "Cache purged successfully." }), {
                status: 200,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'application/json'
                }
            });
        } else {
            return new Response(JSON.stringify({ success: false, error: purgeData.errors }), {
                status: 500,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'application/json'
                }
            });
        }

    } catch (error) {
        return new Response(JSON.stringify({ success: false, error: error.message }), {
            status: 500,
            headers: {
                ...CORS_HEADERS,
                'Content-Type': 'application/json'
            }
        });
    }
}

export async function onRequestOptions() {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
        }
    });
}
