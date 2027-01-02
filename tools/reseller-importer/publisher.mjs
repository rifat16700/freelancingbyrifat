// tools/reseller-importer/publisher.mjs
// Publishes SEO-optimized products with minimal theme-compatible HTML descriptions
// via the store's Zero-D1 AI Agent REST API (/api/agent/*) and syncs tracker.json.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashProductSnapshot, loadTracker, normalizePartnerUrl, saveTracker, upsertUrlEntry } from './tracker.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BRIDGE_ENV_PATH = join(__dirname, '..', '..', 'ai-plugins', 'local-mcp-bridge', '.env');

function loadEnvFallback() {
    if (!existsSync(BRIDGE_ENV_PATH)) return;
    try {
        const lines = readFileSync(BRIDGE_ENV_PATH, 'utf8').split(/\r?\n/);
        for (const raw of lines) {
            const line = raw.trim();
            if (!line || line.startsWith('#')) continue;
            const eq = line.indexOf('=');
            if (eq === -1) continue;
            const k = line.slice(0, eq).trim();
            let v = line.slice(eq + 1).trim();
            if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
            if (!process.env[k] && v) process.env[k] = v;
        }
    } catch {
        // Ignore unreadable .env; getStoreCredentials will report clearly.
    }
}

export function getStoreCredentials() {
    loadEnvFallback();
    const storeUrl = String(process.env.STORE_URL || '').trim().replace(/\/+$/, '');
    const apiKey = String(process.env.STORE_AGENT_API_KEY || '').trim();
    if (!storeUrl || !apiKey) {
        throw new Error('Missing STORE_URL or STORE_AGENT_API_KEY. Run .\\ai-plugins\\setup-env.ps1 once first.');
    }
    return { storeUrl, apiKey };
}

function escapeHtml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Generates ultra-lightweight semantic HTML with zero inline CSS.
 * Inherits .product-description styling (--primary, --text-dark, --text-body, --text-muted)
 * from assets/css/style.css automatically across all store themes.
 */
export function buildMinimalHtmlDescription({ overview = '', highlights = [], specs = [], note = '' } = {}) {
    const parts = [];
    const cleanOverview = String(overview || '').trim();
    if (cleanOverview) parts.push(`<p>${escapeHtml(cleanOverview)}</p>`);

    const cleanHighlights = Array.isArray(highlights) ? highlights.map((h) => String(h || '').trim()).filter(Boolean) : [];
    if (cleanHighlights.length) {
        parts.push('<h3>Key Features</h3>');
        parts.push(`<ul>${cleanHighlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>`);
    }

    const cleanSpecs = Array.isArray(specs)
        ? specs.filter((s) => s && String(s.label || '').trim() && String(s.value || '').trim())
        : [];
    if (cleanSpecs.length) {
        parts.push('<h3>Specifications</h3>');
        parts.push(`<ul>${cleanSpecs.map((s) => `<li><strong>${escapeHtml(s.label.trim())}:</strong> ${escapeHtml(s.value.trim())}</li>`).join('')}</ul>`);
    }

    const cleanNote = String(note || '').trim();
    if (cleanNote) parts.push(`<blockquote>${escapeHtml(cleanNote)}</blockquote>`);
    return parts.join('\n');
}

function assertSafeHttpImageUrls(urls) {
    if (!Array.isArray(urls)) return [];
    const clean = [];
    for (const u of urls) {
        const s = String(u || '').trim();
        if (!s) continue;
        let parsed;
        try { parsed = new URL(s); } catch { throw new Error(`Invalid image URL: ${s}`); }
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            throw new Error(`Unsafe image URL protocol rejected: ${s}`);
        }
        clean.push(parsed.toString());
    }
    return clean;
}

