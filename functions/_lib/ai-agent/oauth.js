// functions/_lib/ai-agent/oauth.js
// Hardened stateless Zero-D1 OAuth 2.1 (RFC 9728 + RFC 8414 + PKCE) bridge for /api/mcp.
// Validates client_secret strictly against env.AGENT_API_KEY (0 D1 reads, zero extra env vars).
// Includes bounded body parsing (16 KB), fixed-length SHA-256 constant-time compares,
// strict redirect_uri matching, single-use authorization code jti tracking, and refresh client binding.

import { MAX_OAUTH_BODY_BYTES, SECURITY_HEADERS, readBoundedBodyText, timingSafeEqualHash } from './http-utils.js';

const OAUTH_CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const CODE_TTL_MS = 5 * 60 * 1000;          // 5 minutes for authorization code
const ACCESS_TTL_SEC = 30 * 24 * 60 * 60;   // 30 days for access token
const REFRESH_TTL_SEC = 90 * 24 * 60 * 60;  // 90 days for refresh token

const _memUsedCodes = new Set();

function jsonResp(data, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...OAUTH_CORS,
            ...SECURITY_HEADERS,
            'Cache-Control': 'no-store',
            'Pragma': 'no-cache',
            'Content-Type': 'application/json; charset=utf-8',
            ...extraHeaders,
        },
    });
}

function getEnvApiKeys(env) {
    return String((env && env.AGENT_API_KEY) || '')
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
}

function getSigningSecret(env) {
    const master = String((env && env.AGENT_MASTER_SECRET) || '').trim();
    if (master) return master;
    const keys = getEnvApiKeys(env);
    return keys[0] || '';
}

async function matchesClientSecret(secret, env) {
    const s = String(secret || '').trim();
    if (!s || s.length > 4096) return false;
    const keys = getEnvApiKeys(env);
    for (const candidate of keys) {
        if (await timingSafeEqualHash(s, candidate)) return true;
    }
    return false;
}

async function matchesClientId(clientId, env) {
    const expected = String((env && env.AGENT_OAUTH_CLIENT_ID) || '').trim();
    const got = String(clientId || '').trim();
    if (!got || got.length > 128) return false;
    if (!expected) return true;
    return timingSafeEqualHash(got, expected);
}

function bytesToBase64Url(bytes) {
    let bin = '';
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
    let std = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (std.length % 4) std += '=';
    const bin = atob(std);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

async function hmacSign(payloadObj, secret, prefix) {
    const payloadB64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
    const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
    return `${prefix}${payloadB64}.${bytesToBase64Url(sig)}`;
}

async function hmacVerify(token, secret, prefix) {
    try {
        if (!token || !secret || !String(token).startsWith(prefix)) return null;
        const body = String(token).slice(prefix.length);
        const parts = body.split('.');
        if (parts.length !== 2) return null;
        const [payloadB64, sigB64] = parts;
        if (!payloadB64 || !sigB64) return null;

        const key = await crypto.subtle.importKey(
            'raw',
            new TextEncoder().encode(secret),
            { name: 'HMAC', hash: 'SHA-256' },
            false,
            ['verify']
        );
        const valid = await crypto.subtle.verify(
            'HMAC',
            key,
            base64UrlToBytes(sigB64),
            new TextEncoder().encode(payloadB64)
        );
        if (!valid) return null;
        const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64)));
        if (payload.exp !== undefined && payload.exp !== null) {
            const expNum = Number(payload.exp);
            if (!Number.isFinite(expNum) || Date.now() > expNum) return { expired: true };
        }
        return payload;
    } catch {
        return null;
    }
}

async function consumeCodeJti(jti) {
    if (!jti) return true;
    const safeJti = String(jti).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
    if (cache) {
        try {
            const req = new Request(`https://agent-oauth-used.internal/v1/${safeJti}`);
            const hit = await cache.match(req);
            if (hit) return false;
            await cache.put(req, new Response('1', { headers: { 'Cache-Control': 'public, max-age=360' } }));
            return true;
        } catch {
            // Fall through to in-memory set.
        }
    }
    if (_memUsedCodes.has(safeJti)) return false;
    _memUsedCodes.add(safeJti);
    if (_memUsedCodes.size > 500) {
        const first = _memUsedCodes.values().next().value;
        _memUsedCodes.delete(first);
    }
    return true;
}

