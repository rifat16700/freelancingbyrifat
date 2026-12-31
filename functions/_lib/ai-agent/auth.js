// functions/_lib/ai-agent/auth.js
// Zero-D1 authentication and daily quota enforcement for the portable AI Agent & MCP Gateway.
// Why Zero-D1: invalid or unauthenticated requests must fail at the edge without touching D1.

import { verifyOAuthAccessToken } from './oauth.js';

export const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key, Mcp-Session-Id',
    'Access-Control-Expose-Headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Mcp-Session-Id',
};

const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
};

// Module-level fallback counter when running outside Cloudflare Workers Cache API (e.g. Node tests).
const _memQuota = new Map();

export function jsonResponse(data, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...CORS_HEADERS,
            ...NO_STORE_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            ...extraHeaders,
        },
    });
}

export function extractApiKey(request) {
    const auth = request.headers.get('Authorization') || '';
    if (auth.toLowerCase().startsWith('bearer ')) {
        return auth.slice(7).trim();
    }
    const headerKey = request.headers.get('X-API-Key') || request.headers.get('x-api-key') || '';
    return headerKey.trim();
}

// Constant-time string comparison to reduce timing side-channel leaks against AGENT_API_KEY.
export function timingSafeEqualStr(a, b) {
    const enc = new TextEncoder();
    const ba = enc.encode(String(a || ''));
    const bb = enc.encode(String(b || ''));
    if (ba.length !== bb.length) {
        let dummy = 0;
        for (let i = 0; i < Math.max(ba.length, bb.length); i++) {
            dummy |= (ba[i % (ba.length || 1)] || 0) ^ (bb[i % (bb.length || 1)] || 0);
        }
        return false && dummy === 0;
    }
    let diff = 0;
    for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
    return diff === 0;
}

function base64UrlToBytes(str) {
    let std = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (std.length % 4) std += '=';
    const bin = atob(std);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

async function verifySignedAgentToken(token, masterSecret, minVersion) {
    // Future-ready Worker format: rx_agts_<base64url(payload)>.<base64url(hmac)>
    // Allows expiring, scoped tokens with 0 D1 reads when AGENT_MASTER_SECRET is configured.
    try {
        const body = token.slice('rx_agts_'.length);
        const parts = body.split('.');
        if (parts.length !== 2) return null;
        const [payloadB64, sigB64] = parts;
        if (!payloadB64 || !sigB64) return null;

        const key = await crypto.subtle.importKey(
            'raw',
            new TextEncoder().encode(masterSecret),
            { name: 'HMAC', hash: 'SHA-256' },
            false,
            ['verify']
        );
        const sigBytes = base64UrlToBytes(sigB64);
        const ok = await crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(payloadB64));
        if (!ok) return null;

        const payloadJson = new TextDecoder().decode(base64UrlToBytes(payloadB64));
        const payload = JSON.parse(payloadJson);
        if (payload.exp && Date.now() > Number(payload.exp)) {
            return { expired: true };
        }
        const version = Number(payload.v || 1);
        if (version < minVersion) {
            return { revoked: true };
        }
        return {
            valid: true,
            scopes: Array.isArray(payload.scopes) && payload.scopes.length ? payload.scopes : ['*'],
            exp: payload.exp || null,
            label: payload.label || 'Signed Agent Token',
            daily_limit: payload.daily_limit ? Number(payload.daily_limit) : null,
        };
    } catch {
        return null;
    }
}

export function hasScope(auth, requiredScope) {
    if (!requiredScope) return true;
    const scopes = Array.isArray(auth?.scopes) ? auth.scopes : [];
    if (scopes.includes('*')) return true;
    if (scopes.includes(requiredScope)) return true;
    const [prefix] = requiredScope.split(':');
    return scopes.includes(`${prefix}:*`);
}

/**
 * Validates the incoming request's API key strictly against Cloudflare environment secrets.
 * Never queries D1 for authentication.
 */
