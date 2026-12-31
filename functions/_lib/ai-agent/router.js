// functions/_lib/ai-agent/router.js
// Unified hardened portable router for both REST (/api/agent/*) and MCP (/api/mcp).
// Enforces Zero-D1 auth, 256 KB body limits, per-minute burst limiting, and daily quota cap.

import {
    CORS_HEADERS,
    checkBurstRateLimit,
    checkDailyQuota,
    hasScope,
    jsonResponse,
    quotaHeaders,
    verifyAgentAuth,
} from './auth.js';
import { MAX_BODY_BYTES, readBoundedBodyText } from './http-utils.js';
import { executeAgentTool, getAgentTool } from './tools.js';
import { buildOpenApiSpec } from './openapi.js';
import { handleMcpJsonRpc, isLightweightMcpBody } from './mcp.js';
import { oauthWwwAuthenticateHeader } from './oauth.js';

function sanitizeErrorDetail(err) {
    const raw = String((err && err.message) || err || 'Unknown error');
    return raw
        .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
        .replace(/\b(rx_oauth_|rx_agts_|rx_|AIza)[A-Za-z0-9._-]+/g, '$1[REDACTED]')
        .slice(0, 240);
}

function handlePreflight() {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
}

function normalizeAgentSubpath(pathname) {
    let p = pathname.replace(/\/+$/, '') || '/';
    if (p === '/api/agent' || p.startsWith('/api/agent/')) p = p.slice('/api/agent'.length);
    else if (p === '/agent' || p.startsWith('/agent/')) p = p.slice('/agent'.length);
    return p || '/';
}

async function readJsonBody(request) {
    const raw = await readBoundedBodyText(request, MAX_BODY_BYTES);
    if (!raw.ok) return raw;
    if (!raw.text) return { ok: true, data: {} };
    try {
        const parsed = JSON.parse(raw.text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { ok: false, status: 400, code: 'INVALID_JSON', error: 'JSON body must be an object.' };
        }
        return { ok: true, data: parsed };
    } catch {
        return { ok: false, status: 400, code: 'INVALID_JSON', error: 'Invalid JSON body.' };
    }
}

function parseQueryBool(raw) {
    if (raw === 'true' || raw === '1') return true;
    if (raw === 'false' || raw === '0') return false;
    return undefined;
}

function safeDecodeSegment(seg) {
    try {
        return { ok: true, value: decodeURIComponent(seg) };
    } catch {
        return { ok: false };
    }
}

async function runToolResponse(toolName, args, ctx, qHeaders) {
    const tool = getAgentTool(toolName);
    if (!tool) return jsonResponse({ ok: false, code: 'UNKNOWN_TOOL', error: `Unknown tool "${toolName}".` }, 404, qHeaders);
    if (!hasScope(ctx.auth, tool.scope)) {
        return jsonResponse({ ok: false, code: 'FORBIDDEN_SCOPE', error: `Token lacks required scope "${tool.scope}".` }, 403, qHeaders);
    }
    const res = await executeAgentTool(toolName, args, ctx);
    return jsonResponse(res, res.status || (res.ok ? 200 : 400), qHeaders);
}

/**
 * Handles all REST requests under /api/agent/* (or /agent/* on a standalone Worker).
 */
