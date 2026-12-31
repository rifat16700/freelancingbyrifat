// Same-origin Cloudflare Edge proxy for Fish Audio TTS (/api/fish-tts).
// Why: Bypasses regional ISP TCP timeouts/blocks and CORS issues when calling
// https://api.fish.audio/v1/tts directly from the browser. API keys are forwarded
// per request and never stored or logged on the server.

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, model',
};

const UPSTREAM_URL = 'https://api.fish.audio/v1/tts';

export async function onRequestOptions() {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
    const { request } = context;

    const auth = (request.headers.get('Authorization') || '').trim();
    if (!auth || !auth.toLowerCase().startsWith('bearer ')) {
        return new Response(
            JSON.stringify({ success: false, error: 'Missing Authorization Bearer API key.' }),
            {
                status: 401,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'no-store',
                },
            }
        );
    }

    const model = (request.headers.get('model') || 's3-pro-free').trim() || 's3-pro-free';
    const contentType = (request.headers.get('Content-Type') || 'application/json').trim();

    try {
        const body = await request.arrayBuffer();
        const upstream = await fetch(UPSTREAM_URL, {
            method: 'POST',
            headers: {
                'Authorization': auth,
                'Content-Type': contentType,
                'model': model,
            },
            body,
        });

        const resHeaders = new Headers(CORS_HEADERS);
        const upstreamType = upstream.headers.get('Content-Type');
        resHeaders.set('Content-Type', upstreamType || (upstream.ok ? 'audio/mpeg' : 'application/json; charset=utf-8'));
        resHeaders.set('Cache-Control', 'no-store');

        return new Response(upstream.body, {
            status: upstream.status,
            headers: resHeaders,
        });
    } catch (err) {
        const msg = String((err && err.message) || err || 'Upstream request failed')
            .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
            .slice(0, 240);
        return new Response(
            JSON.stringify({ success: false, error: `Fish Audio proxy error: ${msg}` }),
            {
                status: 502,
                headers: {
                    ...CORS_HEADERS,
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'no-store',
                },
            }
        );
    }
}
