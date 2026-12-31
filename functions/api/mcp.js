// functions/api/mcp.js
// Thin Cloudflare Pages Functions adapter for the Streamable HTTP MCP endpoint (/api/mcp).
// Shares the exact same core registry and Zero-D1 auth as /api/agent/*.

import { handleMcpRequest } from '../_lib/ai-agent/router.js';

export async function onRequest(context) {
    return handleMcpRequest(context.request, context.env, {
        waitUntil: context.waitUntil.bind(context),
        runtime: 'cf-pages',
    });
}
