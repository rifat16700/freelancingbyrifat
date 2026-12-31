// functions/.well-known/oauth-authorization-server.js
// RFC 8414 Authorization Server Metadata discovery for Zero-D1 OAuth 2.1.
import { handleAuthServerMetadata } from '../_lib/ai-agent/oauth.js';

export function onRequest(context) {
    return handleAuthServerMetadata(context.request);
}
