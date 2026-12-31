// Dynamic /favicon.ico endpoint powered by the store's D1 settings (favicon_url || logo_url).
// Uses Cloudflare Workers Cache API (caches.default) so Google Favicon crawlers & browsers
// receive the real client logo directly while hitting D1 at most once per hour.

const EDGE_TTL = 3600; // 1 hour edge & browser cache
const MISS_TTL = 300;  // 5 min cache on 404/fallback to protect D1 from bursts

function inferImageMime(urlStr) {
    const lower = String(urlStr || '').toLowerCase().split('?')[0].split('#')[0];
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.ico')) return 'image/x-icon';
    return 'image/png';
}

function decodeDataUri(dataUri) {
    const match = String(dataUri || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
    if (!match) return null;
    try {
        const mime = match[1];
        const cleanB64 = match[2].replace(/\s+/g, '');
        const binStr = atob(cleanB64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
            bytes[i] = binStr.charCodeAt(i);
        }
        return bytes.byteLength > 0 ? { mime, bytes } : null;
    } catch (e) {
        return null;
    }
}

function buildHeaders(contentType, ttl, cacheStatus, noCache = false, contentLength = 0) {
    const h = {
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*',
        'X-Favicon-Cache': cacheStatus
    };
    if (contentLength > 0) h['Content-Length'] = String(contentLength);
    if (noCache) {
        h['Cache-Control'] = 'private, no-store, max-age=0';
    } else {
        h['Cache-Control'] = `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=600`;
        h['CDN-Cache-Control'] = `public, max-age=${ttl}, stale-while-revalidate=600`;
    }
    return h;
}

async function handleFavicon(context, isHead = false) {
    const { request, env } = context;
    const reqUrl = new URL(request.url);
    const noCache = reqUrl.searchParams.get('nocache') === '1';

    // Normalize cache key to the canonical /favicon.ico URL per host (ignores random query params)
    const cacheKeyUrl = `${reqUrl.origin}/favicon.ico`;
    const cacheKey = new Request(cacheKeyUrl, { method: 'GET' });
    let cache = null;
    try {
        cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
    } catch (e) {
        cache = null;
    }

    if (cache && noCache && context.waitUntil) {
        // Explicitly evict stale edge cache entry when caller requests ?nocache=1
        context.waitUntil(cache.delete(cacheKey).catch(() => {}));
    }

    if (cache && !noCache) {
        try {
            const cached = await cache.match(cacheKey);
            if (cached) {
                const hitHeaders = new Headers(cached.headers);
                hitHeaders.set('X-Favicon-Cache', 'HIT');
                return new Response(isHead ? null : cached.body, {
                    status: cached.status,
                    headers: hitHeaders
                });
            }
        } catch (e) {
            // Continue to origin lookup if cache read fails
        }
    }

    if (!env || !env.DB) {
        return new Response(null, {
            status: 404,
            headers: { 'Cache-Control': `public, max-age=${MISS_TTL}`, 'X-Favicon-Cache': 'NO-DB' }
        });
    }

    try {
        const settings = await env.DB.prepare(
            "SELECT favicon_url, logo_url, site_url FROM settings WHERE id = 1"
        ).first();

        const rawIcon = String((settings && (settings.favicon_url || settings.logo_url)) || '').trim();
        if (!rawIcon) {
            const nfRes = new Response(null, {
                status: 404,
                headers: { 'Cache-Control': `public, max-age=${MISS_TTL}`, 'X-Favicon-Cache': 'EMPTY' }
            });
            if (cache && !noCache && context.waitUntil) {
                context.waitUntil(cache.put(cacheKey, nfRes.clone()).catch(() => {}));
            }
            return nfRes;
        }

        // Serve base64 data URI logos directly if stored inline in D1
        if (rawIcon.startsWith('data:image/')) {
            const decoded = decodeDataUri(rawIcon);
            if (!decoded) {
                return new Response(null, {
                    status: 404,
                    headers: { 'Cache-Control': `public, max-age=${MISS_TTL}`, 'X-Favicon-Cache': 'BAD-DATA' }
                });
            }
            const res = new Response(decoded.bytes, {
                status: 200,
                headers: buildHeaders(decoded.mime, EDGE_TTL, noCache ? 'BYPASS-DATA' : 'MISS-DATA', noCache, decoded.bytes.byteLength)
            });
            if (cache && !noCache && context.waitUntil) {
                context.waitUntil(cache.put(cacheKey, res.clone()).catch(() => {}));
            }
            return isHead ? new Response(null, { status: 200, headers: res.headers }) : res;
        }

        let rawOrigin = String((settings && settings.site_url) || env.SITE_URL || reqUrl.origin).trim().replace(/\/+$/, '');
        if (rawOrigin && !rawOrigin.startsWith('http://') && !rawOrigin.startsWith('https://')) {
            rawOrigin = 'https://' + rawOrigin;
        }

        let targetUrl = rawIcon;
        if (targetUrl.startsWith('//')) {
            targetUrl = 'https:' + targetUrl;
        } else if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
            targetUrl = rawOrigin + (targetUrl.startsWith('/') ? '' : '/') + targetUrl;
        }

        // Case-insensitive self-loop guard (handles /FAVICON.ICO and apex vs www host differences)
        try {
            const parsedTarget = new URL(targetUrl);
            const tHost = parsedTarget.hostname.toLowerCase().replace(/^www\./, '');
            const rHost = reqUrl.hostname.toLowerCase().replace(/^www\./, '');
            if (parsedTarget.pathname.toLowerCase() === '/favicon.ico' && tHost === rHost) {
                return new Response(null, {
                    status: 404,
                    headers: { 'Cache-Control': `public, max-age=${MISS_TTL}`, 'X-Favicon-Cache': 'LOOP-GUARD' }
                });
            }
        } catch (e) {
            return new Response(null, {
                status: 404,
                headers: { 'Cache-Control': `public, max-age=${MISS_TTL}`, 'X-Favicon-Cache': 'BAD-URL' }
            });
        }

        // Proxy the actual image bytes directly so Google's favicon crawler gets 200 OK
        // without extra redirect hops, and reject soft-404 HTML / 0-byte bodies so bad
        // responses are never cached as image/png.
        try {
            const upstream = await fetch(targetUrl, {
                headers: { 'Accept': 'image/*,*/*;q=0.8' }
            });
            if (upstream.ok) {
                const upstreamType = (upstream.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
                const isExplicitNonImage = upstreamType && !upstreamType.startsWith('image/') && upstreamType !== 'application/octet-stream';
                if (!isExplicitNonImage) {
                    const bodyBytes = await upstream.arrayBuffer();
                    if (bodyBytes.byteLength > 0) {
                        const contentType = upstreamType.startsWith('image/') ? upstreamType : inferImageMime(targetUrl);
                        const res = new Response(bodyBytes, {
                            status: 200,
                            headers: buildHeaders(contentType, EDGE_TTL, noCache ? 'BYPASS' : 'MISS', noCache, bodyBytes.byteLength)
                        });
                        if (cache && !noCache && context.waitUntil) {
                            context.waitUntil(cache.put(cacheKey, res.clone()).catch(() => {}));
                        }
                        return isHead ? new Response(null, { status: 200, headers: res.headers }) : res;
                    }
                }
            }
        } catch (e) {
            // Fall through to 302 redirect if direct fetch fails (e.g., hotlink/CORS quirk)
        }

        return new Response(null, {
            status: 302,
            headers: {
                'Location': targetUrl,
                'Cache-Control': noCache ? 'private, no-store, max-age=0' : `public, max-age=${MISS_TTL}`,
                'X-Favicon-Cache': 'REDIRECT'
            }
        });
    } catch (e) {
        return new Response(null, {
            status: 404,
            headers: { 'Cache-Control': `public, max-age=${MISS_TTL}`, 'X-Favicon-Cache': 'ERROR' }
        });
    }
}

export async function onRequestGet(context) {
    return handleFavicon(context, false);
}

export async function onRequestHead(context) {
    return handleFavicon(context, true);
}
