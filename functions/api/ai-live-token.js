/**
 * On-Demand Gemini Live WebSocket Token Endpoint (/api/ai-live-token)
 *
 * Why this exists:
 * - Reads GEMINI_LIVE_API_KEY (or fallback GEMINI_API_KEY) strictly from Cloudflare secret ENV at runtime
 *   (NEVER injected into build.js, HTML, or /api/public-data).
 * - Normal storefront visitors trigger ZERO calls to this Worker endpoint. It runs ONLY when a customer
 *   explicitly clicks the AI Assistant option inside the Floating Support Dock.
 * - Mints a short-lived single-use Ephemeral Token (30 min TTL) via Google's auth_tokens endpoint so
 *   the browser opens a direct WebSocket (BidiGenerateContent) to Gemini Live without proxying audio/video
 *   through Cloudflare Workers.
 */

const WS_EPHEMERAL = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";
const WS_KEY = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
const DEFAULT_LIVE_MODEL = "gemini-3.8-live";
const ALLOWED_LIVE_MODELS = new Set(["gemini-3.8-live", "gemini-4-live"]);

const JSON_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store, no-cache, must-revalidate"
};

export async function onRequestOptions() {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
}

async function handleLiveTokenRequest(context) {
    const { env, request } = context;
    // Unified Master AI key lookup: MASTER_AI_API_KEY takes precedence, then GEMINI_LIVE_API_KEY / GEMINI_API_KEY.
    const apiKey = String((env && (env.MASTER_AI_API_KEY || env.GEMINI_LIVE_API_KEY || env.GEMINI_API_KEY)) || "").trim();
    const urlObj = new URL(request.url);
    const reqModel = String(urlObj.searchParams.get("model") || "").trim();
    const envModel = String((env && env.GEMINI_LIVE_MODEL) || "").trim();
    // Enforce strict dual-model allowlist (gemini-3.8-live & gemini-4-live only).
    const model = ALLOWED_LIVE_MODELS.has(reqModel)
        ? reqModel
        : (ALLOWED_LIVE_MODELS.has(envModel) ? envModel : DEFAULT_LIVE_MODEL);

    if (!apiKey) {
        return new Response(JSON.stringify({
            success: false,
            error: "MASTER_AI_API_KEY / GEMINI_LIVE_API_KEY not configured",
            model
        }), { status: 200, headers: JSON_HEADERS });
    }

    // Attempt to mint a 30-minute single-use Ephemeral Token for client-side WebSocket security.
    const expireIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    try {
        const res = await fetch(
            "https://generativelanguage.googleapis.com/v1alpha/auth_tokens?key=" + encodeURIComponent(apiKey),
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    uses: 1,
                    expireTime: expireIso
                })
            }
        );

        if (res.ok) {
            const payload = await res.json().catch(() => null);
            const ephToken = payload && (payload.name || payload.token);
            if (ephToken) {
                return new Response(JSON.stringify({
                    success: true,
                    auth_type: "ephemeral",
                    token: ephToken,
                    model,
                    // Ephemeral auth tokens MUST connect to v1alpha BidiGenerateContentConstrained (v1beta returns 1008).
                    ws_url: WS_EPHEMERAL
                }), { status: 200, headers: JSON_HEADERS });
            }
        }
    } catch (e) {
        // Fall through cleanly if the ephemeral token API is unavailable for this key/tier.
    }

    // Fallback: let the browser connect directly to the Gemini Live WebSocket using the runtime secret key.
    return new Response(JSON.stringify({
        success: true,
        auth_type: "key",
        token: apiKey,
        model,
        ws_url: WS_KEY
    }), { status: 200, headers: JSON_HEADERS });
}

export async function onRequestGet(context) {
    return handleLiveTokenRequest(context);
}

export async function onRequestPost(context) {
    return handleLiveTokenRequest(context);
}
