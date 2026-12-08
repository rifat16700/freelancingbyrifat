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

export async function onRequestPost(context) {
    const { request, env } = context;

    const CORS = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
    };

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

        const resolvedExt = is3DModel ? ext : (ext || 'jpg');
        const resolvedContentType = is3DModel ? modelMimeMap[ext] : file.type;
        const rawBase = (file.name || (is3DModel ? 'product-3d' : 'product-image')).replace(/\.[^.]+$/, '');
        const cleanSlug = rawBase.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 70) || 'item';
        const uniqueSuffix = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        const folder = is3DModel ? 'models-3d' : 'products';
        const key = `${folder}/${cleanSlug}-${uniqueSuffix}.${resolvedExt}`;

        const arrayBuffer = await file.arrayBuffer();

        // Native Binding দিয়ে R2 তে আপলোড
        await env.storage.put(key, arrayBuffer, {
            httpMetadata: { contentType: resolvedContentType }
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
            via: 'r2',
            kind: is3DModel ? '3d' : 'image'
        }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });

    } catch (err) {
        return new Response(JSON.stringify({ success: false, error: err.message }), {
            status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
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
        },
    });
}