export async function handleAgentRequest(request, env, ctx = {}) {
    if (request.method === 'OPTIONS') return handlePreflight();

    try {
        const url = new URL(request.url);
        const subpath = normalizeAgentSubpath(url.pathname);

        // Public OpenAPI 3.1 schema for ChatGPT Custom GPT Actions (0 secrets, 0 DB calls).
        if (request.method === 'GET' && subpath === '/openapi.json') {
            return jsonResponse(buildOpenApiSpec(url.origin), 200);
        }

        const auth = await verifyAgentAuth(request, env);
        if (!auth.ok) {
            return jsonResponse({ ok: false, code: auth.code, error: auth.error }, auth.status);
        }

        // Per-minute burst limiter runs BEFORE daily quota so bursts never burn KV write quota.
        const burstBucket = auth.client_id || auth.mode || 'global';
        const burst = await checkBurstRateLimit(env, burstBucket);
        if (!burst.allowed) {
            return jsonResponse(
                { ok: false, code: 'RATE_LIMITED', error: `Per-minute burst limit reached (${burst.used}/${burst.limit}/min) — NOT daily quota. Retry in ${burst.retry_after}s.`, rate_limit: burst },
                429,
                quotaHeaders(burst)
            );
        }

        const quota = await checkDailyQuota(env, auth.daily_limit || null);
        const qHeaders = quotaHeaders(quota);
        if (!quota.allowed) {
            return jsonResponse(
                { ok: false, code: 'DAILY_LIMIT_EXCEEDED', error: `Daily AI Agent quota reached (${quota.used}/${quota.limit}/day, remaining: 0). Resets at ${quota.reset_at}.`, quota },
                429,
                qHeaders
            );
        }

        const toolCtx = { env, origin: url.origin, auth, quota, waitUntil: ctx.waitUntil, runtime: ctx.runtime || 'cf-pages' };
        const method = request.method.toUpperCase();
        const sp = url.searchParams;

        if (method === 'GET' && (subpath === '/me' || subpath === '/')) {
            return runToolResponse('verify_connection', {}, toolCtx, qHeaders);
        }

        if (method === 'GET' && subpath === '/analytics') {
            return runToolResponse('get_store_analytics', {
                tz_offset_hours: sp.get('tz_offset_hours') ? parseInt(sp.get('tz_offset_hours'), 10) : undefined,
                top_categories_limit: sp.get('top_categories_limit') ? parseInt(sp.get('top_categories_limit'), 10) : undefined,
                brand_id: sp.get('brand_id') || undefined,
            }, toolCtx, qHeaders);
        }

        if (method === 'GET' && subpath === '/categories') {
            return runToolResponse('list_categories', {}, toolCtx, qHeaders);
        }

        if (method === 'GET' && subpath === '/products') {
            const args = {
                search: sp.get('search') || undefined,
                category_id: sp.get('category_id') || undefined,
                sort: sp.get('sort') || undefined,
                limit: sp.get('limit') ? parseInt(sp.get('limit'), 10) : undefined,
                offset: sp.get('offset') ? parseInt(sp.get('offset'), 10) : undefined,
            };
            const act = parseQueryBool(sp.get('is_active'));
            const feat = parseQueryBool(sp.get('is_featured'));
            if (act !== undefined) args.is_active = act;
            if (feat !== undefined) args.is_featured = feat;
            return runToolResponse('list_products', args, toolCtx, qHeaders);
        }

        if (method === 'POST' && subpath === '/products/sort') {
            const body = await readJsonBody(request);
            if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
            return runToolResponse('sort_products', body.data, toolCtx, qHeaders);
        }

        if (method === 'POST' && subpath === '/products/bulk') {
            const body = await readJsonBody(request);
            if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
            return runToolResponse('bulk_update_products', body.data, toolCtx, qHeaders);
        }

        if (method === 'POST' && subpath === '/products') {
            const body = await readJsonBody(request);
            if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
            return runToolResponse('create_product', body.data, toolCtx, qHeaders);
        }

        const productMatch = subpath.match(/^\/products\/([^/]+)$/);
        if (productMatch) {
            const dec = safeDecodeSegment(productMatch[1]);
            if (!dec.ok) return jsonResponse({ ok: false, code: 'INVALID_PATH', error: 'Malformed product ID encoding.' }, 400, qHeaders);
            if (method === 'GET') return runToolResponse('get_product', { id: dec.value }, toolCtx, qHeaders);
            if (method === 'PATCH' || method === 'PUT') {
                const body = await readJsonBody(request);
                if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
                return runToolResponse('update_product', { ...body.data, id: dec.value }, toolCtx, qHeaders);
            }
        }

        if (method === 'GET' && subpath === '/orders') {
            return runToolResponse('list_orders', {
                status: sp.get('status') || undefined,
                payment_status: sp.get('payment_status') || undefined,
                phone: sp.get('phone') || undefined,
                search: sp.get('search') || undefined,
                limit: sp.get('limit') ? parseInt(sp.get('limit'), 10) : undefined,
                offset: sp.get('offset') ? parseInt(sp.get('offset'), 10) : undefined,
            }, toolCtx, qHeaders);
        }

        const orderMatch = subpath.match(/^\/orders\/([^/]+)$/);
        if (orderMatch) {
            const dec = safeDecodeSegment(orderMatch[1]);
            if (!dec.ok) return jsonResponse({ ok: false, code: 'INVALID_PATH', error: 'Malformed order ID encoding.' }, 400, qHeaders);
            if (method === 'GET') return runToolResponse('get_order', { id: dec.value }, toolCtx, qHeaders);
            if (method === 'PATCH' || method === 'PUT') {
                const body = await readJsonBody(request);
                if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
                return runToolResponse('update_order', { ...body.data, id: dec.value }, toolCtx, qHeaders);
            }
        }

        if (method === 'GET' && subpath === '/promos') {
            const args = {
                search: sp.get('search') || undefined,
                type: sp.get('type') || undefined,
                limit: sp.get('limit') ? parseInt(sp.get('limit'), 10) : undefined,
                offset: sp.get('offset') ? parseInt(sp.get('offset'), 10) : undefined,
            };
            const act = parseQueryBool(sp.get('is_active'));
            const incExp = parseQueryBool(sp.get('include_expired'));
            if (act !== undefined) args.is_active = act;
            if (incExp !== undefined) args.include_expired = incExp;
            return runToolResponse('list_promos', args, toolCtx, qHeaders);
        }

        if (method === 'POST' && subpath === '/promos') {
            const body = await readJsonBody(request);
            if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
            return runToolResponse('upsert_promo', body.data, toolCtx, qHeaders);
        }

        const promoMatch = subpath.match(/^\/promos\/([^/]+)$/);
        if (promoMatch && (method === 'PATCH' || method === 'PUT')) {
            const dec = safeDecodeSegment(promoMatch[1]);
            if (!dec.ok) return jsonResponse({ ok: false, code: 'INVALID_PATH', error: 'Malformed promo ID encoding.' }, 400, qHeaders);
            const body = await readJsonBody(request);
            if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
            return runToolResponse('upsert_promo', { ...body.data, id: dec.value }, toolCtx, qHeaders);
        }

        if (method === 'GET' && subpath === '/reviews') {
            return runToolResponse('list_reviews', {
                status: sp.get('status') || undefined,
                product_id: sp.get('product_id') || undefined,
                rating: sp.get('rating') ? parseInt(sp.get('rating'), 10) : undefined,
                search: sp.get('search') || undefined,
                limit: sp.get('limit') ? parseInt(sp.get('limit'), 10) : undefined,
                offset: sp.get('offset') ? parseInt(sp.get('offset'), 10) : undefined,
            }, toolCtx, qHeaders);
        }

        const reviewMatch = subpath.match(/^\/reviews\/([^/]+)$/);
        if (reviewMatch && (method === 'PATCH' || method === 'PUT')) {
            const dec = safeDecodeSegment(reviewMatch[1]);
            if (!dec.ok) return jsonResponse({ ok: false, code: 'INVALID_PATH', error: 'Malformed review ID encoding.' }, 400, qHeaders);
            const body = await readJsonBody(request);
            if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
            return runToolResponse('moderate_review', { ...body.data, id: dec.value }, toolCtx, qHeaders);
        }

        if (subpath === '/seo' && (method === 'PATCH' || method === 'POST' || method === 'PUT')) {
            const body = await readJsonBody(request);
            if (!body.ok) return jsonResponse({ ok: false, code: body.code, error: body.error }, body.status, qHeaders);
            return runToolResponse('update_seo', body.data, toolCtx, qHeaders);
        }

        return jsonResponse({ ok: false, code: 'NOT_FOUND', error: `Route not found: ${method} ${subpath}` }, 404, qHeaders);
    } catch (e) {
        console.error('[ai-agent:router]', e?.message || e);
        return jsonResponse({
            ok: false,
            code: 'INTERNAL_ERROR',
            error: 'Internal server error.',
            error_detail: sanitizeErrorDetail(e),
            timestamp: new Date().toISOString(),
        }, 500);
    }
}

