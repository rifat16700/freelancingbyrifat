// functions/_lib/ai-agent/auth.js
// Zero-D1 authentication helper for the AI Agent & MCP Gateway.
// Why Zero-D1: invalid or missing API keys are rejected at the edge before touching D1.
// Why no quota/rate limiter here: request caps are intentionally NOT enforced in Cloudflare
// Pages Functions or Workers — apply optional rate limiting only on an external hosting/proxy server.

import { SECURITY_HEADERS, timingSafeEqualHash } from './http-utils.js';
import { verifyOAuthAccessToken } from './oauth.js';

export const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key, Mcp-Session-Id, MCP-Protocol-Version, Accept, Last-Event-ID',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate',
};

const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
};

const MAX_TOKEN_LENGTH = 4096;

export function jsonResponse(data, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...CORS_HEADERS,
            ...NO_STORE_HEADERS,
            ...SECURITY_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            ...extraHeaders,
        },
    });
}

export function extractApiKey(request) {
    const auth = request.headers.get('Authorization') || '';
    let token = '';
    if (auth.toLowerCase().startsWith('bearer ')) {
        token = auth.slice(7).trim();
    } else {
        token = (request.headers.get('X-API-Key') || request.headers.get('x-api-key') || '').trim();
    }
    if (token.length > MAX_TOKEN_LENGTH) return '';
    return token;
}

export async function timingSafeEqualStr(a, b) {
    return timingSafeEqualHash(a, b);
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
        const ok = await crypto.subtle.verify('HMAC', key, base64UrlToBytes(sigB64), new TextEncoder().encode(payloadB64));
        if (!ok) return null;

        const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64)));
        if (payload.exp !== undefined && payload.exp !== null) {
            const expNum = Number(payload.exp);
            if (!Number.isFinite(expNum) || Date.now() > expNum) return { expired: true };
        }
        const version = Number(payload.v ?? 1);
        if (!Number.isFinite(version) || version < minVersion) {
            return { revoked: true };
        }
        // Fail closed: empty/invalid scopes do NOT escalate to wildcard ['*'].
        if (!Array.isArray(payload.scopes) || payload.scopes.length === 0) {
            return null;
        }
        return {
            valid: true,
            scopes: payload.scopes.filter((s) => typeof s === 'string' && s.trim()),
            exp: payload.exp || null,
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
 * Validates the incoming request's API key or OAuth Bearer token strictly against Cloudflare env secrets.
 * Never queries D1 for authentication.
 */
export async function verifyAgentAuth(request, env) {
    const rawEnvKeys = String((env && env.AGENT_API_KEY) || '').trim();
    const envKeys = rawEnvKeys.split(',').map((k) => k.trim()).filter(Boolean);
    const masterSecret = String((env && env.AGENT_MASTER_SECRET) || '').trim();

    if (envKeys.length === 0 && !masterSecret) {
        return {
            ok: false,
            status: 503,
            code: 'GATEWAY_DISABLED',
            error: 'AI Agent Gateway is currently disabled by server configuration.',
        };
    }

    const token = extractApiKey(request);
    if (!token) {
        return {
            ok: false,
            status: 401,
            code: 'INVALID_TOKEN',
            error: 'Missing or oversized API key. Provide Authorization: Bearer or X-API-Key header.',
        };
    }

    for (const candidate of envKeys) {
        if (await timingSafeEqualHash(token, candidate)) {
            return { ok: true, mode: 'env_key', scopes: ['*'], exp: null };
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
                error: 'Access token has expired. Please re-authorize the connector.',
            };
        }
    }

    if (masterSecret && token.startsWith('rx_agts_')) {
        const minVersion = parseInt((env && env.AGENT_MIN_TOKEN_VERSION) || '1', 10) || 1;
        const verified = await verifySignedAgentToken(token, masterSecret, minVersion);
        if (verified?.expired) {
            return { ok: false, status: 401, code: 'TOKEN_EXPIRED', error: 'API token has expired.' };
        }
        if (verified?.revoked) {
            return { ok: false, status: 401, code: 'TOKEN_REVOKED', error: 'API token has been revoked.' };
        }
        if (verified?.valid) {
            return {
                ok: true,
                mode: 'signed_token',
                scopes: verified.scopes,
                exp: verified.exp,
            };
        }
    }

    return {
        ok: false,
        status: 401,
        code: 'INVALID_TOKEN',
        error: 'Invalid API key.',
    };
}
