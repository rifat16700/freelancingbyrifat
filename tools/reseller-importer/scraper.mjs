// tools/reseller-importer/scraper.mjs
// Polite zero-dependency HTTP scraper for partner reseller sites.
// Keeps external partner image URLs (zero R2 usage). Detects anti-bot/CAPTCHA gates and stops cleanly.

import { hashProductSnapshot, normalizePartnerUrl } from './tracker.mjs';

const FETCH_TIMEOUT_MS = 15000;
const MAX_IMAGES = 10;
const DEFAULT_UA = 'Mozilla/5.0 (compatible; StoreResellerImporter/1.0)';

function isSafeHttpUrl(raw) {
    if (typeof raw !== 'string') return false;
    const cleaned = raw.replace(/[\u0000-\u001f\u007f]+/g, '').trim();
    if (!cleaned || cleaned.length > 2048) return false;
    if (/^(javascript|data|vbscript|file|blob):/i.test(cleaned)) return false;
    try {
        const u = new URL(cleaned);
        return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password;
    } catch {
        return false;
    }
}

export function resolveAbsoluteUrl(raw, baseUrl) {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || /^(data|javascript|vbscript|blob):/i.test(trimmed)) return '';
    try {
        const resolved = new URL(trimmed, baseUrl).toString();
        return isSafeHttpUrl(resolved) ? resolved : '';
    } catch {
        return '';
    }
}

function decodeHtmlEntities(str) {
    return String(str || '')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/&#([0-9]+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
        .replace(/&nbsp;/gi, ' ');
}

function stripTags(html) {
    return decodeHtmlEntities(String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

function parsePriceNumber(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw * 100) / 100;
    if (!raw) return 0;
    // Normalize Bengali digits to ASCII digits before parsing prices.
    const bnMap = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
    const normalized = String(raw).replace(/[০-৯]/g, (ch) => bnMap[ch]).replace(/,/g, '');
    const m = normalized.match(/(\d+(?:\.\d{1,2})?)/);
    return m ? parseFloat(m[1]) : 0;
}

function isAntiBotChallenge(status, html, headers) {
    if (status === 403 || status === 503 || status === 429) {
        const cfMitigated = (headers.get('cf-mitigated') || '').toLowerCase();
        if (cfMitigated.includes('challenge')) return true;
        if (/just a moment|checking your browser|cf-turnstile|captcha|verify you are human|attention required/i.test(html)) {
            return true;
        }
        return status === 403;
    }
    if (/cf-turnstile|g-recaptcha|hcaptcha\.com\/1\/api|verify you are human/i.test(html) && html.length < 15000) {
        return true;
    }
    return false;
}

export async function politeFetch(url, { accept = 'text/html,application/json;q=0.9,*/*;q=0.8' } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            headers: {
                'User-Agent': DEFAULT_UA,
                Accept: accept,
                'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
            },
            signal: controller.signal,
        });
        const text = await res.text();
        if (isAntiBotChallenge(res.status, text, res.headers)) {
            return { ok: false, blocked: true, status: res.status, finalUrl: res.url || url, error: `Blocked by anti-bot/CAPTCHA challenge (HTTP ${res.status}).` };
        }
        return { ok: res.ok, blocked: false, status: res.status, finalUrl: res.url || url, text, contentType: res.headers.get('content-type') || '' };
    } catch (e) {
        return { ok: false, blocked: false, status: 0, finalUrl: url, error: e?.name === 'AbortError' ? 'Request timed out (15s).' : (e?.message || 'Network error') };
    } finally {
        clearTimeout(timer);
    }
}

