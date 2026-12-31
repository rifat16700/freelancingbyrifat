// functions/_lib/ai-agent/router.js
// Unified portable router for both REST (/api/agent/*) and MCP (/api/mcp).
// Platform adapters (Cloudflare Pages Functions, Standalone CF Worker) simply forward requests here.

import {
    CORS_HEADERS,
    checkDailyQuota,
    hasScope,
    jsonResponse,
    quotaHeaders,
    verifyAgentAuth,
} from './auth.js';
import { executeAgentTool, getAgentTool } from './tools.js';
import { buildOpenApiSpec } from './openapi.js';
import { handleMcpJsonRpc } from './mcp.js';
import { oauthWwwAuthenticateHeader } from './oauth.js';

function handlePreflight() {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
}

function normalizeAgentSubpath(pathname) {
    // Supports both Pages Functions (/api/agent/...) and Standalone Worker (/agent/... or /api/agent/...).
    let p = pathname.replace(/\/+$/, '') || '/';
    if (p.startsWith('/api/agent')) p = p.slice('/api/agent'.length);
    else if (p.startsWith('/agent')) p = p.slice('/agent'.length);
    return p || '/';
}

async function readJsonBody(request) {
    try {
        const text = await request.text();
        if (!text) return {};
        return JSON.parse(text);
    } catch {
        return null;
    }
}

async function runToolResponse(toolName, args, ctx, qHeaders) {
    const tool = getAgentTool(toolName);
    if (!tool) {
        return jsonResponse({ ok: false, code: 'UNKNOWN_TOOL', error: `Unknown tool "${toolName}".` }, 404, qHeaders);
    }
    if (!hasScope(ctx.auth, tool.scope)) {
        return jsonResponse(
            { ok: false, code: 'FORBIDDEN_SCOPE', error: `Token lacks required scope "${tool.scope}".` },
            403,
            qHeaders
        );
    }
    const res = await executeAgentTool(toolName, args, ctx);
    const status = res.status || (res.ok ? 200 : 400);
    return jsonResponse(res, status, qHeaders);
}

/**
 * Handles all REST requests under /api/agent/* (or /agent/* on a standalone Worker).
 */
