import { resolveBrand, isReservedSlug, redirectDuplicateHostPath, serveNotFoundPage } from '../_lib/brand.js';
import { renderHomePage } from '../_lib/render-home.js';
import { renderShopPage } from '../_lib/render-shop.js';
import { renderProductPage } from '../_lib/render-product.js';
import { onRequestGet as handlePolicies } from '../policies.js';
import { onRequestGet as handleReturnPolicy } from '../return-policy.js';
import { onRequestGet as handleTeam } from '../team.js';
import { onRequestGet as handleTrack } from '../track.js';
import { onRequestGet as handleSitemap } from '../sitemap.xml.js';
import { onRequestGet as handleRobots } from '../robots.txt.js';
import { onRequestGet as handleFaviconGet, onRequestHead as handleFaviconHead } from '../favicon.ico.js';

export async function onRequest(context) {
    const { request, env, params } = context;
    const rawSlug = params?.brand || '';

    // 301 redirect duplicate-domain paths (e.g. /ranonex.shop/ -> /) before DB/slug checks
    const dupRedirect = redirectDuplicateHostPath(request, rawSlug, [], env);
    if (dupRedirect) return dupRedirect;

    // If it matches proxy data endpoints, transparently proxy to AlwaysData / Custom Proxy
    if (rawSlug === 'public-data' || rawSlug === 'checkout-data' || rawSlug === 'public-reviews') {
        try {
            let proxyBase = (env?.PROXY_API_URL || 'https://ranonex1.alwaysdata.net').trim().replace(/\/+$/, '');
            if (!proxyBase.startsWith('http://') && !proxyBase.startsWith('https://')) {
                proxyBase = 'https://' + proxyBase;
            }
            const u = new URL(request.url);
            const target = `${proxyBase}/${rawSlug}${u.search}`;
            const res = await fetch(target);
            const body = await res.text();
            return new Response(body, {
                status: res.status,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Access-Control-Allow-Origin': '*'
                    // Caching is controlled by Cloudflare Dashboard Cache Rules per domain
                }
            });
        } catch (err) {
            return new Response(JSON.stringify({ success: false, error: err.message, stack: err.stack }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    // CRITICAL SSR FIX: Cloudflare Pages matches single-segment routes (/product, /shop, etc.)
    // against [brand]/index.js before sibling functions. Delegate public GET/HEAD SEO routes
    // directly to their SSR handlers so main-site pages never fall back to static skeletons.
    const slugLower = String(rawSlug || '').toLowerCase();
    const isReadMethod = request.method === 'GET' || request.method === 'HEAD';
    if (isReadMethod) {
        if (slugLower === 'product') return renderProductPage(context, null);
        if (slugLower === 'shop') return renderShopPage(context, null);
        if (slugLower === 'policies') return handlePolicies(context);
        if (slugLower === 'return-policy') return handleReturnPolicy(context);
        if (slugLower === 'team') return handleTeam(context);
        if (slugLower === 'track') return handleTrack(context);
        if (slugLower === 'sitemap.xml') return handleSitemap(context);
        if (slugLower === 'robots.txt') return handleRobots(context);
        // Delegate /favicon.ico explicitly because Cloudflare Pages matches single-segment
        // routes against [brand]/index.js before sibling functions/favicon.ico.js.
        if (slugLower === 'favicon.ico') {
            return request.method === 'HEAD' ? handleFaviconHead(context) : handleFaviconGet(context);
        }
    }

    // If it matches a reserved route or static asset (e.g., /cart, /checkout, /login), fall through to static assets
    if (isReservedSlug(rawSlug)) {
        return context.next();
    }

    const { brand, redirectSlug } = await resolveBrand(env, rawSlug);

    if (redirectSlug) {
        const u = new URL(request.url);
        u.pathname = `/${redirectSlug}/`;
        return Response.redirect(u.toString(), 301);
    }

    if (!brand) {
        return serveNotFoundPage(context);
    }

    // Enforce trailing slash on brand home (/ranonexwatch -> /ranonexwatch/)
    const url = new URL(request.url);
    if (!url.pathname.endsWith('/')) {
        url.pathname = `/${brand.slug}/`;
        return Response.redirect(url.toString(), 301);
    }

    return renderHomePage(context, brand);
}

