// functions/_lib/ai-agent/oauth.js
// Stateless Zero-D1 OAuth 2.1 (RFC 9728 + RFC 8414 + PKCE) bridge for /api/mcp.
// Why: Google Gemini (gemini.google.com/customize/connectors) and strict MCP clients
// require standard OAuth 2.1 discovery + Client ID / Client Secret instead of raw Bearer keys.
// Security: validates client_secret strictly against env.AGENT_API_KEY (0 D1 reads, no extra env vars).

const OAUTH_CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const CODE_TTL_MS = 5 * 60 * 1000;          // 5 minutes for authorization code
const ACCESS_TTL_SEC = 30 * 24 * 60 * 60;   // 30 days for access token
const REFRESH_TTL_SEC = 90 * 24 * 60 * 60;  // 90 days for refresh token

function jsonResp(data, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...OAUTH_CORS,
            'Cache-Control': 'no-store',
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

function timingSafeEqual(a, b) {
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

function matchesClientSecret(secret, env) {
    const s = String(secret || '').trim();
    if (!s) return false;
    const keys = getEnvApiKeys(env);
    for (const candidate of keys) {
        if (timingSafeEqual(s, candidate)) return true;
    }
    return false;
}

function matchesClientId(clientId, env) {
    const expected = String((env && env.AGENT_OAUTH_CLIENT_ID) || '').trim();
    const got = String(clientId || '').trim();
    if (!got) return false;
    if (!expected) return true; // Accept any non-empty client_id (e.g. "store-mcp") when not restricted.
    return timingSafeEqual(got, expected);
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
        if (payload.exp && Date.now() > Number(payload.exp)) return { expired: true };
        return payload;
    } catch {
        return null;
    }
}

async function verifyPkce(codeVerifier, codeChallenge, method = 'S256') {
    if (!codeChallenge) return true;
    if (!codeVerifier) return false;
    const m = String(method || 'S256').toUpperCase();
    if (m === 'PLAIN') {
        return timingSafeEqual(codeVerifier, codeChallenge);
    }
    if (m === 'S256') {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(codeVerifier)));
        return timingSafeEqual(bytesToBase64Url(digest), String(codeChallenge));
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
    try {
        const u = new URL(String(uri || ''));
        if (u.protocol === 'https:') return true;
        if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
        return false;
    } catch {
        return false;
    }
}

/**
 * Standard WWW-Authenticate header returned on unauthenticated 401 responses from /api/mcp
 * so Gemini and strict MCP clients immediately discover /.well-known/oauth-protected-resource.
 */
export function oauthWwwAuthenticateHeader(origin) {
    const base = String(origin || '').replace(/\/+$/, '');
    return `Bearer realm="mcp", resource_metadata="${base}/.well-known/oauth-protected-resource"`;
}

/**
 * RFC 9728 — OAuth 2.0 Protected Resource Metadata
 */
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

/**
 * RFC 8414 — OAuth 2.0 Authorization Server Metadata
 */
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

/**
 * Verifies an OAuth Bearer access token minted by handleToken() purely in RAM (0 D1 reads).
 */
export async function verifyOAuthAccessToken(token, env) {
    const secret = getSigningSecret(env);
    if (!secret) return { valid: false, reason: 'disabled' };
    const payload = await hmacVerify(token, secret, 'rx_oauth_');
    if (!payload) return { valid: false, reason: 'invalid' };
    if (payload.expired) return { valid: false, reason: 'expired' };
    if (payload.typ !== 'access') return { valid: false, reason: 'invalid' };
    return {
        valid: true,
        scopes: ['*'],
        exp: payload.exp || null,
        client_id: payload.cid || 'oauth-client',
    };
}

/**
 * GET/POST /api/oauth/authorize — PKCE consent page & stateless HMAC code redirect.
 * Does NOT leak AGENT_API_KEY; real security is enforced during /api/oauth/token secret exchange.
 */
