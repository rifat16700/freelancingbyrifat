// functions/api/agent/[[path]].js
// Thin Cloudflare Pages Functions adapter for the portable AI Agent REST API (/api/agent/*).
// All auth, quota, validation, and D1 logic lives in functions/_lib/ai-agent/.

import { handleAgentRequest } from '../../_lib/ai-agent/router.js';

export async function onRequest(context) {
    return handleAgentRequest(context.request, context.env, {
        waitUntil: context.waitUntil.bind(context),
        runtime: 'cf-pages',
    });
}
