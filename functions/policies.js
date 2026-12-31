import { applyEdgeCacheHeaders, buildDynamicIconTags, escapeAttr } from './_lib/brand.js';

export async function onRequestGet(context) {
    const { request, env } = context;
    let response;
    try {
        const pageRequest = new Request(new URL('/policies', request.url), request);
        response = await env.ASSETS.fetch(pageRequest);
        if (!env.DB) return response;

        const settings = await env.DB.prepare("SELECT store_name, logo_url, favicon_url, site_url FROM settings WHERE id = 1").first();
        const storeName = settings?.store_name || "Store";
        let rawOrigin = (settings?.site_url || env.SITE_URL || new URL(request.url).origin).trim().replace(/\/+$/, '');
        if (rawOrigin && !rawOrigin.startsWith('http://') && !rawOrigin.startsWith('https://')) rawOrigin = 'https://' + rawOrigin;
        const canonicalUrl = `${rawOrigin}/policies`;
        let favUrl = String(settings?.favicon_url || settings?.logo_url || '').trim();
        if (!favUrl || /^data:|^blob:/i.test(favUrl)) {
            favUrl = '';
        } else if (!favUrl.startsWith('http')) {
            favUrl = favUrl.startsWith('//') ? ('https:' + favUrl) : (rawOrigin + (favUrl.startsWith('/') ? '' : '/') + favUrl);
        }
        const iconTags = buildDynamicIconTags(favUrl || `${rawOrigin}/favicon.ico`);

        const transformed = new HTMLRewriter()
            .on('title', { element(e) { e.setInnerContent(`Policies & Terms — ${storeName}`); } })
            .on('link[rel="canonical"]', { element(e) { e.remove(); } })
            .on('link[rel~="icon"]', { element(e) { e.remove(); } })
            .on('link[rel="apple-touch-icon"]', { element(e) { e.remove(); } })
            .on('a[href]', {
                element(e) {
                    const href = e.getAttribute('href');
                    if (!href) return;
                    if (href === 'index.html' || href === '/index.html') e.setAttribute('href', '/');
                    else if (href.startsWith('shop.html')) e.setAttribute('href', '/shop' + href.slice('shop.html'.length));
                    else if (href === 'policies.html' || href === '/policies.html') e.setAttribute('href', '/policies');
                    else if (href === 'team.html' || href === '/team.html') e.setAttribute('href', '/team');
                    else if (href === 'track.html' || href === '/track.html') e.setAttribute('href', '/track');
                }
            })
            .on('head', {
                element(e) {
                    e.append(`\n    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${escapeAttr(canonicalUrl)}">
${iconTags}\n`, { html: true });
                }
            })
            .transform(response);
        const headers = new Headers(transformed.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        applyEdgeCacheHeaders(headers, request, 3600);
        return new Response(transformed.body, { status: transformed.status, headers });
    } catch (e) {
        return response || new Response('Internal Server Error', { status: 500 });
    }
}