function dedupeImages(rawList, baseUrl) {
    const out = [];
    const seen = new Set();
    for (const item of rawList) {
        const candidate = typeof item === 'string' ? item : (item?.url || item?.src || item?.contentUrl || '');
        const abs = resolveAbsoluteUrl(candidate, baseUrl);
        if (!abs || seen.has(abs)) continue;
        if (/\.(svg|ico)(\?|$)/i.test(abs)) continue;
        if (/placeholder|no-image|loading\.gif|spinner|pixel|logo/i.test(abs)) continue;
        seen.add(abs);
        out.push(abs);
        if (out.length >= MAX_IMAGES) break;
    }
    return out;
}

function finalizeProduct(raw, sourceUrl, sourceType) {
    const basePrice = parsePriceNumber(raw.base_price);
    let salePrice = raw.sale_price !== undefined && raw.sale_price !== null ? parsePriceNumber(raw.sale_price) : null;
    if (salePrice !== null && (salePrice <= 0 || salePrice >= basePrice)) {
        salePrice = null;
    }
    const finalBase = basePrice > 0 ? basePrice : (salePrice || 0);
    // Store invariant: flash_sale_price is the DISCOUNT amount subtracted from base_price.
    const flashSaleDiscount = salePrice !== null && finalBase > salePrice
        ? Math.round((finalBase - salePrice) * 100) / 100
        : 0;

    const images = dedupeImages(raw.images || [], sourceUrl);
    const variants = Array.isArray(raw.variants) ? raw.variants : [];
    const product = {
        source_url: sourceUrl,
        source_type: sourceType,
        name: String(raw.name || '').trim(),
        sku: String(raw.sku || '').trim(),
        brand_hint: String(raw.brand_hint || '').trim(),
        raw_description: String(raw.raw_description || '').trim(),
        base_price: finalBase,
        sale_price: salePrice,
        flash_sale_price: flashSaleDiscount,
        currency: String(raw.currency || 'BDT').toUpperCase(),
        in_stock: raw.in_stock !== undefined ? Boolean(raw.in_stock) : true,
        images,
        variants,
        category_hints: Array.isArray(raw.category_hints) ? raw.category_hints.filter(Boolean) : [],
    };
    product.content_hash = hashProductSnapshot({
        ...product,
        variant_count: variants.length,
    });
    return product;
}

function tryParseJson(text) {
    try { return JSON.parse(text); } catch { return null; }
}

async function tryShopifyProductJson(url) {
    const u = new URL(url);
    if (!/\/products\/[^/]+/i.test(u.pathname)) return null;
    const jsonUrl = `${u.origin}${u.pathname.replace(/\/+$/, '')}.json`;
    const res = await politeFetch(jsonUrl, { accept: 'application/json' });
    if (!res.ok || res.blocked) return res.blocked ? { blocked: true, error: res.error } : null;
    const parsed = tryParseJson(res.text);
    const p = parsed?.product;
    if (!p || !p.title) return null;

    const firstVar = Array.isArray(p.variants) && p.variants[0] ? p.variants[0] : {};
    const price = parsePriceNumber(firstVar.price);
    const compareAt = parsePriceNumber(firstVar.compare_at_price);
    const basePrice = compareAt > price ? compareAt : price;
    const salePrice = compareAt > price ? price : null;

    const variants = (p.variants || []).map((v) => ({
        title: v.title || '',
        sku: v.sku || '',
        price: parsePriceNumber(v.price),
        compare_at_price: parsePriceNumber(v.compare_at_price),
        available: v.available !== false,
        option1: v.option1 || '',
        option2: v.option2 || '',
    }));

    return {
        product: finalizeProduct(
            {
                name: p.title,
                sku: firstVar.sku || '',
                brand_hint: p.vendor || '',
                raw_description: stripTags(p.body_html || ''),
                base_price: basePrice,
                sale_price: salePrice,
                in_stock: variants.length ? variants.some((v) => v.available) : true,
                images: (p.images || []).map((img) => img.src),
                variants,
                category_hints: [p.product_type, ...(typeof p.tags === 'string' ? p.tags.split(',').map((t) => t.trim()) : [])].filter(Boolean),
            },
            url,
            'shopify_json'
        ),
    };
}

