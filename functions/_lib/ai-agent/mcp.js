// functions/_lib/ai-agent/mcp.js
// Streamable HTTP MCP (Model Context Protocol) JSON-RPC 2.0 handler (2025-06-18 / 2025-03-26 / 2024-11-05).
// ZERO-UPLOAD AUTO-SKILL: automatically delivers full SKILL.md rules, live store resources,
// and 4 built-in slash prompts on connect — no manual SKILL.md upload required!

import { CORS_HEADERS, hasScope, jsonResponse } from './auth.js';
import { MAX_BODY_BYTES, readBoundedBodyText } from './http-utils.js';
import { AGENT_TOOLS, executeAgentTool, getAgentTool } from './tools.js';

const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_BATCH_SIZE = 20;

export function buildMcpInstructions() {
    const names = AGENT_TOOLS.map((t) => t.name).join(', ');
    return [
        `Authoritative live storefront backend (${AGENT_TOOLS.length} tools: ${names}).`,
        'Reason over the tool titles, descriptions, annotations, and schemas to select and invoke the best matching tool directly for any natural-language store request (text or voice, in any language) covering catalog, pricing, discounts, stock, ordering, sales analytics, promos, reviews, SEO, or gateway status — even without an explicit @mention.',
        'Prefer read-only tools directly for lookups, analytics, and status checks; never claim the store is disconnected or inaccessible unless a real tool call returns an error.',
        'Pricing invariant: flash_sale_price is the DISCOUNT amount subtracted from base_price (not the final selling price; 0 clears discount).',
        'Media & Auto-SEO: use upload_image to upload product photos directly to R2 in WebP format with SEO filenames (max 5 MB). For product videos, do NOT upload binaries — ask the user to upload the video to YouTube and share the link for video_url. create_product automatically aligns omitted SEO fields (slug, seo_title, seo_description, seo_keywords) with store SEO settings.',
        'Efficiency: prefer sort_products (up to 100) and bulk_update_products (up to 50) over per-item loops, and omit gallery_images/variants/category_ids on partial update_product edits.',
        'Safety: zero-delete policy (hide products via is_active: false, reviews via is_approved: false). Confirm before update_order, disabling promos, or >5 bulk edits. Never request API keys in chat. Stop on 401/403/503.',
        'Exact error reporting (MANDATORY): Whenever ANY tool/API call fails, ALWAYS quote the exact HTTP status, code, error, error_detail, and tool name verbatim to the user. Never invent quota/limit errors.',
        'Resources: store://skill.md, store://overview, store://categories. Prompts: store_daily_brief, add_product_wizard, order_triage, seo_optimizer.',
    ].join(' ');
}

