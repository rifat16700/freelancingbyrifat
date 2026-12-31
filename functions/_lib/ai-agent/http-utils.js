// functions/_lib/ai-agent/http-utils.js
// Zero-dependency shared HTTP, security, and constant-time comparison helpers.
// Kept separate from auth.js and oauth.js to prevent circular imports.

export const MAX_BODY_BYTES = 256 * 1024; // 256 KB cap for REST & MCP payloads
export const MAX_OAUTH_BODY_BYTES = 16 * 1024; // 16 KB cap for OAuth form payloads

export const SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
};

/**
 * Reads request body up to maxBytes to prevent unbounded memory consumption before parsing/auth.
 */
export async function readBoundedBodyText(request, maxBytes = MAX_BODY_BYTES) {
    const clHeader = request.headers.get('Content-Length');
    if (clHeader) {
        const cl = parseInt(clHeader, 10);
        if (Number.isFinite(cl) && cl > maxBytes) {
            return {
                ok: false,
                status: 413,
                code: 'PAYLOAD_TOO_LARGE',
                error: `Request body exceeds ${maxBytes} bytes.`,
            };
        }
    }
    if (!request.body) return { ok: true, text: '' };

    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    let text = '';
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxBytes) {
                await reader.cancel().catch(() => {});
                return {
                    ok: false,
                    status: 413,
                    code: 'PAYLOAD_TOO_LARGE',
                    error: `Request body exceeds ${maxBytes} bytes.`,
                };
            }
            text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
        return { ok: true, text };
    } catch {
        return { ok: false, status: 400, code: 'INVALID_BODY', error: 'Unable to read request body.' };
    }
}

/**
 * Constant-time equality using fixed 32-byte SHA-256 digests so string lengths never leak via timing.
 */
export async function timingSafeEqualHash(a, b) {
    const enc = new TextEncoder();
    const [da, db] = await Promise.all([
        crypto.subtle.digest('SHA-256', enc.encode(String(a ?? ''))),
        crypto.subtle.digest('SHA-256', enc.encode(String(b ?? ''))),
    ]);
    const ba = new Uint8Array(da);
    const bb = new Uint8Array(db);
    let diff = 0;
    for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
    return diff === 0;
}

/**
 * Strictly validates external media URLs (http/https only). Blocks javascript:, data:, vbscript:, file:, blob:, and protocol-relative //.
 */
export function isSafeHttpUrl(raw) {
    if (typeof raw !== 'string') return false;
    // Strip ASCII control chars browsers ignore during scheme sniffing (e.g. "java\tscript:").
    const cleaned = raw.replace(/[\u0000-\u001f\u007f]+/g, '').trim();
    if (!cleaned || cleaned.length > 2048) return false;
    if (/^(javascript|data|vbscript|file|blob):/i.test(cleaned)) return false;
    if (cleaned.startsWith('//')) return false;
    try {
        const u = new URL(cleaned);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
        if (u.username || u.password) return false;
        return true;
    } catch {
        return false;
    }
}

export function sanitizeCsvArray(raw, maxItems = 50) {
    if (!Array.isArray(raw)) return null;
    if (raw.length > maxItems) return null;
    return [...new Set(raw.map((v) => String(v ?? '').trim()).filter(Boolean))];
}