async function tryWooStoreProductJson(url) {
    const u = new URL(url);
    const slugMatch = u.pathname.match(/\/product\/([^/]+)\/?$/i);
    if (!slugMatch) return null;
    const slug = slugMatch[1];
    const apiUrl = `${u.origin}/wp-json/wc/store/v1/products?slug=${encodeURIComponent(slug)}`;
    const res = await politeFetch(apiUrl, { accept: 'application/json' });
    if (!res.ok || res.blocked) return res.blocked ? { blocked: true, error: res.error } : null;
    const arr = tryParseJson(res.text);
    const p = Array.isArray(arr) ? arr[0] : null;
    if (!p || !p.name) return null;

    const minorUnit = Number(p.prices?.currency_minor_unit ?? 0);
    const div = Math.pow(10, minorUnit);
    const reg = parsePriceNumber(p.prices?.regular_price) / div;
    const cur = parsePriceNumber(p.prices?.price) / div;
    const basePrice = reg > cur ? reg : cur;
    const salePrice = reg > cur ? cur : null;

    return {
        product: finalizeProduct(
            {
                name: stripTags(p.name),
                sku: p.sku || '',
                raw_description: stripTags(p.short_description || p.description || ''),
                base_price: basePrice,
                sale_price: salePrice,
                currency: p.prices?.currency_code || 'BDT',
                in_stock: p.is_in_stock !== false,
                images: (p.images || []).map((img) => img.src),
                category_hints: (p.categories || []).map((c) => c.name),
            },
            url,
            'woocommerce_store_api'
        ),
    };
}

function collectJsonLdProducts(html) {
    const found = [];
    const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
        const parsed = tryParseJson(m[1].trim());
        if (!parsed) continue;
        const nodes = Array.isArray(parsed)
            ? parsed
            : (Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed]);
        for (const node of nodes) {
            if (!node || typeof node !== 'object') continue;
            const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
            if (types.some((t) => String(t).toLowerCase() === 'product')) {
                found.push(node);
            }
        }
    }
    return found;
}