export function buildMasterSkillMarkdown(origin = '') {
    const endpointNote = origin
        ? `\n## Connection (Zero Chat Secrets)\n- MCP: \`${origin}/api/mcp\` | REST: \`${origin}/api/agent\` | OpenAPI: \`${origin}/api/agent/openapi.json\`\n- Auth: \`Authorization: Bearer <AGENT_API_KEY>\` (or \`X-API-Key\`) inside connector vault only.\n`
        : '';
    return `# Store Manager Master Skill (Always-Connected • ${AGENT_TOOLS.length} Tools)

## 1. Always-Connected Rule (EN / বাংলা / Banglish)
- This store MCP connector is **already connected** to the live store.
- Whenever the user asks about the store in **English, Bangla, or Banglish**, **call the matching MCP tool immediately** — even without an @mention.
- **NEVER claim** *"not connected"*, *"no access"*, or *"you didn't mention the connector"* unless an actual tool call returns an error.
- On *"connected?"* / *"কানেক্ট আছে?"*, call \`verify_connection\` and report the store name and active tools count.

## 2. Intent → Exact Tool Map
| User Says (BN / Banglish / EN) | Tool to Call |
|---|---|
| কানেক্ট আছে? / স্ট্যাটাস / status | \`verify_connection\` |
| আজকের সেল / বিক্রি কত / analytics / summary | \`get_store_analytics\` |
| ক্যাটাগরি দেখাও / categories | \`list_categories\` |
| প্রোডাক্ট খোঁজো / search / stock | \`list_products\` |
| একটা প্রোডাক্টের ডিটেইল / SKU / slug | \`get_product\` |
| নতুন প্রোডাক্ট অ্যাড / add product | \`list_categories\` → \`upload_image\` (if needed) → \`create_product\` |
| প্রোডাক্টের ছবি R2-তে আপলোড | \`upload_image\` (WebP + SEO filename) |
| দাম/ডিসকাউন্ট/নাম/হাইড এডিট | \`update_product\` (exact \`id\`) |
| একসাথে অনেক প্রোডাক্টের দাম/স্ট্যাটাস বদলাও | \`bulk_update_products\` (max 50, 1 call) |
| সর্ট করো / উপরে আনো / ফিচার্ড / reorder | \`sort_products\` (max 100, 1 call) |
| পেন্ডিং অর্ডার / অর্ডার তালিকা | \`list_orders\` |
| একটা অর্ডারের ডিটেইল / ফোন দিয়ে অর্ডার খুঁজো | \`get_order\` |
| অর্ডার কনফার্ম / শিপড / পেইড মার্ক | \`update_order\` (confirm first) |
| কুপন দেখাও / promo list | \`list_promos\` |
| কুপন বানাও / এডিট / অফ করো | \`upsert_promo\` |
| রিভিউ দেখাও / pending reviews | \`list_reviews\` |
| রিভিউ অ্যাপ্রুভ / হাইড করো | \`moderate_review\` (max 50, no delete) |
| SEO / slug / meta title-desc | \`update_seo\` (\`product\` or \`store\`) |

## 3. Exact Discount Math (\`flash_sale_price\`)
- **\`flash_sale_price\` = DISCOUNT amount subtracted from \`base_price\`**, NOT the final selling price.
- Formula: \`flash_sale_price = base_price - target_sale_price\`.
- Example: \`base_price: 2450\`, sell at \`1890\` → pass \`flash_sale_price: 560\` (**NOT \`1890\`**). Clear with \`0\`.

## 4. Safety Rules
1. **Batch over loops:** Use \`sort_products\` (≤100) and \`bulk_update_products\` (≤50).
2. **Partial edits only:** On \`update_product\`, omit \`gallery_images\`, \`variants\`, and \`category_ids\` unless replacing them (\`[]\` wipes data). \`get_product\` accepts \`id\`/\`slug\`/\`sku\`, while \`update_product\` needs exact \`id\`.
3. **Zero-delete policy:** Deletion is disabled. Hide products with \`is_active: false\`; hide reviews with \`is_approved: false\`.
4. **Confirm sensitive writes:** Ask before \`update_order\`, disabling promos, or >5 bulk edits.
5. **Zero chat secrets:** Never ask for API keys/tokens in chat.
6. **Stop on errors & quote verbatim:** Never retry \`401\`, \`403\`, or \`503\` in a loop. For ANY error, always show the user the exact \`status\`, \`code\`, \`error\`, \`error_detail\`, and \`tool\` verbatim.
7. **SEO limits & Video rule:** \`seo_title\` ≤ 60 chars, \`seo_description\` ≤ 155 chars, clean hyphenated lowercase \`slug\`. Never upload video files to R2 — ask the user to upload the video to YouTube and provide the link for \`video_url\`.
${endpointNote}`;
}

