// tools/reseller-importer/cli.mjs
// CLI entrypoint for discovering, scraping, tracking, and publishing reseller partner products.
// Usage: node tools/reseller-importer/cli.mjs <command> [args]

import { readFileSync } from 'node:fs';
import { discoverSiteProducts, scrapeProductUrl } from './scraper.mjs';
import { buildMinimalHtmlDescription, fetchCategories, publishProduct, uploadImage, verifyStore } from './publisher.mjs';
import { ALLOWED_STATUSES, listEntries, loadTracker, saveTracker, summarizeTracker, upsertUrlEntry } from './tracker.mjs';

function parseFlags(args) {
    const positional = [];
    const flags = {};
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a.startsWith('--')) {
            const key = a.slice(2);
            const next = args[i + 1];
            if (next !== undefined && !next.startsWith('--')) {
                flags[key] = next;
                i++;
            } else {
                flags[key] = 'true';
            }
        } else {
            positional.push(a);
        }
    }
    return { positional, flags };
}

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function runScrapeAndTrack(url, tracker) {
    const res = await scrapeProductUrl(url);
    const now = new Date().toISOString();
    if (res.blocked) {
        upsertUrlEntry(tracker, url, { status: 'blocked', last_scraped_at: now, error: res.error });
        saveTracker(tracker);
        return { ok: false, blocked: true, url, error: res.error };
    }
    if (!res.ok) {
        upsertUrlEntry(tracker, url, { status: 'failed', last_scraped_at: now, error: res.error });
        saveTracker(tracker);
        return { ok: false, blocked: false, url, error: res.error };
    }
    const p = res.product;
    const existing = tracker.entries[p.source_url];
    const nextStatus = existing && ['imported', 'updated'].includes(existing.status) ? existing.status : 'scraped';
    upsertUrlEntry(tracker, p.source_url, {
        status: nextStatus,
        last_scraped_at: now,
        content_hash: p.content_hash,
        current_data: {
            name: p.name,
            base_price: p.base_price,
            sale_price: p.sale_price,
            flash_sale_price: p.flash_sale_price,
            in_stock: p.in_stock,
            sku: p.sku,
            image_count: p.images.length,
            variant_count: p.variants.length,
            category_hints: p.category_hints,
        },
        error: null,
    });
    saveTracker(tracker);
    return { ok: true, product: p };
}