/**
 * Handles Streamable HTTP MCP requests at /api/mcp (or /mcp on a standalone Worker).
 */
export async function handleMcpRequest(request, env, ctx = {}) {
    if (request.method === 'OPTIONS') return handlePreflight();

    try {
        const url = new URL(request.url);
        const auth = await verifyAgentAuth(request, env);
        if (!auth.ok) {
            const extraHeaders = auth.status === 401 ? { 'WWW-Authenticate': oauthWwwAuthenticateHeader(url.origin) } : {};
            return jsonResponse({ ok: false, code: auth.code, error: auth.error }, auth.status, extraHeaders);
        }

        // Skip quota/burst increment on DELETE & GET (405 Allow fallback) so clients can always reconnect cleanly.
        if (request.method === 'DELETE' || request.method === 'GET') {
            return handleMcpJsonRpc(request, env, ctx, auth, null);
        }

        // Parse body once with 256 KB guard so lightweight initialize/ping/notifications don't burn daily quota.
        const raw = await readBoundedBodyText(request, MAX_BODY_BYTES);
        if (!raw.ok) {
            return jsonResponse({ ok: false, code: raw.code, error: raw.error }, raw.status);
        }

        let parsedBody;
        if (raw.text) {
            try {
                parsedBody = JSON.parse(raw.text);
            } catch {
                return jsonResponse(
                    { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON body.' } },
                    400
                );
            }
        } else {
            return jsonResponse(
                { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: empty request body.' } },
                400
            );
        }

        if (isLightweightMcpBody(parsedBody)) {
            return handleMcpJsonRpc(request, env, ctx, auth, null, parsedBody);
        }

        const burstBucket = auth.client_id || auth.mode || 'global';
        const burst = await checkBurstRateLimit(env, burstBucket);
        if (!burst.allowed) {
            const msg = `Per-minute burst limit reached (${burst.used}/${burst.limit}/min) — NOT daily quota. Retry in ${burst.retry_after}s.`;
            return jsonResponse(
                {
                    jsonrpc: '2.0',
                    id: (parsedBody && !Array.isArray(parsedBody) && 'id' in parsedBody) ? parsedBody.id : null,
                    error: { code: -32029, message: msg, data: { ok: false, status: 429, code: 'RATE_LIMITED', error: msg, rate_limit: burst } },
                },
                429,
                quotaHeaders(burst)
            );
        }

        const quota = await checkDailyQuota(env, auth.daily_limit || null);
        if (!quota.allowed) {
            const msg = `Daily AI Agent quota reached (${quota.used}/${quota.limit}/day, remaining: 0). Resets at ${quota.reset_at}.`;
            return jsonResponse(
                {
                    jsonrpc: '2.0',
                    id: (parsedBody && !Array.isArray(parsedBody) && 'id' in parsedBody) ? parsedBody.id : null,
                    error: { code: -32029, message: msg, data: { ok: false, status: 429, code: 'DAILY_LIMIT_EXCEEDED', error: msg, quota } },
                },
                429,
                quotaHeaders(quota)
            );
        }

        return handleMcpJsonRpc(request, env, ctx, auth, quota, parsedBody);
    } catch (e) {
        console.error('[ai-agent:mcp-router]', e?.message || e);
        const detail = sanitizeErrorDetail(e);
        return jsonResponse({
            jsonrpc: '2.0',
            id: null,
            error: {
                code: -32603,
                message: `Internal server error: ${detail}`,
                data: { ok: false, status: 500, code: 'INTERNAL_ERROR', error_detail: detail, timestamp: new Date().toISOString() },
            },
        }, 500);
    }
}