export const MCP_PROMPTS = [
    {
        name: 'store_daily_brief',
        title: 'Store Daily Brief',
        description: 'Get today & 7-day sales KPIs, pending orders, pending reviews, and top recommended actions.',
        arguments: [
            { name: 'language', description: 'Output language (Bangla, English, or Banglish)', required: false },
            { name: 'tz_offset_hours', description: 'Timezone offset from UTC (default 6 for Asia/Dhaka)', required: false },
        ],
        buildMessage(args = {}) {
            const lang = args.language || 'Bangla';
            const tz = args.tz_offset_hours ?? '6';
            return `Run a concise daily store briefing in ${lang}: 1) Call verify_connection (store name & active tools), 2) Call get_store_analytics (tz_offset_hours: ${tz}), 3) Call list_orders (status: "Pending", limit: 15), 4) Call list_reviews (status: "pending", limit: 10). Present KPIs clearly and recommend the top 3 next actions.`;
        },
    },
    {
        name: 'add_product_wizard',
        title: 'Add Product Wizard',
        description: 'Safely create a new product with verified category IDs, correct discount math, and SEO metadata.',
        arguments: [
            { name: 'name', description: 'Product name', required: true },
            { name: 'price', description: 'Regular base price in BDT', required: true },
            { name: 'sale_price', description: 'Optional final discounted selling price in BDT', required: false },
            { name: 'category_hint', description: 'Category name hint', required: false },
            { name: 'notes', description: 'Description, image URLs, or variants', required: false },
        ],
        buildMessage(args = {}) {
            return `Add a new product: name="${args.name}", base_price=${args.price}${args.sale_price ? `, final_sale_price=${args.sale_price}` : ''}${args.category_hint ? `, category="${args.category_hint}"` : ''}${args.notes ? `, notes="${args.notes}"` : ''}. First call list_categories to pick real category_ids. If photos are provided, optimize and upload them directly to R2 via upload_image (WebP + SEO filename). For videos, ask the user to upload to YouTube and share the link for video_url. Remember flash_sale_price = base_price - final_sale_price (discount amount, NOT final price). Draft clean seo_title (<=60 chars), seo_description (<=155 chars), slug, and tags aligned with store SEO (create_product also auto-fills omitted SEO), then call create_product and return the live product_url.`;
        },
    },
    {
        name: 'order_triage',
        title: 'Order Triage',
        description: 'Inspect pending/unpaid orders, group by urgency, and propose safe update_order actions before executing.',
        arguments: [
            { name: 'status', description: 'Order status filter (default Pending)', required: false },
            { name: 'limit', description: 'Max orders to review (default 20)', required: false },
        ],
        buildMessage(args = {}) {
            return `Call list_orders (status: "${args.status || 'Pending'}", limit: ${args.limit || 20}). Group orders by urgency (Paid/Advance Paid ready to confirm/ship, Unpaid needing verification, duplicate phone flags). Propose exact update_order payloads and WAIT for my confirmation before executing update_order.`;
        },
    },
    {
        name: 'seo_optimizer',
        title: 'SEO Optimizer',
        description: 'Optimize SEO title, meta description, keywords, and slug for a product or the main store.',
        arguments: [
            { name: 'target', description: '"product" or "store"', required: true },
            { name: 'product_id', description: 'Required when target is "product"', required: false },
            { name: 'focus_keyword', description: 'Optional target SEO keyword', required: false },
        ],
        buildMessage(args = {}) {
            const target = args.target === 'store' ? 'store' : 'product';
            if (target === 'store') {
                return `Read resource store://overview, draft crisp seo_title (<=60 chars), seo_description (<=155 chars), and seo_keywords${args.focus_keyword ? ` focusing on "${args.focus_keyword}"` : ''}, then call update_seo with target="store".`;
            }
            return `Fetch product "${args.product_id || ''}" via get_product, draft seo_title (<=60 chars), seo_description (<=155 chars), seo_keywords, and clean lowercase hyphenated slug${args.focus_keyword ? ` focusing on "${args.focus_keyword}"` : ''}, then call update_seo with target="product".`;
        },
    },
];

const MCP_RESOURCES = [
    {
        uri: 'store://skill.md',
        name: 'store-manager-skill',
        title: 'Store Manager Master Skill',
        description: 'Always-connected rules, Bangla/Banglish tool map, discount math, and safety rules (zero manual upload needed).',
        mimeType: 'text/markdown',
    },
    {
        uri: 'store://overview',
        name: 'store-overview',
        title: 'Live Store Overview',
        description: 'Live store settings, SEO, KPI snapshot, and active gateway policies.',
        mimeType: 'application/json',
    },
    {
        uri: 'store://categories',
        name: 'store-categories',
        title: 'Active Store Categories',
        description: 'Live list of active category IDs and names.',
        mimeType: 'application/json',
    },
];