async function agentFetch(path, { method = 'GET', body = null } = {}) {
    const { storeUrl, apiKey } = getStoreCredentials();
    const res = await fetch(`${storeUrl}/api/agent${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${apiKey}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok && Boolean(data?.ok), data };
}

export async function verifyStore() {
    return agentFetch('/me');
}

export async function fetchCategories() {
    return agentFetch('/categories');
}

/**
 * Uploads a local image file or public http(s) URL directly to R2 in WebP format via /api/agent/media/upload.
 */
export async function uploadImage({ filePath = '', imageUrl = '', seoSlug = '', productName = '', alt = '', convertWebp = true } = {}) {
    const body = {
        ...(seoSlug ? { seo_slug: String(seoSlug).trim() } : {}),
        ...(productName ? { product_name: String(productName).trim() } : {}),
        ...(alt ? { alt: String(alt).trim() } : {}),
        convert_webp: convertWebp !== false,
    };
    if (filePath) {
        const buf = readFileSync(filePath);
        body.base64_data = buf.toString('base64');
    } else if (imageUrl) {
        body.image_url = String(imageUrl).trim();
    } else {
        throw new Error('Provide either filePath or imageUrl.');
    }
    return agentFetch('/media/upload', { method: 'POST', body });
}

/**
 * Publishes a draft JSON product to the live store.
 * If source_url is already tracked with a store_product_id, updates via PATCH (avoiding duplicates).
 */
export async function publishProduct(draft, { trackerPath } = {}) {
    if (!draft || typeof draft !== 'object') throw new Error('Draft must be a JSON object.');
    const name = String(draft.name || '').trim();
    const basePrice = Number(draft.base_price);
    if (!name) throw new Error('Draft missing required "name".');
    if (!Number.isFinite(basePrice) || basePrice < 0) throw new Error('Draft "base_price" must be >= 0.');

    // Always validate flash_sale_price as discount amount (never >= base_price unless 0).
    let flashDiscount = Number(draft.flash_sale_price || 0);
    if (!Number.isFinite(flashDiscount) || flashDiscount < 0) flashDiscount = 0;
    if (flashDiscount > basePrice && basePrice > 0) {
        throw new Error(`flash_sale_price (${flashDiscount}) must be the DISCOUNT amount, not greater than base_price (${basePrice}).`);
    }

    const galleryImages = assertSafeHttpImageUrls(draft.gallery_images || draft.images || []);
    const description = draft.description_html
        ? String(draft.description_html)
        : (draft.description_sections
            ? buildMinimalHtmlDescription(draft.description_sections)
            : String(draft.description || ''));

    const payload = {
        name,
        base_price: basePrice,
        flash_sale_price: flashDiscount,
        description,
        gallery_images: galleryImages,
        ...(draft.sku ? { sku: String(draft.sku).trim() } : {}),
        ...(draft.slug ? { slug: String(draft.slug).trim().toLowerCase() } : {}),
        ...(Array.isArray(draft.category_ids) && draft.category_ids.length ? { category_ids: draft.category_ids } : {}),
        ...(Array.isArray(draft.variants) && draft.variants.length ? { variants: draft.variants } : {}),
        ...(draft.tags ? { tags: String(draft.tags).trim() } : {}),
        ...(draft.seo_title ? { seo_title: String(draft.seo_title).trim().slice(0, 60) } : {}),
        ...(draft.seo_description ? { seo_description: String(draft.seo_description).trim().slice(0, 155) } : {}),
        ...(draft.seo_keywords ? { seo_keywords: String(draft.seo_keywords).trim() } : {}),
        ...(draft.video_url ? { video_url: String(draft.video_url).trim() } : {}),
        ...(typeof draft.is_active === 'boolean' ? { is_active: draft.is_active } : {}),
        ...(typeof draft.is_featured === 'boolean' ? { is_featured: draft.is_featured } : {}),
    };

    const tracker = loadTracker(trackerPath);
    const sourceUrl = draft.source_url ? normalizePartnerUrl(draft.source_url) : '';
    if (sourceUrl) {
        let host = '';
        try { host = new URL(sourceUrl).hostname.replace(/^www\./i, ''); } catch {}
        payload.source_url = sourceUrl;
        payload.product_source = draft.product_source && typeof draft.product_source === 'object'
            ? {
                url: sourceUrl,
                added_by: draft.product_source.added_by === 'admin' ? 'admin' : 'ai',
                source_name: String(draft.product_source.source_name || host).trim(),
                details: String(draft.product_source.details || `Added by AI from ${host || sourceUrl}`).trim(),
            }
            : {
                url: sourceUrl,
                added_by: 'ai',
                source_name: host,
                details: `Added by AI from ${host || sourceUrl}`,
            };
    }
    const existing = sourceUrl ? tracker.entries[sourceUrl] : null;
    const isUpdate = Boolean(existing?.store_product_id);

    const res = isUpdate
        ? await agentFetch(`/products/${encodeURIComponent(existing.store_product_id)}`, { method: 'PATCH', body: payload })
        : await agentFetch('/products', { method: 'POST', body: payload });

    if (!res.ok) {
        if (sourceUrl) {
            upsertUrlEntry(tracker, sourceUrl, { status: 'failed', error: res.data?.error || `HTTP ${res.status}` });
            saveTracker(tracker, trackerPath);
        }
        return { ok: false, status: res.status, error: res.data?.error || `HTTP ${res.status}`, details: res.data };
    }

    const saved = res.data?.product || res.data || {};
    const productId = saved.id || existing?.store_product_id || null;
    const slug = saved.slug || payload.slug || existing?.store_slug || null;
    const productUrl = saved.product_url || (slug ? `/product?id=${encodeURIComponent(slug)}` : null);

    if (sourceUrl) {
        const currentData = {
            name: payload.name,
            base_price: payload.base_price,
            sale_price: flashDiscount > 0 ? payload.base_price - flashDiscount : null,
            flash_sale_price: flashDiscount,
            in_stock: draft.in_stock !== false,
            sku: payload.sku || '',
            image_count: galleryImages.length,
            variant_count: Array.isArray(payload.variants) ? payload.variants.length : 0,
            category_ids: payload.category_ids || [],
        };
        upsertUrlEntry(tracker, sourceUrl, {
            status: isUpdate ? 'updated' : 'imported',
            last_synced_at: new Date().toISOString(),
            store_product_id: productId,
            store_slug: slug,
            store_product_url: productUrl,
            content_hash: hashProductSnapshot({ ...currentData, images: galleryImages }),
            current_data: currentData,
            error: null,
        });
        saveTracker(tracker, trackerPath);
    }

    return { ok: true, mode: isUpdate ? 'updated' : 'imported', product_id: productId, slug, product_url: productUrl, response: res.data };
}