async function main() {
    const [cmd, ...rest] = process.argv.slice(2);
    const { positional, flags } = parseFlags(rest);

    if (!cmd || cmd === 'help' || cmd === '--help') {
        console.log(`Reseller Product Importer CLI
Commands:
  verify                                   Verify store API connection & quota
  categories                               List live store categories
  discover <site-url> [--limit 200]        Discover partner product URLs into tracker.json
  scrape <product-url>                     Scrape 1 product URL and update tracker.json
  scrape-pending [--limit 10] [--host h]   Politely scrape next N pending URLs (500ms delay)
  status                                   Summary counts by status & partner host
  list [--status s] [--host h] [--limit n] List tracked URLs with current data
  mark <url> <pending|skipped> [note]      Manually update a tracked URL status
  publish <draft.json>                     Publish improved product draft to live store
  upload-image <file|url> [--slug s] [--name n] [--alt a]  Upload image to R2 (WebP)
  preview-html <sections.json>             Print minimal theme-compatible HTML description`);
        return;
    }

    if (cmd === 'verify') {
        const res = await verifyStore();
        console.log(JSON.stringify(res.data, null, 2));
        if (!res.ok) process.exitCode = 1;
        return;
    }

    if (cmd === 'categories') {
        const res = await fetchCategories();
        console.log(JSON.stringify(res.data, null, 2));
        if (!res.ok) process.exitCode = 1;
        return;
    }

    if (cmd === 'discover') {
        const siteUrl = positional[0];
        if (!siteUrl) throw new Error('Usage: discover <site-url> [--limit 200]');
        const limit = Math.max(1, Math.min(1000, parseInt(flags.limit || '200', 10) || 200));
        const res = await discoverSiteProducts(siteUrl, { limit });
        if (!res.ok) {
            console.error(JSON.stringify(res, null, 2));
            process.exitCode = 1;
            return;
        }
        const tracker = loadTracker();
        let added = 0;
        let existing = 0;
        for (const u of res.urls) {
            const out = upsertUrlEntry(tracker, u, { status: 'pending' }, { preserveExistingStatus: true });
            if (out.isNew) added++;
            else existing++;
        }
        saveTracker(tracker);
        console.log(JSON.stringify({ ok: true, method: res.method, discovered: res.urls.length, added, existing }, null, 2));
        return;
    }

    if (cmd === 'scrape') {
        const url = positional[0];
        if (!url) throw new Error('Usage: scrape <product-url>');
        const tracker = loadTracker();
        const out = await runScrapeAndTrack(url, tracker);
        console.log(JSON.stringify(out, null, 2));
        if (!out.ok) process.exitCode = 1;
        return;
    }

    if (cmd === 'scrape-pending') {
        const limit = Math.max(1, Math.min(100, parseInt(flags.limit || '10', 10) || 10));
        const tracker = loadTracker();
        const pending = listEntries(tracker, { status: 'pending', host: flags.host || '', limit });
        const results = [];
        for (let i = 0; i < pending.length; i++) {
            const out = await runScrapeAndTrack(pending[i].url, tracker);
            results.push(out.ok ? { ok: true, url: pending[i].url, name: out.product.name, base_price: out.product.base_price, sale_price: out.product.sale_price, images: out.product.images.length } : out);
            if (i < pending.length - 1) await sleep(500);
        }
        console.log(JSON.stringify({ ok: true, processed: results.length, results }, null, 2));
        return;
    }

    if (cmd === 'status') {
        console.log(JSON.stringify(summarizeTracker(loadTracker()), null, 2));
        return;
    }

    if (cmd === 'list') {
        const limit = parseInt(flags.limit || '50', 10) || 50;
        const rows = listEntries(loadTracker(), { status: flags.status || '', host: flags.host || '', limit });
        console.log(JSON.stringify(rows, null, 2));
        return;
    }

    if (cmd === 'mark') {
        const [url, st, ...noteParts] = positional;
        if (!url || !ALLOWED_STATUSES.has(st)) {
            throw new Error(`Usage: mark <url> <${[...ALLOWED_STATUSES].join('|')}> [note]`);
        }
        const tracker = loadTracker();
        const { entry } = upsertUrlEntry(tracker, url, { status: st, notes: noteParts.join(' ') || null });
        saveTracker(tracker);
        console.log(JSON.stringify({ ok: true, entry }, null, 2));
        return;
    }

    if (cmd === 'publish') {
        const draftPath = positional[0];
        if (!draftPath) throw new Error('Usage: publish <draft.json>');
        const draft = JSON.parse(readFileSync(draftPath, 'utf8'));
        const res = await publishProduct(draft);
        console.log(JSON.stringify(res, null, 2));
        if (!res.ok) process.exitCode = 1;
        return;
    }

    if (cmd === 'upload-image') {
        const target = positional[0];
        if (!target) throw new Error('Usage: upload-image <file-path|http-url> [--slug s] [--name n] [--alt a]');
        const isUrl = /^https?:\/\//i.test(target);
        const res = await uploadImage({
            ...(isUrl ? { imageUrl: target } : { filePath: target }),
            seoSlug: flags.slug || '',
            productName: flags.name || '',
            alt: flags.alt || '',
            convertWebp: flags['no-webp'] ? false : true,
        });
        console.log(JSON.stringify(res.data, null, 2));
        if (!res.ok) process.exitCode = 1;
        return;
    }

    if (cmd === 'preview-html') {
        const secPath = positional[0];
        if (!secPath) throw new Error('Usage: preview-html <sections.json>');
        const sections = JSON.parse(readFileSync(secPath, 'utf8'));
        console.log(buildMinimalHtmlDescription(sections));
        return;
    }

    throw new Error(`Unknown command: ${cmd}. Run with --help for usage.`);
}

main().catch((err) => {
    console.error(JSON.stringify({ ok: false, error: err?.message || String(err) }));
    process.exitCode = 1;
});
