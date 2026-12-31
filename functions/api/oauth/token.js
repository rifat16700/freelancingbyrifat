// functions/api/oauth/token.js
// Zero-D1 OAuth 2.1 token endpoint (validates client_secret === env.AGENT_API_KEY).
import { handleToken } from '../../_lib/ai-agent/oauth.js';

export function onRequest(context) {
    return handleToken(context.request, context.env);
}