export async function verifyAgentAuth(request, env) {
    const rawEnvKeys = String((env && env.AGENT_API_KEY) || '').trim();
    const envKeys = rawEnvKeys
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
    const masterSecret = String((env && env.AGENT_MASTER_SECRET) || '').trim();

    if (envKeys.length === 0 && !masterSecret) {
        return {
            ok: false,
            status: 503,
            code: 'GATEWAY_DISABLED',
            error: 'AI Agent Gateway is disabled. Generate a key in Admin → AI Agent & MCP and set AGENT_API_KEY in Cloudflare Environment Variables.',
        };
    }

    const token = extractApiKey(request);
    if (!token) {
        return {
            ok: false,
            status: 401,
            code: 'INVALID_TOKEN',
            error: 'Missing API key. Send Authorization: Bearer <API_KEY> or X-API-Key header.',
        };
    }

    for (const candidate of envKeys) {
        if (timingSafeEqualStr(token, candidate)) {
            return {
                ok: true,
                mode: 'env_key',
                scopes: ['*'],
                exp: null,
            };
        }
    }

    if (token.startsWith('rx_oauth_')) {
        const oauthRes = await verifyOAuthAccessToken(token, env);
        if (oauthRes.valid) {
            return {
                ok: true,
                mode: 'oauth_bearer',
                scopes: oauthRes.scopes,
                exp: oauthRes.exp,
                client_id: oauthRes.client_id,
            };
        }
        if (oauthRes.reason === 'expired') {
            return {
                ok: false,
                status: 401,
                code: 'TOKEN_EXPIRED',
                error: 'OAuth access token expired. Re-authorize your MCP connector.',
            };
        }
    }

    if (masterSecret && token.startsWith('rx_agts_')) {
        const minVersion = parseInt((env && env.AGENT_MIN_TOKEN_VERSION) || '1', 10) || 1;
        const verified = await verifySignedAgentToken(token, masterSecret, minVersion);
        if (verified?.expired) {
            return {
                ok: false,
                status: 401,
                code: 'TOKEN_EXPIRED',
                error: 'API token has expired. Generate a new token or switch to AGENT_API_KEY.',
            };
        }
        if (verified?.revoked) {
            return {
                ok: false,
                status: 401,
                code: 'TOKEN_REVOKED',
                error: 'API token version has been revoked.',
            };
        }
        if (verified?.valid) {
            return {
                ok: true,
                mode: 'signed_token',
                scopes: verified.scopes,
                exp: verified.exp,
                daily_limit: verified.daily_limit,
            };
        }
    }

    return {
        ok: false,
        status: 401,
        code: 'INVALID_TOKEN',
        error: 'Invalid API key. Check the key configured in AGENT_API_KEY.',
    };
}

/**
 * Enforces a hard UTC-day request cap (default 1000, clamped 1..5000) with 0 D1 calls.
 * Uses KV when AGENT_KV is bound (Standalone Worker), else Cloudflare Cache API + in-memory fallback.
 */
export async function checkDailyQuota(env, overrideLimit = null) {
    const rawLimit = overrideLimit || (env && env.AGENT_DAILY_LIMIT) || '1000';
    const parsed = parseInt(String(rawLimit), 10);
    const limit = Math.min(Math.max(Number.isFinite(parsed) && parsed > 0 ? parsed : 1000, 1), 5000);

    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const nextDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    const reset_at = nextDay.toISOString();
    const kvKey = `agent_quota:${day}`;

    let used = 0;

    if (env && env.AGENT_KV && typeof env.AGENT_KV.get === 'function') {
        try {
            const current = parseInt((await env.AGENT_KV.get(kvKey)) || '0', 10) || 0;
            if (current >= limit) {
                return { allowed: false, used: current, limit, remaining: 0, reset_at, store: 'kv' };
            }
            used = current + 1;
            await env.AGENT_KV.put(kvKey, String(used), { expirationTtl: 90000 });
            return { allowed: true, used, limit, remaining: Math.max(limit - used, 0), reset_at, store: 'kv' };
        } catch {
            // Fall through to Cache API / memory if KV temporarily errors.
        }
    }

    const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
    if (cache) {
        try {
            const req = new Request(`https://agent-quota.internal/v1/${day}`);
            const cached = await cache.match(req);
            const current = cached ? parseInt((await cached.text()) || '0', 10) || 0 : 0;
            if (current >= limit) {
                return { allowed: false, used: current, limit, remaining: 0, reset_at, store: 'edge_cache' };
            }
            used = current + 1;
            await cache.put(
                req,
                new Response(String(used), {
                    headers: { 'Cache-Control': 'public, max-age=86400', 'Content-Type': 'text/plain' },
                })
            );
            return { allowed: true, used, limit, remaining: Math.max(limit - used, 0), reset_at, store: 'edge_cache' };
        } catch {
            // Fall through to isolate memory counter.
        }
    }

    const current = _memQuota.get(day) || 0;
    if (current >= limit) {
        return { allowed: false, used: current, limit, remaining: 0, reset_at, store: 'memory' };
    }
    used = current + 1;
    _memQuota.set(day, used);
    // Keep only current UTC day key to prevent unbounded memory growth.
    for (const k of _memQuota.keys()) {
        if (k !== day) _memQuota.delete(k);
    }
    return { allowed: true, used, limit, remaining: Math.max(limit - used, 0), reset_at, store: 'memory' };
}

export function quotaHeaders(quota) {
    if (!quota) return {};
    return {
        'X-RateLimit-Limit': String(quota.limit),
        'X-RateLimit-Remaining': String(quota.remaining),
        'X-RateLimit-Reset': String(quota.reset_at),
    };
}
