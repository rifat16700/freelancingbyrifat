// Same-origin CORS proxy for 3D models (.glb, .gltf, .usdz)
// Prevents browser CORS blocks when *.r2.dev or external buckets lack Access-Control-Allow-Origin.

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
};

const MIME_MAP = {
    glb: 'model/gltf-binary',
    gltf: 'model/gltf+json',
    usdz: 'model/vnd.usdz+zip',
};

export async function onRequestOptions() {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context) {
    const { request, env } = context;
    try {
        const reqUrl = new URL(request.url);
        const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
        if (!rawTarget || !/^https:\/\//i.test(rawTarget)) {
            return new Response('Invalid 3D model URL', { status: 400, headers: CORS_HEADERS });
        }

        const parsedTarget = new URL(rawTarget);
        const match = parsedTarget.pathname.toLowerCase().match(/\.(glb|gltf|usdz)$/);
        if (!match) {
            return new Response('Unsupported 3D file extension', { status: 400, headers: CORS_HEADERS });
        }

        const ext = match[1];
        const contentType = MIME_MAP[ext] || 'application/octet-stream';
        const baseHeaders = {
            ...CORS_HEADERS,
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=31536000, immutable',
        };

        // Direct R2 binding read when URL belongs to this store's R2_PUBLIC_URL (zero extra network hop)
        const r2PublicBase = (env && env.R2_PUBLIC_URL) ? env.R2_PUBLIC_URL.trim().replace(/\/+$/, '') : '';
        if (env && env.storage && r2PublicBase && rawTarget.startsWith(r2PublicBase + '/')) {
            const key = decodeURIComponent(rawTarget.slice(r2PublicBase.length + 1).split('?')[0]);
            const obj = await env.storage.get(key);
            if (obj && obj.body) {
                return new Response(obj.body, {
                    status: 200,
                    headers: {
                        ...baseHeaders,
                        ...(obj.size ? { 'Content-Length': String(obj.size) } : {}),
                    },
                });
            }
        }

        const upstream = await fetch(rawTarget);
        if (!upstream.ok || !upstream.body) {
            return new Response('Failed to fetch 3D model', { status: upstream.status || 502, headers: CORS_HEADERS });
        }

        const cl = upstream.headers.get('content-length');
        return new Response(upstream.body, {
            status: 200,
            headers: {
                ...baseHeaders,
                ...(cl ? { 'Content-Length': cl } : {}),
            },
        });
    } catch (err) {
        return new Response('3D Proxy Error: ' + (err?.message || 'Unknown'), {
            status: 500,
            headers: CORS_HEADERS,
        });
    }
}