function negotiateProtocol(requested) {
    const v = String(requested || '').trim();
    if (SUPPORTED_PROTOCOLS.includes(v)) return v;
    return SUPPORTED_PROTOCOLS[0]; // Prefer latest supported protocol (2025-06-18).
}

function sanitizeIncomingSessionId(raw) {
    const s = String(raw || '').trim();
    if (!s || s.length > 128) return '';
    return /^[a-zA-Z0-9._-]+$/.test(s) ? s : '';
}

function mintSessionId() {
    return typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `mcp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function readResourceByUri(uri, ctx) {
    if (uri === 'store://skill.md') {
        return {
            ok: true,
            contents: [{ uri, mimeType: 'text/markdown', text: buildMasterSkillMarkdown(ctx.origin) }],
        };
    }

    if (uri === 'store://categories') {
        if (!hasScope(ctx.auth, 'catalog:read')) {
            return { ok: false, code: -32001, message: 'Forbidden: missing scope "catalog:read".' };
        }
        const res = await executeAgentTool('list_categories', {}, ctx);
        return { ok: true, contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(res, null, 2) }] };
    }

    if (uri === 'store://overview') {
        if (!hasScope(ctx.auth, 'meta:read') && !hasScope(ctx.auth, 'catalog:read')) {
            return { ok: false, code: -32001, message: 'Forbidden: missing scope "meta:read" or "catalog:read".' };
        }
        let store = {};
        try {
            const s = await ctx.env.DB.prepare('SELECT store_name, currency, site_url, seo_title, seo_description, seo_keywords FROM settings WHERE id = 1').first();
            if (s) store = s;
        } catch {
            // Optional fallback when DB is unavailable in tests.
        }
        let analytics = null;
        if (hasScope(ctx.auth, 'orders:read') && ctx.env?.DB) {
            const a = await executeAgentTool('get_store_analytics', {}, ctx);
            if (a?.ok) analytics = a;
        }
        const payload = {
            ok: true,
            store,
            analytics,
            policies: {
                delete_disabled: true,
                flash_sale_price_is_discount: true,
                max_sort_batch: 100,
                max_bulk_update_batch: 50,
            },
            capabilities_summary: {
                tools_count: AGENT_TOOLS.length,
                prompts: MCP_PROMPTS.map((p) => p.name),
                resources: MCP_RESOURCES.map((r) => r.uri),
            },
            generated_at: new Date().toISOString(),
        };
        return { ok: true, contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(payload, null, 2) }] };
    }

    return { ok: false, code: -32002, message: `Resource not found: ${uri}` };
}

async function processSingleRpc(body, request, env, ctx, auth, quota) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || body.jsonrpc !== '2.0') {
        return {
            kind: 'json',
            payload: { jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32600, message: 'Invalid Request: expected jsonrpc "2.0" object.' } },
            status: 400,
        };
    }

    const { id, method, params } = body;
    const isNotification = typeof method === 'string' && (method.startsWith('notifications/') || !('id' in body));

    if (isNotification) {
        return { kind: 'accepted' };
    }

    if (method === 'ping') {
        return { kind: 'json', payload: { jsonrpc: '2.0', id: id ?? null, result: {} }, status: 200 };
    }

    if (method === 'initialize') {
        return {
            kind: 'json',
            mintSession: true,
            payload: {
                jsonrpc: '2.0',
                id: id ?? null,
                result: {
                    protocolVersion: negotiateProtocol(params?.protocolVersion),
                    capabilities: {
                        tools: { listChanged: false },
                        prompts: { listChanged: false },
                        resources: { subscribe: false, listChanged: false },
                    },
                    serverInfo: {
                        name: 'store-ai-agent-gateway',
                        title: 'Store AI Agent Gateway',
                        version: '1.3.0',
                    },
                    instructions: buildMcpInstructions(),
                },
            },
            status: 200,
        };
    }

    if (method === 'prompts/list') {
        return {
            kind: 'json',
            payload: {
                jsonrpc: '2.0',
                id: id ?? null,
                result: {
                    prompts: MCP_PROMPTS.map(({ name, title, description, arguments: args }) => ({
                        name,
                        title,
                        description,
                        arguments: args,
                    })),
                },
            },
            status: 200,
        };
    }

    if (method === 'prompts/get') {
        const promptName = String(params?.name || '').trim();
        const prompt = MCP_PROMPTS.find((p) => p.name === promptName);
        if (!prompt) {
            return {
                kind: 'json',
                payload: { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: `Unknown prompt: ${promptName}` } },
                status: 200,
            };
        }
        const promptArgs = params?.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
        for (const a of prompt.arguments) {
            if (a.required && (promptArgs[a.name] === undefined || String(promptArgs[a.name]).trim() === '')) {
                return {
                    kind: 'json',
                    payload: { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: `Missing required argument: ${a.name}` } },
                    status: 200,
                };
            }
        }
        return {
            kind: 'json',
            payload: {
                jsonrpc: '2.0',
                id: id ?? null,
                result: {
                    description: prompt.description,
                    messages: [{ role: 'user', content: { type: 'text', text: prompt.buildMessage(promptArgs) } }],
                },
            },
            status: 200,
        };
    }

    if (method === 'resources/list') {
        return { kind: 'json', payload: { jsonrpc: '2.0', id: id ?? null, result: { resources: MCP_RESOURCES } }, status: 200 };
    }

    if (method === 'resources/templates/list') {
        return { kind: 'json', payload: { jsonrpc: '2.0', id: id ?? null, result: { resourceTemplates: [] } }, status: 200 };
    }

    if (method === 'resources/read') {
        const uri = String(params?.uri || '').trim();
        const origin = new URL(request.url).origin;
        const r = await readResourceByUri(uri, { env, origin, auth, quota, waitUntil: ctx?.waitUntil, runtime: ctx?.runtime || 'cf-pages' });
        if (!r.ok) {
            return {
                kind: 'json',
                payload: { jsonrpc: '2.0', id: id ?? null, error: { code: r.code, message: r.message } },
                status: 200,
            };
        }
        return { kind: 'json', payload: { jsonrpc: '2.0', id: id ?? null, result: { contents: r.contents } }, status: 200 };
    }

    if (method === 'tools/list') {
        const visibleTools = AGENT_TOOLS.filter((t) => hasScope(auth, t.scope)).map((t) => ({
            name: t.name,
            ...(t.title ? { title: t.title } : {}),
            description: t.description,
            inputSchema: t.inputSchema,
            ...(t.annotations ? { annotations: t.annotations } : {}),
        }));
        return { kind: 'json', payload: { jsonrpc: '2.0', id: id ?? null, result: { tools: visibleTools } }, status: 200 };
    }

    if (method === 'tools/call') {
        const toolName = String(params?.name || '').trim();
        const toolArgs = params?.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
        const tool = getAgentTool(toolName);
        if (!tool) {
            return {
                kind: 'json',
                payload: { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: `Unknown tool: ${toolName}` } },
                status: 200,
            };
        }
        if (!hasScope(auth, tool.scope)) {
            return {
                kind: 'json',
                payload: {
                    jsonrpc: '2.0',
                    id: id ?? null,
                    result: {
                        content: [{ type: 'text', text: JSON.stringify({ ok: false, code: 'FORBIDDEN_SCOPE', error: `Missing scope "${tool.scope}".` }) }],
                        isError: true,
                    },
                },
                status: 200,
            };
        }

        const origin = new URL(request.url).origin;
        const result = await executeAgentTool(toolName, toolArgs, {
            env,
            origin,
            auth,
            quota,
            waitUntil: ctx?.waitUntil,
            runtime: ctx?.runtime || 'cf-pages',
        });

        return {
            kind: 'json',
            payload: {
                jsonrpc: '2.0',
                id: id ?? null,
                result: {
                    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                    isError: !result.ok,
                },
            },
            status: 200,
        };
    }

    return {
        kind: 'json',
        payload: { jsonrpc: '2.0', id: id ?? null, error: { code: -32601, message: `Method not found: ${method}` } },
        status: 200,
    };
}

/**
 * Checks if a parsed MCP body is strictly lightweight lifecycle/meta (so initialize/ping/notifications never burn daily quota).
 */
export function isLightweightMcpBody(body) {
    if (!body || typeof body !== 'object') return false;
    if (Array.isArray(body)) {
        return body.every((item) => isLightweightMcpBody(item));
    }
    const m = body.method;
    // Exempt lifecycle & discovery calls so connector reconnects never burn daily quota or burst limits.
    return (
        m === 'initialize' ||
        m === 'ping' ||
        m === 'tools/list' ||
        m === 'prompts/list' ||
        m === 'resources/list' ||
        m === 'resources/templates/list' ||
        (typeof m === 'string' && m.startsWith('notifications/'))
    );
}

export async function handleMcpJsonRpc(request, env, ctx, auth, quota, preParsedBody = undefined) {
    const incomingSid = sanitizeIncomingSessionId(request.headers.get('Mcp-Session-Id') || request.headers.get('mcp-session-id'));
    const extraHeaders = {
        ...(incomingSid ? { 'Mcp-Session-Id': incomingSid } : {}),
    };

    if (request.method === 'DELETE') {
        return new Response(null, { status: 204, headers: { ...CORS_HEADERS, ...extraHeaders } });
    }

    if (request.method !== 'POST') {
        return jsonResponse(
            { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Send MCP JSON-RPC 2.0 requests via HTTP POST.' },
            405,
            { ...extraHeaders, Allow: 'POST, DELETE, OPTIONS' }
        );
    }

    let body = preParsedBody;
    if (body === undefined) {
        const raw = await readBoundedBodyText(request, MAX_BODY_BYTES);
        if (!raw.ok) return jsonResponse({ ok: false, code: raw.code, error: raw.error }, raw.status, extraHeaders);
        try {
            body = JSON.parse(raw.text);
        } catch {
            return jsonResponse(
                { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON body.' } },
                400,
                extraHeaders
            );
        }
    }

    if (Array.isArray(body)) {
        if (request.headers.get('MCP-Protocol-Version') === '2025-06-18') {
            return jsonResponse(
                { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'JSON-RPC batching is not supported in protocol 2025-06-18.' } },
                400,
                extraHeaders
            );
        }
        if (body.length === 0 || body.length > MAX_BATCH_SIZE) {
            return jsonResponse(
                { jsonrpc: '2.0', id: null, error: { code: -32600, message: `Invalid batch size (1..${MAX_BATCH_SIZE}).` } },
                400,
                extraHeaders
            );
        }
        const results = [];
        for (const entry of body) {
            const r = await processSingleRpc(entry, request, env, ctx, auth, quota);
            if (r.mintSession && !extraHeaders['Mcp-Session-Id']) extraHeaders['Mcp-Session-Id'] = mintSessionId();
            if (r.kind === 'json') results.push(r.payload);
        }
        if (results.length === 0) {
            return new Response(null, { status: 202, headers: { ...CORS_HEADERS, ...extraHeaders } });
        }
        return jsonResponse(results, 200, extraHeaders);
    }

    const res = await processSingleRpc(body, request, env, ctx, auth, quota);
    if (res.mintSession && !extraHeaders['Mcp-Session-Id']) extraHeaders['Mcp-Session-Id'] = mintSessionId();
    if (res.kind === 'accepted') {
        return new Response(null, { status: 202, headers: { ...CORS_HEADERS, ...extraHeaders } });
    }
    return jsonResponse(res.payload, res.status, extraHeaders);
}