async function verifyPkce(codeVerifier, codeChallenge, method = 'S256') {
    if (!codeChallenge) return true;
    if (!codeVerifier) return false;
    const m = String(method || 'S256').toUpperCase();
    if (m === 'PLAIN') {
        return timingSafeEqualHash(codeVerifier, codeChallenge);
    }
    if (m === 'S256') {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(codeVerifier)));
        return timingSafeEqualHash(bytesToBase64Url(digest), String(codeChallenge));
    }
    return false;
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isSafeRedirectUri(uri) {
    if (typeof uri !== 'string' || !uri || uri.length > 2048) return false;
    try {
        const u = new URL(uri);
        if (u.hash || u.username || u.password) return false;
        if (u.protocol === 'https:') return true;
        if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
        return false;
    } catch {
        return false;
    }
}

async function parseOAuthParams(request) {
    const bodyRes = await readBoundedBodyText(request, MAX_OAUTH_BODY_BYTES);
    if (!bodyRes.ok) return { ok: false, status: bodyRes.status, error: 'invalid_request', error_description: bodyRes.error };

    const ct = (request.headers.get('Content-Type') || '').toLowerCase();
    const params = new URLSearchParams();
    if (ct.includes('application/json')) {
        if (!bodyRes.text) return { ok: true, params };
        try {
            const parsed = JSON.parse(bodyRes.text);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return { ok: false, status: 400, error: 'invalid_request', error_description: 'JSON body must be an object.' };
            }
            for (const [k, v] of Object.entries(parsed)) {
                if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
                    params.set(k, String(v));
                }
            }
            return { ok: true, params };
        } catch {
            return { ok: false, status: 400, error: 'invalid_request', error_description: 'Invalid JSON body.' };
        }
    }
    return { ok: true, params: new URLSearchParams(bodyRes.text) };
}

export function oauthWwwAuthenticateHeader(origin) {
    const base = String(origin || '').replace(/\/+$/, '');
    return `Bearer realm="mcp", resource_metadata="${base}/.well-known/oauth-protected-resource"`;
}

export function handleProtectedResourceMetadata(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OAUTH_CORS });
    const origin = new URL(request.url).origin;
    return jsonResp({
        resource: `${origin}/api/mcp`,
        authorization_servers: [origin],
        bearer_methods_supported: ['header'],
        scopes_supported: ['store:manage'],
        resource_documentation: `${origin}/api/agent/openapi.json`,
    });
}

export function handleAuthServerMetadata(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OAUTH_CORS });
    const origin = new URL(request.url).origin;
    return jsonResp({
        issuer: origin,
        authorization_endpoint: `${origin}/api/oauth/authorize`,
        token_endpoint: `${origin}/api/oauth/token`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token', 'client_credentials'],
        token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
        code_challenge_methods_supported: ['S256', 'plain'],
        scopes_supported: ['store:manage'],
    });
}

export async function verifyOAuthAccessToken(token, env) {
    const secret = getSigningSecret(env);
    if (!secret) return { valid: false, reason: 'disabled' };
    const payload = await hmacVerify(token, secret, 'rx_oauth_');
    if (!payload) return { valid: false, reason: 'invalid' };
    if (payload.expired) return { valid: false, reason: 'expired' };
    if (payload.typ !== 'access') return { valid: false, reason: 'invalid' };
    const minVersion = parseInt((env && env.AGENT_MIN_TOKEN_VERSION) || '1', 10) || 1;
    const version = Number(payload.v ?? 1);
    if (!Number.isFinite(version) || version < minVersion) return { valid: false, reason: 'revoked' };
    return {
        valid: true,
        scopes: ['*'],
        exp: payload.exp || null,
        client_id: payload.cid || 'oauth-client',
    };
}

