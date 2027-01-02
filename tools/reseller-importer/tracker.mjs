// tools/reseller-importer/tracker.mjs
// Persistent URL & sync-state tracker for reseller partner products.
// Atomic write (temp file + rename) prevents corruption if a batch run is interrupted.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_TRACKER_PATH = join(__dirname, 'tracker.json');

export const ALLOWED_STATUSES = new Set([
    'pending',
    'scraped',
    'imported',
    'updated',
    'skipped',
    'failed',
    'blocked',
]);

/**
 * Normalizes a partner URL so tracking params (utm_*, fbclid) and hash fragments
 * never create duplicate tracker rows for the same product.
 */
export function normalizePartnerUrl(rawUrl) {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
        throw new Error(`Unsupported URL protocol: ${u.protocol}`);
    }
    u.hash = '';
    for (const key of [...u.searchParams.keys()]) {
        if (/^(utm_|fbclid|gclid|ref|mc_eid|mc_cid)/i.test(key)) {
            u.searchParams.delete(key);
        }
    }
    if (u.pathname.length > 1) {
        u.pathname = u.pathname.replace(/\/+$/, '');
    }
    return u.toString();
}

export function hashProductSnapshot(data) {
    const stable = JSON.stringify({
        name: data?.name || '',
        base_price: Number(data?.base_price || 0),
        sale_price: data?.sale_price ?? null,
        in_stock: data?.in_stock ?? null,
        sku: data?.sku || '',
        images: Array.isArray(data?.images) ? data.images : [],
        variant_count: Number(data?.variant_count || 0),
    });
    return createHash('sha256').update(stable).digest('hex').slice(0, 16);
}

function emptyTracker() {
    return {
        version: 1,
        updated_at: new Date().toISOString(),
        entries: {},
    };
}

export function loadTracker(trackerPath = DEFAULT_TRACKER_PATH) {
    if (!existsSync(trackerPath)) return emptyTracker();
    try {
        const parsed = JSON.parse(readFileSync(trackerPath, 'utf8'));
        if (!parsed || typeof parsed !== 'object' || typeof parsed.entries !== 'object') {
            return emptyTracker();
        }
        return parsed;
    } catch {
        return emptyTracker();
    }
}

export function saveTracker(tracker, trackerPath = DEFAULT_TRACKER_PATH) {
    tracker.updated_at = new Date().toISOString();
    mkdirSync(dirname(trackerPath), { recursive: true });
    const tmpPath = `${trackerPath}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(tracker, null, 2), 'utf8');
    renameSync(tmpPath, trackerPath);
}

/**
 * Inserts or updates a URL entry. When preserveExistingStatus is true (used by site discovery),
 * already imported/updated/skipped entries keep their status and live store linkage intact.
 */
export function upsertUrlEntry(tracker, rawUrl, patch = {}, { preserveExistingStatus = false } = {}) {
    const url = normalizePartnerUrl(rawUrl);
    const partnerHost = new URL(url).hostname.toLowerCase();
    const now = new Date().toISOString();
    const existing = tracker.entries[url];

    if (!existing) {
        const status = ALLOWED_STATUSES.has(patch.status) ? patch.status : 'pending';
        const entry = {
            url,
            partner_host: partnerHost,
            status,
            first_seen_at: now,
            last_scraped_at: patch.last_scraped_at || null,
            last_synced_at: patch.last_synced_at || null,
            store_product_id: patch.store_product_id || null,
            store_slug: patch.store_slug || null,
            store_product_url: patch.store_product_url || null,
            content_hash: patch.content_hash || null,
            current_data: patch.current_data || null,
            error: patch.error || null,
            notes: patch.notes || null,
        };
        tracker.entries[url] = entry;
        return { entry, isNew: true };
    }

    const keepStatus = preserveExistingStatus && ['imported', 'updated', 'skipped', 'scraped'].includes(existing.status);
    const nextStatus = keepStatus
        ? existing.status
        : (ALLOWED_STATUSES.has(patch.status) ? patch.status : existing.status);

    const entry = {
        ...existing,
        ...patch,
        url,
        partner_host: partnerHost,
        status: nextStatus,
        first_seen_at: existing.first_seen_at || now,
        store_product_id: patch.store_product_id !== undefined ? patch.store_product_id : existing.store_product_id,
        store_slug: patch.store_slug !== undefined ? patch.store_slug : existing.store_slug,
        store_product_url: patch.store_product_url !== undefined ? patch.store_product_url : existing.store_product_url,
        content_hash: patch.content_hash !== undefined ? patch.content_hash : existing.content_hash,
        current_data: patch.current_data !== undefined ? patch.current_data : existing.current_data,
        last_scraped_at: patch.last_scraped_at !== undefined ? patch.last_scraped_at : existing.last_scraped_at,
        last_synced_at: patch.last_synced_at !== undefined ? patch.last_synced_at : existing.last_synced_at,
        error: patch.error !== undefined ? patch.error : existing.error,
        notes: patch.notes !== undefined ? patch.notes : existing.notes,
    };
    tracker.entries[url] = entry;
    return { entry, isNew: false };
}

export function listEntries(tracker, { status = '', host = '', limit = 50 } = {}) {
    const statusFilter = String(status || '').trim().toLowerCase();
    const hostFilter = String(host || '').trim().toLowerCase();
    let rows = Object.values(tracker.entries);
    if (statusFilter) rows = rows.filter((r) => r.status === statusFilter);
    if (hostFilter) rows = rows.filter((r) => r.partner_host === hostFilter || r.partner_host.includes(hostFilter));
    rows.sort((a, b) => String(b.last_synced_at || b.last_scraped_at || b.first_seen_at).localeCompare(String(a.last_synced_at || a.last_scraped_at || a.first_seen_at)));
    return limit > 0 ? rows.slice(0, limit) : rows;
}

export function summarizeTracker(tracker) {
    const byStatus = {};
    const byHost = {};
    const rows = Object.values(tracker.entries);
    for (const r of rows) {
        byStatus[r.status] = (byStatus[r.status] || 0) + 1;
        if (!byHost[r.partner_host]) byHost[r.partner_host] = { total: 0 };
        byHost[r.partner_host].total += 1;
        byHost[r.partner_host][r.status] = (byHost[r.partner_host][r.status] || 0) + 1;
    }
    return {
        total: rows.length,
        updated_at: tracker.updated_at,
        by_status: byStatus,
        by_host: byHost,
    };
}
