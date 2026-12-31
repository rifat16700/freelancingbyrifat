// functions/api/oauth/authorize.js
// Zero-D1 OAuth 2.1 PKCE consent page and authorization code redirect.
import { handleAuthorize } from '../../_lib/ai-agent/oauth.js';

export function onRequest(context) {
    return handleAuthorize(context.request, context.env);
}
