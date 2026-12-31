// functions/.well-known/oauth-protected-resource.js
// RFC 9728 Protected Resource Metadata discovery for Google Gemini & ChatGPT MCP connectors.
import { handleProtectedResourceMetadata } from '../_lib/ai-agent/oauth.js';

export function onRequest(context) {
    return handleProtectedResourceMetadata(context.request);
}
