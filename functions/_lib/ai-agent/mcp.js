// functions/_lib/ai-agent/mcp.js
// Streamable HTTP MCP (Model Context Protocol) JSON-RPC 2.0 handler.
// Shares the exact same AGENT_TOOLS registry as the REST API so behavior never diverges.

import { CORS_HEADERS, hasScope, jsonResponse, quotaHeaders } from './auth.js';
import { AGENT_TOOLS, executeAgentTool, getAgentTool } from './tools.js';

function rpcOk(id, result, extraHeaders) {
    return jsonResponse({ jsonrpc: '2.0', id: id ?? null, result }, 200, extraHeaders);
}

function rpcErr(id, code, message, status = 200, extraHeaders) {
    return jsonResponse(
        { jsonrpc: '2.0', id: id ?? null, error: { code, message } },
        status,
        extraHeaders
    );
}

export async function handleMcpJsonRpc(request, env, ctx, auth, quota) {
    const qHeaders = quotaHeaders(quota);

    if (request.method !== 'POST') {
        return jsonResponse(
            { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Send MCP JSON-RPC 2.0 requests via HTTP POST.' },
            405,
            qHeaders
        );
    }

    let body;
    try {
        body = await request.json();
    } catch {
        return rpcErr(null, -32700, 'Parse error: invalid JSON body.', 400, qHeaders);
    }

    if (!body || typeof body !== 'object' || body.jsonrpc !== '2.0') {
        return rpcErr(body?.id ?? null, -32600, 'Invalid Request: expected jsonrpc "2.0".', 400, qHeaders);
    }

    const { id, method, params } = body;

    if (method === 'notifications/initialized') {
        return new Response(null, { status: 202, headers: { ...CORS_HEADERS, ...qHeaders } });
    }

    if (method === 'ping') {
        return rpcOk(id, {}, qHeaders);
    }

    if (method === 'initialize') {
        return rpcOk(
            id,
            {
                protocolVersion: '2024-11-05',
                capabilities: { tools: {} },
                serverInfo: {
                    name: 'store-ai-agent-gateway',
                    version: '1.0.0',
                },
            },
            qHeaders
        );
    }

    if (method === 'tools/list') {
        const visibleTools = AGENT_TOOLS.filter((t) => hasScope(auth, t.scope)).map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
        }));
        return rpcOk(id, { tools: visibleTools }, qHeaders);
    }

    if (method === 'tools/call') {
        const toolName = String(params?.name || '').trim();
        const toolArgs = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
        const tool = getAgentTool(toolName);
        if (!tool) {
            return rpcErr(id, -32602, `Unknown tool: ${toolName}`, 200, qHeaders);
        }
        if (!hasScope(auth, tool.scope)) {
            return rpcOk(
                id,
                {
                    content: [{ type: 'text', text: JSON.stringify({ ok: false, code: 'FORBIDDEN_SCOPE', error: `Missing scope "${tool.scope}".` }) }],
                    isError: true,
                },
                qHeaders
            );
        }

        const origin = new URL(request.url).origin;
        const result = await executeAgentTool(toolName, toolArgs, {
            env,
            origin,
            auth,
            quota,
            waitUntil: ctx?.waitUntil,
            runtime: ctx?.runtime || 'cf-pages',
        });

        return rpcOk(
            id,
            {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                isError: !result.ok,
            },
            qHeaders
        );
    }

    return rpcErr(id, -32601, `Method not found: ${method}`, 200, qHeaders);
}