export async function handleAuthorize(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OAUTH_CORS });

    const secret = getSigningSecret(env);
    if (getEnvApiKeys(env).length === 0 || !secret) {
        return new Response('AI Agent Gateway is currently disabled.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS },
        });
    }

    if (request.method === 'GET') {
        const sp = new URL(request.url).searchParams;
        const clientId = (sp.get('client_id') || '').trim();
        const redirectUri = (sp.get('redirect_uri') || '').trim();
        const state = sp.get('state') || '';
        const responseType = sp.get('response_type') || 'code';
        const scope = (sp.get('scope') || 'store:manage').slice(0, 128);
        const codeChallenge = sp.get('code_challenge') || '';
        const codeChallengeMethod = (sp.get('code_challenge_method') || 'S256').toUpperCase();

        if (responseType !== 'code') return new Response('Unsupported response_type.', { status: 400 });
        // Google Gemini OAuth sends long encrypted state tokens (>512 chars).
        if (state.length > 8192 || codeChallenge.length > 512) return new Response('Parameter too long.', { status: 400 });
        if (codeChallenge && codeChallengeMethod !== 'S256' && codeChallengeMethod !== 'PLAIN') {
            return new Response('Unsupported code_challenge_method.', { status: 400 });
        }
        if (!isSafeRedirectUri(redirectUri)) return new Response('Invalid redirect_uri.', { status: 400 });
        if (!(await matchesClientId(clientId, env))) return new Response('Invalid client_id.', { status: 400 });

        let hostDisplay = redirectUri;
        try { hostDisplay = new URL(redirectUri).hostname; } catch {}

        const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>Approve Store MCP Connection</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#f1f5f9;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a}
    .card{width:100%;max-width:440px;background:#fff;border:2px solid #0f172a;border-radius:18px;padding:28px;box-shadow:0 12px 0 rgba(15,23,42,.1)}
    .badge{display:inline-block;padding:4px 10px;border-radius:99px;background:#ecfdf5;color:#059669;border:1.5px solid #059669;font-size:12px;font-weight:700;margin-bottom:12px}
    h1{margin:0 0 8px;font-size:22px;line-height:1.25}
    p{margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5}
    .meta{background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:12px;padding:12px 14px;font-size:13px;margin-bottom:20px}
    .meta div{display:flex;justify-content:space-between;gap:10px;padding:4px 0}
    .meta code{font-family:ui-monospace,Consolas,monospace;font-weight:700;color:#0f172a;word-break:break-all}
    button{width:100%;padding:13px 16px;border-radius:12px;border:2px solid #0f172a;background:#059669;color:#fff;font-size:15px;font-weight:800;cursor:pointer}
    button:hover{background:#047857}
    .note{margin-top:12px;font-size:12px;color:#64748b;text-align:center}
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Zero-D1 OAuth 2.1</div>
    <h1>Connect AI Assistant to Store MCP</h1>
    <p>Grant access to your store's MCP tools, built-in Skill, and prompts (<strong>delete operations are disabled</strong>).</p>
    <div class="meta">
      <div><span>Client ID</span><code>${escapeHtml(clientId)}</code></div>
      <div><span>Redirect Host</span><code>${escapeHtml(hostDisplay)}</code></div>
      <div><span>Scope</span><code>${escapeHtml(scope)}</code></div>
    </div>
    <form method="POST" action="/api/oauth/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(clientId)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(redirectUri)}" />
      <input type="hidden" name="state" value="${escapeHtml(state)}" />
      <input type="hidden" name="scope" value="${escapeHtml(scope)}" />
      <input type="hidden" name="code_challenge" value="${escapeHtml(codeChallenge)}" />
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(codeChallengeMethod)}" />
      <button type="submit">Approve Connection</button>
    </form>
    <div class="note">Token exchange still requires your secret Client Secret.</div>
  </div>
</body>
</html>`;
        return new Response(html, {
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
                'X-Frame-Options': 'DENY',
                'X-Content-Type-Options': 'nosniff',
                'Referrer-Policy': 'no-referrer',
                'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
            },
        });
    }

    if (request.method === 'POST') {
        const parsed = await parseOAuthParams(request);
        if (!parsed.ok) {
            return jsonResp({ error: parsed.error, error_description: parsed.error_description }, parsed.status);
        }
        const params = parsed.params;
        const clientId = (params.get('client_id') || '').trim();
        const redirectUri = (params.get('redirect_uri') || '').trim();
        const state = params.get('state') || '';
        const scope = (params.get('scope') || 'store:manage').slice(0, 128);
        const codeChallenge = params.get('code_challenge') || '';
        const codeChallengeMethod = (params.get('code_challenge_method') || 'S256').toUpperCase();

        if (!isSafeRedirectUri(redirectUri) || !(await matchesClientId(clientId, env))) {
            return jsonResp({ error: 'invalid_request', error_description: 'Invalid client_id or redirect_uri.' }, 400);
        }
        // Google Gemini OAuth sends long encrypted state tokens (>512 chars).
        if (state.length > 8192 || codeChallenge.length > 512) {
            return jsonResp({ error: 'invalid_request', error_description: 'Parameter length exceeded.' }, 400);
        }
        if (codeChallenge && codeChallengeMethod !== 'S256' && codeChallengeMethod !== 'PLAIN') {
            return jsonResp({ error: 'invalid_request', error_description: 'Unsupported code_challenge_method.' }, 400);
        }

        const jti = typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

        const code = await hmacSign(
            {
                typ: 'code',
                jti,
                cid: clientId,
                ru: redirectUri,
                sc: scope,
                cc: codeChallenge,
                ccm: codeChallengeMethod,
                exp: Date.now() + CODE_TTL_MS,
            },
            secret,
            'rx_code_'
        );

        const target = new URL(redirectUri);
        target.searchParams.set('code', code);
        if (state) target.searchParams.set('state', state);
        return Response.redirect(target.toString(), 302);
    }

    return jsonResp({ error: 'invalid_request', error_description: 'Method not allowed.' }, 405);
}

export async function handleToken(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OAUTH_CORS });
    if (request.method !== 'POST') {
        return jsonResp({ error: 'invalid_request', error_description: 'Use HTTP POST.' }, 405);
    }

    const secret = getSigningSecret(env);
    if (getEnvApiKeys(env).length === 0 || !secret) {
        return jsonResp({ error: 'temporarily_unavailable', error_description: 'OAuth service is disabled.' }, 503);
    }

    const parsed = await parseOAuthParams(request);
    if (!parsed.ok) {
        return jsonResp({ error: parsed.error, error_description: parsed.error_description }, parsed.status);
    }
    const bodyParams = parsed.params;

    let clientId = (bodyParams.get('client_id') || '').trim();
    let clientSecret = bodyParams.get('client_secret') || '';

    const authHeader = request.headers.get('Authorization') || '';
    if (authHeader.toLowerCase().startsWith('basic ')) {
        try {
            const decoded = atob(authHeader.slice(6).trim());
            const sep = decoded.indexOf(':');
            if (sep !== -1) {
                if (!clientId) clientId = decodeURIComponent(decoded.slice(0, sep)).trim();
                if (!clientSecret) clientSecret = decodeURIComponent(decoded.slice(sep + 1));
            }
        } catch {
            return jsonResp({ error: 'invalid_client', error_description: 'Malformed client authentication header.' }, 401);
        }
    }

    if (!(await matchesClientId(clientId, env)) || !(await matchesClientSecret(clientSecret, env))) {
        return jsonResp({ error: 'invalid_client', error_description: 'Invalid client credentials.' }, 401);
    }

    const grantType = bodyParams.get('grant_type') || '';
    const minVersion = parseInt((env && env.AGENT_MIN_TOKEN_VERSION) || '1', 10) || 1;
    let scope = (bodyParams.get('scope') || 'store:manage').slice(0, 128);

    if (grantType === 'authorization_code') {
        const code = bodyParams.get('code') || '';
        const redirectUri = (bodyParams.get('redirect_uri') || '').trim();
        const codeVerifier = bodyParams.get('code_verifier') || '';

        const codePayload = await hmacVerify(code, secret, 'rx_code_');
        if (!codePayload || codePayload.expired || codePayload.typ !== 'code') {
            return jsonResp({ error: 'invalid_grant', error_description: 'Authorization code is invalid or expired.' }, 400);
        }
        if (!(await timingSafeEqualHash(codePayload.cid, clientId))) {
            return jsonResp({ error: 'invalid_grant', error_description: 'client_id mismatch.' }, 400);
        }
        if (codePayload.ru && redirectUri !== codePayload.ru) {
            return jsonResp({ error: 'invalid_grant', error_description: 'redirect_uri mismatch.' }, 400);
        }
        const pkceOk = await verifyPkce(codeVerifier, codePayload.cc, codePayload.ccm);
        if (!pkceOk) {
            return jsonResp({ error: 'invalid_grant', error_description: 'PKCE code_verifier check failed.' }, 400);
        }
        const fresh = await consumeCodeJti(codePayload.jti);
        if (!fresh) {
            return jsonResp({ error: 'invalid_grant', error_description: 'Authorization code has already been used.' }, 400);
        }
        scope = codePayload.sc || scope;
    } else if (grantType === 'refresh_token') {
        const rt = bodyParams.get('refresh_token') || '';
        const rtPayload = await hmacVerify(rt, secret, 'rx_ref_');
        if (!rtPayload || rtPayload.expired || rtPayload.typ !== 'refresh') {
            return jsonResp({ error: 'invalid_grant', error_description: 'Refresh token is invalid or expired.' }, 400);
        }
        if (!(await timingSafeEqualHash(rtPayload.cid, clientId))) {
            return jsonResp({ error: 'invalid_grant', error_description: 'client_id mismatch.' }, 400);
        }
        scope = rtPayload.sc || scope;
    } else if (grantType === 'client_credentials') {
        // Already authenticated via client_secret above.
    } else {
        return jsonResp({ error: 'unsupported_grant_type', error_description: 'Unsupported grant_type.' }, 400);
    }

    const accessToken = await hmacSign(
        { typ: 'access', v: minVersion, cid: clientId, sc: scope, exp: Date.now() + ACCESS_TTL_SEC * 1000 },
        secret,
        'rx_oauth_'
    );
    const refreshToken = await hmacSign(
        { typ: 'refresh', v: minVersion, cid: clientId, sc: scope, exp: Date.now() + REFRESH_TTL_SEC * 1000 },
        secret,
        'rx_ref_'
    );

    return jsonResp({
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: ACCESS_TTL_SEC,
        refresh_token: refreshToken,
        scope,
    });
}
