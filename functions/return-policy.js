export async function onRequestGet(context) {
    const { request, env } = context;
    let response;
    try {
        const pageRequest = new Request(new URL('/return-policy.html', request.url), request);
        response = await env.ASSETS.fetch(pageRequest);
        if (!env.DB) return response;

        const settings = await env.DB.prepare("SELECT store_name, site_url FROM settings WHERE id = 1").first();
        const storeName = settings?.store_name || "Store";
        let rawOrigin = (settings?.site_url || env.SITE_URL || new URL(request.url).origin).trim().replace(/\/+$/, '');
        if (rawOrigin && !rawOrigin.startsWith('http://') && !rawOrigin.startsWith('https://')) rawOrigin = 'https://' + rawOrigin;
        const canonicalUrl = `${rawOrigin}/return-policy`;

        const transformed = new HTMLRewriter()
            .on('title', { element(e) { e.setInnerContent(`Return & Exchange Policy — ${storeName}`); } })
            .on('head', {
                element(e) {
                    e.append(`\n    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${canonicalUrl}">\n`, { html: true });
                }
            })
            .transform(response);
        const headers = new Headers(transformed.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        return new Response(transformed.body, { status: transformed.status, headers });
    } catch (e) {
        return response || new Response('Internal Server Error', { status: 500 });
    }
}