export async function handleAuthorize(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OAUTH_CORS });

    const secret = getSigningSecret(env);
    if (!secret) {
        return new Response('AI Agent Gateway is disabled. Set AGENT_API_KEY in Cloudflare Environment Variables.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
    }

    if (request.method === 'GET') {
        const sp = new URL(request.url).searchParams;
        const clientId = sp.get('client_id') || '';
        const redirectUri = sp.get('redirect_uri') || '';
        const state = sp.get('state') || '';
        const responseType = sp.get('response_type') || 'code';
        const scope = sp.get('scope') || 'store:manage';
        const codeChallenge = sp.get('code_challenge') || '';
        const codeChallengeMethod = sp.get('code_challenge_method') || 'S256';

        if (responseType !== 'code') {
            return new Response('Unsupported response_type (expected "code").', { status: 400 });
        }
        if (!redirectUri || !isSafeRedirectUri(redirectUri)) {
            return new Response('Invalid or missing HTTPS redirect_uri.', { status: 400 });
        }
        if (!matchesClientId(clientId, env)) {
            return new Response('Invalid or missing client_id.', { status: 400 });
        }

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
    <p>This app is requesting permission to connect to your store's AI Agent Gateway (products, orders, sorting &amp; SEO — <strong>delete is disabled</strong>).</p>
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
    <div class="note">Access token exchange requires your secret AGENT_API_KEY as Client Secret.</div>
  </div>
</body>
</html>`;
        return new Response(html, {
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
                'X-Frame-Options': 'DENY',
            },
        });
    }

    if (request.method === 'POST') {
        let params;
        const ct = (request.headers.get('Content-Type') || '').toLowerCase();
        if (ct.includes('application/json')) {
            const json = await request.json().catch(() => ({}));
            params = new URLSearchParams(json);
        } else {
            const text = await request.text();
            params = new URLSearchParams(text);
        }

        const clientId = params.get('client_id') || '';
        const redirectUri = params.get('redirect_uri') || '';
        const state = params.get('state') || '';
        const scope = params.get('scope') || 'store:manage';
        const codeChallenge = params.get('code_challenge') || '';
        const codeChallengeMethod = params.get('code_challenge_method') || 'S256';

        if (!redirectUri || !isSafeRedirectUri(redirectUri) || !matchesClientId(clientId, env)) {
            return jsonResp({ error: 'invalid_request', error_description: 'Invalid client_id or redirect_uri.' }, 400);
        }

        const code = await hmacSign(
            {
                typ: 'code',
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

/**
 * POST /api/oauth/token — Validates Client Secret === AGENT_API_KEY and issues stateless Bearer tokens.
 */
export async function handleToken(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OAUTH_CORS });
    if (request.method !== 'POST') {
        return jsonResp({ error: 'invalid_request', error_description: 'Use HTTP POST.' }, 405);
    }

    const secret = getSigningSecret(env);
    if (!secret) {
        return jsonResp({ error: 'temporarily_unavailable', error_description: 'AGENT_API_KEY not configured.' }, 503);
    }

    let bodyParams = new URLSearchParams();
    const ct = (request.headers.get('Content-Type') || '').toLowerCase();
    if (ct.includes('application/json')) {
        const json = await request.json().catch(() => ({}));
        for (const [k, v] of Object.entries(json || {})) {
            if (v !== undefined && v !== null) bodyParams.set(k, String(v));
        }
    } else {
        bodyParams = new URLSearchParams(await request.text());
    }

    let clientId = bodyParams.get('client_id') || '';
    let clientSecret = bodyParams.get('client_secret') || '';

    // Support HTTP Basic authentication (client_secret_basic) used by Google Gemini & OpenAI.
    const authHeader = request.headers.get('Authorization') || '';
    if (authHeader.toLowerCase().startsWith('basic ')) {
        try {
            const decoded = atob(authHeader.slice(6).trim());
            const sep = decoded.indexOf(':');
            if (sep !== -1) {
                if (!clientId) clientId = decodeURIComponent(decoded.slice(0, sep));
                if (!clientSecret) clientSecret = decodeURIComponent(decoded.slice(sep + 1));
            }
        } catch {
            // Fall through to invalid_client check.
        }
    }

    if (!matchesClientId(clientId, env) || !matchesClientSecret(clientSecret, env)) {
        return jsonResp(
            {
                error: 'invalid_client',
                error_description: 'Invalid client_id or client_secret (use your AGENT_API_KEY as Client Secret).',
            },
            401
        );
    }

    const grantType = bodyParams.get('grant_type') || '';
    const scope = bodyParams.get('scope') || 'store:manage';

    if (grantType === 'authorization_code') {
        const code = bodyParams.get('code') || '';
        const redirectUri = bodyParams.get('redirect_uri') || '';
        const codeVerifier = bodyParams.get('code_verifier') || '';

        const codePayload = await hmacVerify(code, secret, 'rx_code_');
        if (!codePayload || codePayload.expired || codePayload.typ !== 'code') {
            return jsonResp({ error: 'invalid_grant', error_description: 'Authorization code is invalid or expired.' }, 400);
        }
        if (codePayload.cid !== clientId) {
            return jsonResp({ error: 'invalid_grant', error_description: 'client_id mismatch.' }, 400);
        }
        if (redirectUri && codePayload.ru && redirectUri !== codePayload.ru) {
            return jsonResp({ error: 'invalid_grant', error_description: 'redirect_uri mismatch.' }, 400);
        }
        const pkceOk = await verifyPkce(codeVerifier, codePayload.cc, codePayload.ccm);
        if (!pkceOk) {
            return jsonResp({ error: 'invalid_grant', error_description: 'PKCE code_verifier check failed.' }, 400);
        }
    } else if (grantType === 'refresh_token') {
        const rt = bodyParams.get('refresh_token') || '';
        const rtPayload = await hmacVerify(rt, secret, 'rx_ref_');
        if (!rtPayload || rtPayload.expired || rtPayload.typ !== 'refresh') {
            return jsonResp({ error: 'invalid_grant', error_description: 'Refresh token is invalid or expired.' }, 400);
        }
    } else if (grantType === 'client_credentials') {
        // Secret already verified above against env.AGENT_API_KEY.
    } else {
        return jsonResp({ error: 'unsupported_grant_type', error_description: `Unsupported grant_type: ${grantType}` }, 400);
    }

    const accessToken = await hmacSign(
        { typ: 'access', cid: clientId, sc: scope, exp: Date.now() + ACCESS_TTL_SEC * 1000 },
        secret,
        'rx_oauth_'
    );
    const refreshToken = await hmacSign(
        { typ: 'refresh', cid: clientId, sc: scope, exp: Date.now() + REFRESH_TTL_SEC * 1000 },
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