export async function handleAgentRequest(request, env, ctx = {}) {
    if (request.method === 'OPTIONS') return handlePreflight();

    const url = new URL(request.url);
    const subpath = normalizeAgentSubpath(url.pathname);

    // Public schema endpoint for ChatGPT Custom GPT Actions — exposes no secrets and touches no DB.
    if (request.method === 'GET' && subpath === '/openapi.json') {
        return jsonResponse(buildOpenApiSpec(url.origin), 200);
    }

    // Zero-D1 authentication runs before any quota update or database call.
    const auth = await verifyAgentAuth(request, env);
    if (!auth.ok) {
        return jsonResponse(
            { ok: false, code: auth.code, error: auth.error },
            auth.status
        );
    }

    const quota = await checkDailyQuota(env, auth.daily_limit || null);
    const qHeaders = quotaHeaders(quota);
    if (!quota.allowed) {
        return jsonResponse(
            {
                ok: false,
                code: 'DAILY_LIMIT_EXCEEDED',
                error: `Daily AI Agent limit reached (${quota.limit} requests/day). Resets at ${quota.reset_at}.`,
                quota,
            },
            429,
            qHeaders
        );
    }

    const toolCtx = {
        env,
        origin: url.origin,
        auth,
        quota,
        waitUntil: ctx.waitUntil,
        runtime: ctx.runtime || 'cf-pages',
    };

    const method = request.method.toUpperCase();

    if (method === 'GET' && (subpath === '/me' || subpath === '/')) {
        return runToolResponse('verify_connection', {}, toolCtx, qHeaders);
    }

    if (method === 'GET' && subpath === '/categories') {
        return runToolResponse('list_categories', {}, toolCtx, qHeaders);
    }

    if (method === 'GET' && subpath === '/products') {
        const sp = url.searchParams;
        const args = {
            search: sp.get('search') || undefined,
            category_id: sp.get('category_id') || undefined,
            sort: sp.get('sort') || undefined,
            limit: sp.get('limit') ? parseInt(sp.get('limit'), 10) : undefined,
            offset: sp.get('offset') ? parseInt(sp.get('offset'), 10) : undefined,
        };
        if (sp.has('is_active')) args.is_active = sp.get('is_active') === 'true' || sp.get('is_active') === '1';
        if (sp.has('is_featured')) args.is_featured = sp.get('is_featured') === 'true' || sp.get('is_featured') === '1';
        return runToolResponse('list_products', args, toolCtx, qHeaders);
    }

    if (method === 'POST' && subpath === '/products/sort') {
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400, qHeaders);
        return runToolResponse('sort_products', body, toolCtx, qHeaders);
    }

    if (method === 'POST' && subpath === '/products') {
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400, qHeaders);
        return runToolResponse('create_product', body, toolCtx, qHeaders);
    }

    const productMatch = subpath.match(/^\/products\/([^/]+)$/);
    if (productMatch) {
        const id = decodeURIComponent(productMatch[1]);
        if (method === 'GET') {
            return runToolResponse('get_product', { id }, toolCtx, qHeaders);
        }
        if (method === 'PATCH' || method === 'PUT') {
            const body = await readJsonBody(request);
            if (!body) return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400, qHeaders);
            return runToolResponse('update_product', { ...body, id }, toolCtx, qHeaders);
        }
    }

    if (method === 'GET' && subpath === '/orders') {
        const sp = url.searchParams;
        const args = {
            status: sp.get('status') || undefined,
            payment_status: sp.get('payment_status') || undefined,
            phone: sp.get('phone') || undefined,
            search: sp.get('search') || undefined,
            limit: sp.get('limit') ? parseInt(sp.get('limit'), 10) : undefined,
            offset: sp.get('offset') ? parseInt(sp.get('offset'), 10) : undefined,
        };
        return runToolResponse('list_orders', args, toolCtx, qHeaders);
    }

    const orderMatch = subpath.match(/^\/orders\/([^/]+)$/);
    if (orderMatch && (method === 'PATCH' || method === 'PUT')) {
        const id = decodeURIComponent(orderMatch[1]);
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400, qHeaders);
        return runToolResponse('update_order', { ...body, id }, toolCtx, qHeaders);
    }

    if (subpath === '/seo' && (method === 'PATCH' || method === 'POST' || method === 'PUT')) {
        const body = await readJsonBody(request);
        if (!body) return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400, qHeaders);
        return runToolResponse('update_seo', body, toolCtx, qHeaders);
    }

    return jsonResponse(
        { ok: false, code: 'NOT_FOUND', error: `Route not found: ${method} ${subpath}` },
        404,
        qHeaders
    );
}

/**
 * Handles Streamable HTTP MCP requests at /api/mcp (or /mcp on a standalone Worker).
 */
export async function handleMcpRequest(request, env, ctx = {}) {
    if (request.method === 'OPTIONS') return handlePreflight();

    // Zero-D1 authentication runs before any quota or database access.
    const auth = await verifyAgentAuth(request, env);
    if (!auth.ok) {
        const extraHeaders =
            auth.status === 401
                ? { 'WWW-Authenticate': oauthWwwAuthenticateHeader(new URL(request.url).origin) }
                : {};
        return jsonResponse(
            { ok: false, code: auth.code, error: auth.error },
            auth.status,
            extraHeaders
        );
    }

    const quota = await checkDailyQuota(env, auth.daily_limit || null);
    if (!quota.allowed) {
        return jsonResponse(
            {
                ok: false,
                code: 'DAILY_LIMIT_EXCEEDED',
                error: `Daily AI Agent limit reached (${quota.limit} requests/day). Resets at ${quota.reset_at}.`,
                quota,
            },
            429,
            quotaHeaders(quota)
        );
    }

    return handleMcpJsonRpc(request, env, ctx, auth, quota);
}
