// ============================================================
// functions/api/r2-upload.js
// Cloudflare R2 Image Upload — Native Binding Version
//
// Required Setup in Cloudflare Pages:
// 1. Settings -> Functions -> Bindings -> R2 Bucket binding
// 2. Variable name: storage
// 3. R2 bucket: <your-bucket>
//
// Optional Env Variable:
// R2_PUBLIC_URL -> Custom domain (e.g., https://img.freelancingbyrifat.top)
// ============================================================

import { verifyAdminRequest } from './_auth-helper.js';

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
};

// Extract and validate an R2 object key strictly owned by this site's R2_PUBLIC_URL
function extractOwnedR2Key(rawUrl, env) {
    const publicBase = String(env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    if (!publicBase) return null;
    const clean = String(rawUrl || '').split('#')[0].split('?')[0].trim();
    if (!clean || !clean.startsWith(publicBase + '/')) return null;
    const rawRel = clean.slice(publicBase.length + 1);
    let decoded = '';
    try {
        decoded = decodeURIComponent(rawRel);
    } catch {
        return null;
    }
    const normalized = decoded.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..') || normalized.startsWith('/')) return null;
    return normalized;
}

export async function onRequestOptions() {
    return new Response(null, { status: 204, headers: CORS });
}

// GET /api/r2-upload?inspect_urls=... | ?inspect_url=... | ?proxy_url=...
// Lets authenticated Admin UI check which existing R2 photos still need WebP compression
// and stream raw owned R2 bytes with CORS headers for in-device <canvas> compression.
export async function onRequestGet(context) {
    const { request, env } = context;
    const adminUser = await verifyAdminRequest(request, env);
    if (!adminUser) {
        return new Response(JSON.stringify({ success: false, error: 'Unauthorized: Valid Admin session token required.' }), {
            status: 401,
            headers: { ...CORS, 'Content-Type': 'application/json' }
        });
    }
    if (!env.storage) {
        return new Response(JSON.stringify({ success: false, error: "R2 Binding 'storage' not found." }), {
            status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
    }
    if (!env.R2_PUBLIC_URL) {
        return new Response(JSON.stringify({ success: false, error: 'R2_PUBLIC_URL not configured.' }), {
            status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
    }

    const reqUrl = new URL(request.url);
    const proxyUrl = (reqUrl.searchParams.get('proxy_url') || '').trim();
    if (proxyUrl) {
        const key = extractOwnedR2Key(proxyUrl, env);
        if (key) {
            const obj = await env.storage.get(key);
            if (!obj) {
                return new Response(JSON.stringify({ success: false, error: 'Object not found in R2.' }), {
                    status: 404, headers: { ...CORS, 'Content-Type': 'application/json' }
                });
            }
            const contentType = (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream';
            return new Response(obj.body, {
                status: 200,
                headers: {
                    ...CORS,
                    'Content-Type': contentType,
                    'Cache-Control': 'no-store'
                }
            });
        }
        // Fallback for authenticated admin: allow proxying external HTTPS image URLs
        // (e.g., ImgBB or older R2 buckets) for 1-click WebP -> PNG favicon conversion.
        try {
            const extUrl = new URL(proxyUrl);
            const h = extUrl.hostname.toLowerCase();
            const isPrivate =
                h === 'localhost' ||
                h === '0.0.0.0' ||
                h === '[::1]' ||
                h.endsWith('.local') ||
                /^127\./.test(h) ||
                /^10\./.test(h) ||
                /^192\.168\./.test(h) ||
                /^169\.254\./.test(h) ||
                /^172\.(1[6-9]|2\d|3[0-1])\./.test(h);
            if (extUrl.protocol !== 'https:' || isPrivate) {
                return new Response(JSON.stringify({ success: false, error: 'Only public HTTPS image URLs can be proxied.' }), {
                    status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
                });
            }
            const extRes = await fetch(extUrl.toString(), { headers: { Accept: 'image/*' } });
            if (!extRes.ok) {
                return new Response(JSON.stringify({ success: false, error: `Upstream image returned ${extRes.status}` }), {
                    status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
                });
            }
            const extType = (extRes.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
            if (!extType.startsWith('image/')) {
                return new Response(JSON.stringify({ success: false, error: 'Remote URL did not return an image.' }), {
                    status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
                });
            }
            return new Response(extRes.body, {
                status: 200,
                headers: {
                    ...CORS,
                    'Content-Type': extType,
                    'Cache-Control': 'no-store'
                }
            });
        } catch (e) {
            return new Response(JSON.stringify({ success: false, error: 'Invalid or unreachable proxy_url.' }), {
                status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
            });
        }
    }

    const single = (reqUrl.searchParams.get('inspect_url') || '').trim();
    const multi = (reqUrl.searchParams.get('inspect_urls') || '').trim();
    const rawList = [];
    if (single) rawList.push(single);
    if (multi) {
        multi.split(',').forEach((u) => {
            const cleaned = u.trim();
            if (cleaned) rawList.push(cleaned);
        });
    }
    const uniqueUrls = Array.from(new Set(rawList)).slice(0, 30);
    if (!uniqueUrls.length) {
        return new Response(JSON.stringify({ success: false, error: 'Provide inspect_url, inspect_urls, or proxy_url.' }), {
            status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
    }

    const items = await Promise.all(uniqueUrls.map(async (u) => {
        const key = extractOwnedR2Key(u, env);
        if (!key) {
            return { url: u, owned: false, exists: false, key: '', size: 0, contentType: '', isWebp: false, needsCompression: false };
        }
        try {
            const head = await env.storage.head(key);
            if (!head) {
                return { url: u, owned: true, exists: false, key, size: 0, contentType: '', isWebp: false, needsCompression: false };
            }
            const size = Number(head.size || 0);
            const contentType = String((head.httpMetadata && head.httpMetadata.contentType) || '').toLowerCase();
            const isWebp = contentType.includes('image/webp');
            const isSkip = contentType.includes('svg') || contentType.includes('gif');
            const needsCompression = !isSkip && (!isWebp || size > 260 * 1024);
            return { url: u, owned: true, exists: true, key, size, contentType, isWebp, needsCompression };
        } catch {
            return { url: u, owned: true, exists: false, key, size: 0, contentType: '', isWebp: false, needsCompression: false };
        }
    }));

    return new Response(JSON.stringify({ success: true, items }), {
        status: 200,
        headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
}

export async function onRequestPost(context) {
    const { request, env } = context;

    if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS });
    }

    const adminUser = await verifyAdminRequest(request, env);
    if (!adminUser) {
        return new Response(JSON.stringify({ success: false, error: 'Unauthorized: Valid Admin session token required.' }), {
            status: 401,
            headers: { ...CORS, 'Content-Type': 'application/json' }
        });
    }

    // Check if the 'storage' binding exists
    if (!env.storage) {
        return new Response(JSON.stringify({
            success: false,
            error: `R2 Binding 'storage' পাওয়া যায়নি। Cloudflare Pages → Settings → Functions → Bindings এ গিয়ে R2 Bucket add করো এবং variable name দাও 'storage' ।`
        }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    try {
        const formData = await request.formData();
        const file = formData.get('file');

        if (!file || typeof file === 'string') {
            return new Response(JSON.stringify({ success: false, error: 'কোনো ফাইল পাওয়া যায়নি।' }), {
                status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
            });
        }

        // File type validation (images up to 5MB, 3D models up to 25MB)
        const allowedImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif'];
        const ext = (file.name || '').split('.').pop().toLowerCase() || '';
        const modelMimeMap = {
            glb: 'model/gltf-binary',
            gltf: 'model/gltf+json',
            usdz: 'model/vnd.usdz+zip',
            html: 'text/html; charset=utf-8'
        };
        const is3DModel = Boolean(modelMimeMap[ext]);
        const isImage = allowedImageTypes.includes(file.type);

        if (!isImage && !is3DModel) {
            return new Response(JSON.stringify({ success: false, error: `শুধু ছবি অথবা 3D ফাইল (.glb, .gltf, .usdz, .html) আপলোড করা যাবে। পাঠানো type: ${file.type || ext}` }), {
                status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
            });
        }

        const maxBytes = is3DModel ? (25 * 1024 * 1024) : (5 * 1024 * 1024);
        if (file.size > maxBytes) {
            return new Response(JSON.stringify({ success: false, error: `Max size ${is3DModel ? '25MB' : '5MB'}। আপনার ফাইল: ${(file.size / 1024 / 1024).toFixed(1)}MB` }), {
                status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
            });
        }

        // Optional same-URL atomic overwrite: replaces existing R2 object in-place & deletes old uncompressed bytes
        const overwriteUrl = String(formData.get('overwrite_url') || '').trim();
        const overwriteKeyParam = String(formData.get('overwrite_key') || '').trim();
        let overwritten = false;
        let key = '';

        if (overwriteUrl || overwriteKeyParam) {
            if (!env.R2_PUBLIC_URL) {
                return new Response(JSON.stringify({ success: false, error: 'R2_PUBLIC_URL not configured.' }), {
                    status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
                });
            }
            if (overwriteUrl) {
                key = extractOwnedR2Key(overwriteUrl, env) || '';
            } else {
                const norm = overwriteKeyParam.replace(/\\/g, '/').replace(/^\/+/, '');
                if (norm && !norm.includes('..') && !norm.startsWith('/')) key = norm;
            }
            if (!key) {
                return new Response(JSON.stringify({ success: false, error: 'Invalid overwrite_url/overwrite_key — must belong to this store R2 bucket.' }), {
                    status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
                });
            }
            overwritten = true;
        } else {
            const resolvedExt = is3DModel ? ext : (ext || 'jpg');
            const rawBase = (file.name || (is3DModel ? 'product-3d' : 'product-image')).replace(/\.[^.]+$/, '');
            const cleanSlug = rawBase.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 70) || 'item';
            const uniqueSuffix = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
            const folder = is3DModel ? 'models-3d' : 'products';
            key = `${folder}/${cleanSlug}-${uniqueSuffix}.${resolvedExt}`;
        }

        const resolvedContentType = is3DModel ? modelMimeMap[ext] : file.type;
        const arrayBuffer = await file.arrayBuffer();

        // Native Binding দিয়ে R2 তে আপলোড (overwrite হলে একই key-তে পুরোনো ফাইল অটো রিপ্লেস ও ডিলিট হয়)
        await env.storage.put(key, arrayBuffer, {
            httpMetadata: {
                contentType: resolvedContentType,
                cacheControl: 'public, max-age=31536000'
            }
        });

        // পাবলিক URL তৈরি
        if (!env.R2_PUBLIC_URL) {
            return new Response(JSON.stringify({
                success: false,
                error: "R2_PUBLIC_URL সেট করা নেই। Cloudflare Pages এর Settings -> Environment Variables এ গিয়ে 'R2_PUBLIC_URL' নামে ভেরিয়েবল অ্যাড করুন এবং সেখানে আপনার R2 বাকেটের Public URL (যেমন: https://pub-xxxx.r2.dev) দিন।"
            }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
        }

        const publicUrlBase = env.R2_PUBLIC_URL.replace(/\/$/, '');
        const imageUrl = `${publicUrlBase}/${key}`;

        return new Response(JSON.stringify({
            success: true,
            url: imageUrl,
            display_url: imageUrl,
            thumb: imageUrl,
            key,
            size: file.size,
            type: resolvedContentType,
            overwritten,
            via: 'r2',
            kind: is3DModel ? '3d' : 'image'
        }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });

    } catch (err) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
            status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
    }
}
