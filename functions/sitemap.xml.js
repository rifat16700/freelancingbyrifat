import { ensureBrandSchema, getAllActiveBrands, resolveProductCanonicalBrand } from './_lib/brand.js';

export async function onRequestGet(context) {
    const { request, env } = context;
    const url = new URL(request.url);

    let siteUrl = url.origin;
    let products = [];
    let categories = [];
    let productCategories = [];
    let brands = [];

    if (env.DB) {
        try {
            await ensureBrandSchema(env);

            const sRes = await env.DB.prepare("SELECT site_url FROM settings WHERE id = 1").first();
            if (sRes && sRes.site_url && sRes.site_url.trim()) {
                siteUrl = sRes.site_url.trim().replace(/\/+$/, '');
            } else if (env.SITE_URL && env.SITE_URL.trim()) {
                siteUrl = env.SITE_URL.trim().replace(/\/+$/, '');
            }

            brands = await getAllActiveBrands(env);

            const [pRes, cRes, pcRes] = await Promise.all([
                env.DB.prepare(
                    "SELECT id, name, gallery_images, variants, brand_id, created_at FROM products WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1000"
                ).all(),
                env.DB.prepare("SELECT * FROM categories WHERE is_active = 1").all().catch(() => ({ results: [] })),
                env.DB.prepare("SELECT product_id, category_id FROM product_categories").all().catch(() => ({ results: [] }))
            ]);
            products = pRes.results || [];
            categories = cRes.results || [];
            productCategories = pcRes.results || [];
        } catch (e) {}
    }

    if (siteUrl && !siteUrl.startsWith('http://') && !siteUrl.startsWith('https://')) {
        siteUrl = 'https://' + siteUrl;
    }

    const brandMap = new Map(brands.map(b => [b.id, b]));
    const catMap = new Map(categories.map(c => [c.id, c]));
    const prodToCats = new Map();
    productCategories.forEach(pc => {
        if (!pc || !pc.product_id || !pc.category_id) return;
        const c = catMap.get(pc.category_id);
        if (!c) return;
        if (!prodToCats.has(pc.product_id)) prodToCats.set(pc.product_id, []);
        prodToCats.get(pc.product_id).push(c);
    });
    const today = new Date().toISOString().split('T')[0];

    function escXml(str) {
        return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    }

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <!-- Core Main Site Pages -->
  <url>
    <loc>${siteUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${siteUrl}/shop</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${siteUrl}/policies</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${siteUrl}/team</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>${siteUrl}/track</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.4</priority>
  </url>`;

    // Active Brand Storefronts
    for (const b of brands) {
        xml += `
  <url>
    <loc>${siteUrl}/${encodeURIComponent(b.slug)}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.95</priority>
  </url>
  <url>
    <loc>${siteUrl}/${encodeURIComponent(b.slug)}/shop</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`;
    }

    // Active Products with exact canonical Brand or Main URLs matching render-product.js (zero 301s in sitemap)
    for (const prod of products) {
        if (prod.brand_id && !brandMap.has(prod.brand_id)) continue;
        const prodCats = prodToCats.get(prod.id) || [];
        const { canonicalBrand: pb } = resolveProductCanonicalBrand(prod, prodCats, brandMap, null);
        const prefix = pb ? `/${encodeURIComponent(pb.slug)}` : '';

        let prodDate = today;
        if (prod.created_at) {
            prodDate = prod.created_at.split(' ')[0].split('T')[0];
        }

        const normalizeSitemapImg = (u) => {
            if (!u || typeof u !== 'string') return '';
            const s = u.trim();
            if (!s || /^data:|^blob:/i.test(s)) return '';
            if (s.startsWith('//')) return 'https:' + s;
            if (s.startsWith('http://') || s.startsWith('https://')) return s;
            return siteUrl + (s.startsWith('/') ? '' : '/') + s;
        };

        let images = [];
        try {
            const gallery = typeof prod.gallery_images === 'string' ? JSON.parse(prod.gallery_images) : (prod.gallery_images || []);
            if (Array.isArray(gallery)) {
                gallery.forEach(u => {
                    const vu = normalizeSitemapImg(u);
                    if (vu && !images.includes(vu)) images.push(vu);
                });
            }
        } catch (e) {}
        try {
            const variants = typeof prod.variants === 'string' ? JSON.parse(prod.variants) : (prod.variants || []);
            if (Array.isArray(variants)) {
                variants.forEach(v => {
                    const vu = normalizeSitemapImg(v?.imageUrl || v?.image);
                    if (vu && !images.includes(vu)) images.push(vu);
                });
            }
        } catch (e) {}

        let imgTagsXml = '';
        for (const imgUrl of images) {
            imgTagsXml += `
    <image:image>
      <image:loc>${escXml(imgUrl)}</image:loc>
      <image:title>${escXml(prod.name)}</image:title>
    </image:image>`;
        }

        xml += `
  <url>
    <loc>${siteUrl}${prefix}/product?id=${encodeURIComponent(prod.id)}</loc>
    <lastmod>${prodDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>${imgTagsXml}
  </url>`;
    }

    xml += `\n</urlset>`;

    return new Response(xml, {
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=300',
            'CDN-Cache-Control': 'public, max-age=3600, stale-while-revalidate=300',
            'Access-Control-Allow-Origin': '*'
        }
    });
}