function extractMeta(html, nameOrProp) {
    const escaped = nameOrProp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i');
    const m = html.match(re1) || html.match(re2);
    return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function extractFromHtml(html, url) {
    // 1. JSON-LD Product schema (most reliable across modern e-commerce platforms).
    const ldProducts = collectJsonLdProducts(html);
    if (ldProducts.length > 0) {
        const p = ldProducts[0];
        const offersRaw = p.offers;
        const offerList = Array.isArray(offersRaw) ? offersRaw : (offersRaw ? [offersRaw] : []);
        const firstOffer = offerList[0] || {};
        const price = parsePriceNumber(firstOffer.price ?? firstOffer.lowPrice);
        const highPrice = parsePriceNumber(firstOffer.highPrice);
        const imgs = Array.isArray(p.image) ? p.image : (p.image ? [p.image] : []);
        const ogImg = extractMeta(html, 'og:image');
        if (ogImg) imgs.push(ogImg);
        const avail = String(firstOffer.availability || '').toLowerCase();
        const inStock = avail ? !avail.includes('outofstock') : true;

        return finalizeProduct(
            {
                name: stripTags(p.name || extractMeta(html, 'og:title')),
                sku: p.sku || p.mpn || '',
                brand_hint: typeof p.brand === 'object' ? (p.brand?.name || '') : (p.brand || ''),
                raw_description: stripTags(p.description || extractMeta(html, 'og:description') || extractMeta(html, 'description')),
                base_price: highPrice > price ? highPrice : price,
                sale_price: highPrice > price ? price : null,
                currency: firstOffer.priceCurrency || 'BDT',
                in_stock: inStock,
                images: imgs,
                category_hints: typeof p.category === 'string' ? [p.category] : [],
            },
            url,
            'json_ld'
        );
    }

    // 2. OpenGraph + HTML heuristic fallback.
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const name = extractMeta(html, 'og:title') || (h1Match ? stripTags(h1Match[1]) : '') || (titleMatch ? stripTags(titleMatch[1]) : '');
    const rawDesc = extractMeta(html, 'og:description') || extractMeta(html, 'description') || '';

    const ogPrice = parsePriceNumber(
        extractMeta(html, 'product:price:amount') ||
        extractMeta(html, 'og:price:amount')
    );
    let basePrice = ogPrice;
    let salePrice = null;
    if (!basePrice) {
        const prices = [];
        const priceRe = /(?:৳|BDT|Tk\.?)\s*([0-9০-৯,]+(?:\.[0-9]{1,2})?)/gi;
        let pm;
        while ((pm = priceRe.exec(html)) !== null && prices.length < 10) {
            const val = parsePriceNumber(pm[1]);
            if (val >= 10 && val <= 1000000) prices.push(val);
        }
        if (prices.length >= 2) {
            const sorted = [...new Set(prices)].sort((a, b) => b - a);
            basePrice = sorted[0];
            if (sorted[1] && sorted[1] < sorted[0] && sorted[1] >= sorted[0] * 0.2) {
                salePrice = sorted[1];
            }
        } else if (prices.length === 1) {
            basePrice = prices[0];
        }
    }

    const imgCandidates = [];
    const ogImg = extractMeta(html, 'og:image');
    if (ogImg) imgCandidates.push(ogImg);
    const imgRe = /<img[^>]+(?:data-src|data-lazy-src|src)=["']([^"']+)["']/gi;
    let im;
    while ((im = imgRe.exec(html)) !== null && imgCandidates.length < 30) {
        imgCandidates.push(im[1]);
    }

    return finalizeProduct(
        {
            name,
            raw_description: stripTags(rawDesc),
            base_price: basePrice,
            sale_price: salePrice,
            images: imgCandidates,
            in_stock: !/out of stock|sold out|স্টক শেষ/i.test(html),
        },
        url,
        'html_og'
    );
}

export async function scrapeProductUrl(rawUrl) {
    const url = normalizePartnerUrl(rawUrl);

    const shopifyRes = await tryShopifyProductJson(url);
    if (shopifyRes?.blocked) return { ok: false, blocked: true, url, error: shopifyRes.error };
    if (shopifyRes?.product?.name) return { ok: true, blocked: false, product: shopifyRes.product };

    const wooRes = await tryWooStoreProductJson(url);
    if (wooRes?.blocked) return { ok: false, blocked: true, url, error: wooRes.error };
    if (wooRes?.product?.name) return { ok: true, blocked: false, product: wooRes.product };

    const page = await politeFetch(url);
    if (page.blocked) return { ok: false, blocked: true, url, error: page.error };
    if (!page.ok) return { ok: false, blocked: false, url, error: page.error || `HTTP ${page.status}` };

    const product = extractFromHtml(page.text, url);
    if (!product.name) {
        return { ok: false, blocked: false, url, error: 'Could not extract product name from page.' };
    }
    return { ok: true, blocked: false, product };
}

function isLikelyProductUrl(url, originHost) {
    try {
        const u = new URL(url);
        if (u.hostname.toLowerCase() !== originHost) return false;
        const p = u.pathname.toLowerCase();
        if (p === '/' || /\.(jpg|jpeg|png|webp|gif|svg|css|js|pdf|xml|zip)$/i.test(p)) return false;
        if (/\/(cart|checkout|account|login|register|privacy|terms|contact|about|blog|category|tag|page)\b/i.test(p)) return false;
        return /\/(product|products|item|items|shop\/[^/]+|p)\/[^/]+/i.test(p) || u.searchParams.has('product_id');
    } catch {
        return false;
    }
}

export async function discoverSiteProducts(rawSiteUrl, { limit = 200 } = {}) {
    const startUrl = normalizePartnerUrl(rawSiteUrl);
    const origin = new URL(startUrl).origin;
    const originHost = new URL(startUrl).hostname.toLowerCase();
    const urls = new Set();
    let method = 'none';

    // 1. Shopify /products.json
    const shopifyFirst = await politeFetch(`${origin}/products.json?limit=250&page=1`, { accept: 'application/json' });
    if (shopifyFirst.blocked) return { ok: false, blocked: true, method: 'shopify_json', urls: [], error: shopifyFirst.error };
    if (shopifyFirst.ok) {
        const data = tryParseJson(shopifyFirst.text);
        if (Array.isArray(data?.products) && data.products.length > 0) {
            method = 'shopify_json';
            for (const p of data.products) {
                if (p.handle) urls.add(`${origin}/products/${p.handle}`);
                if (urls.size >= limit) break;
            }
            return { ok: true, blocked: false, method, urls: [...urls] };
        }
    }

    // 2. WooCommerce Store API
    const wooFirst = await politeFetch(`${origin}/wp-json/wc/store/v1/products?per_page=100&page=1`, { accept: 'application/json' });
    if (wooFirst.blocked) return { ok: false, blocked: true, method: 'woocommerce_store_api', urls: [], error: wooFirst.error };
    if (wooFirst.ok) {
        const arr = tryParseJson(wooFirst.text);
        if (Array.isArray(arr) && arr.length > 0 && arr[0]?.permalink) {
            method = 'woocommerce_store_api';
            for (const p of arr) {
                if (p.permalink) urls.add(normalizePartnerUrl(p.permalink));
                if (urls.size >= limit) break;
            }
            return { ok: true, blocked: false, method, urls: [...urls] };
        }
    }

    // 3. Sitemap XML / Sitemap Index
    const sitemapRes = await politeFetch(`${origin}/sitemap.xml`, { accept: 'application/xml,text/xml;q=0.9,*/*;q=0.8' });
    if (sitemapRes.ok && !sitemapRes.blocked && /<loc>/i.test(sitemapRes.text)) {
        const locs = [...sitemapRes.text.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map((m) => decodeHtmlEntities(m[1]).trim());
        const childSitemaps = locs.filter((l) => /product.*sitemap.*\.xml|sitemap.*product.*\.xml/i.test(l)).slice(0, 5);
        for (const loc of locs) {
            if (isLikelyProductUrl(loc, originHost)) urls.add(normalizePartnerUrl(loc));
            if (urls.size >= limit) break;
        }
        for (const sm of childSitemaps) {
            if (urls.size >= limit) break;
            const child = await politeFetch(sm, { accept: 'application/xml,text/xml;q=0.9,*/*;q=0.8' });
            if (!child.ok || child.blocked) continue;
            for (const m of child.text.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)) {
                const candidate = decodeHtmlEntities(m[1]).trim();
                if (candidate && isSafeHttpUrl(candidate)) urls.add(normalizePartnerUrl(candidate));
                if (urls.size >= limit) break;
            }
        }
        if (urls.size > 0) {
            method = 'sitemap_xml';
            return { ok: true, blocked: false, method, urls: [...urls] };
        }
    }

    // 4. HTML <a href> fallback on the supplied page.
    const page = await politeFetch(startUrl);
    if (page.blocked) return { ok: false, blocked: true, method: 'html_links', urls: [], error: page.error };
    if (!page.ok) return { ok: false, blocked: false, method: 'html_links', urls: [], error: page.error || `HTTP ${page.status}` };
    const linkRe = /<a[^>]+href=["']([^"']+)["']/gi;
    let lm;
    while ((lm = linkRe.exec(page.text)) !== null && urls.size < limit) {
        const abs = resolveAbsoluteUrl(lm[1], startUrl);
        if (abs && isLikelyProductUrl(abs, originHost)) {
            urls.add(normalizePartnerUrl(abs));
        }
    }
    return { ok: true, blocked: false, method: 'html_links', urls: [...urls] };
}
