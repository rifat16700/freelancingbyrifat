// worker/ai-gateway/index.js
// Standalone Cloudflare Worker adapter reusing the exact same portable core from functions/_lib/ai-agent/.
// Deploy this only when you want a standalone Worker entrypoint outside Pages Functions (no hardcoded quota limit).

import { handleAgentRequest, handleMcpRequest } from '../../functions/_lib/ai-agent/router.js';
import { jsonResponse } from '../../functions/_lib/ai-agent/auth.js';
import {
    handleAuthServerMetadata,
    handleAuthorize,
    handleProtectedResourceMetadata,
    handleToken,
} from '../../functions/_lib/ai-agent/oauth.js';

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        const path = url.pathname.replace(/\/+$/, '') || '/';
        const runtimeCtx = {
            waitUntil: ctx.waitUntil.bind(ctx),
            runtime: 'cf-worker',
        };

        if (path === '/.well-known/oauth-protected-resource' || path.startsWith('/.well-known/oauth-protected-resource/')) {
            return handleProtectedResourceMetadata(request);
        }
        if (path === '/.well-known/oauth-authorization-server') {
            return handleAuthServerMetadata(request);
        }
        if (path === '/api/oauth/authorize' || path === '/oauth/authorize') {
            return handleAuthorize(request, env);
        }
        if (path === '/api/oauth/token' || path === '/oauth/token') {
            return handleToken(request, env);
        }

        if (path === '/mcp' || path === '/api/mcp') {
            return handleMcpRequest(request, env, runtimeCtx);
        }

        if (path === '/agent' || path.startsWith('/agent/') || path === '/api/agent' || path.startsWith('/api/agent/')) {
            return handleAgentRequest(request, env, runtimeCtx);
        }

        return jsonResponse(
            {
                ok: true,
                service: 'store-ai-agent-gateway',
                runtime: 'cf-worker',
                endpoints: {
                    rest: `${url.origin}/agent/me`,
                    openapi: `${url.origin}/agent/openapi.json`,
                    mcp: `${url.origin}/mcp`,
                },
            },
            200
        );
    },
};
