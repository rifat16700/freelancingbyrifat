// functions/.well-known/oauth-protected-resource/[[path]].js
// Supports path-suffixed RFC 9728 discovery (e.g. /.well-known/oauth-protected-resource/api/mcp).
import { handleProtectedResourceMetadata } from '../../_lib/ai-agent/oauth.js';

export function onRequest(context) {
    return handleProtectedResourceMetadata(context.request);
}
