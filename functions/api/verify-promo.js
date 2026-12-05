export async function onRequestPost(context) {
    const { request, env } = context;

    const CORS = {
        "Content-Type": "application/json",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
    };

    if (!env.DB) {
        return new Response(JSON.stringify({ success: false, error: "Database not configured" }), { status: 500, headers: CORS });
    }

    try {
        const body = await request.json().catch(() => ({}));
        const rawCode = String(body.code || "").trim();
        if (!rawCode) {
            return new Response(JSON.stringify({ success: false, error: "⛔ Please enter a coupon code" }), { status: 400, headers: CORS });
        }
        let cleanCode = rawCode.split("|v1|")[0].trim().toUpperCase();
        const itemsArr = Array.isArray(body.items) ? body.items : [];
        const district = String(body.district || "").trim();

        let pr = await env.DB.prepare(
            "SELECT * FROM promos WHERE (UPPER(code) = ? OR UPPER(code) LIKE ?) AND COALESCE(is_repeated_config, 0) = 0 LIMIT 1"
        ).bind(cleanCode, `${cleanCode}|V1|%`).first();

        if (!pr && /^[\+\d\s\-]{10,16}$/.test(cleanCode)) {
            let normPhone = cleanCode.replace(/\D+/g, "");
            if (normPhone.length === 13 && normPhone.startsWith("880")) {
                normPhone = normPhone.slice(2);
            } else if (normPhone.length === 10 && normPhone.startsWith("1")) {
                normPhone = "0" + normPhone;
            }
            if (normPhone && normPhone !== cleanCode) {
                pr = await env.DB.prepare(
                    "SELECT * FROM promos WHERE (UPPER(code) = ? OR UPPER(code) LIKE ?) AND COALESCE(is_repeated_config, 0) = 0 LIMIT 1"
                ).bind(normPhone, `${normPhone}|V1|%`).first();
                if (pr) {
                    cleanCode = normPhone;
                }
            }
        }

        if (!pr || Number(pr.is_active ?? 0) !== 1) {
            return new Response(JSON.stringify({ success: false, error: "⛔ Invalid or inactive promo code" }), { status: 404, headers: CORS });
        }
        if (pr.expires_at && !isNaN(Date.parse(pr.expires_at)) && Date.parse(pr.expires_at) < Date.now()) {
            return new Response(JSON.stringify({ success: false, error: "⛔ This promo code has expired" }), { status: 400, headers: CORS });
        }

        const uLim = Number(pr.usage_limit || 0);
        if (uLim > 0) {
            const cntRow = await env.DB.prepare(
                "SELECT COUNT(*) AS cnt FROM orders WHERE (UPPER(promo_code) = ? OR UPPER(promo_code) LIKE ?) AND LOWER(COALESCE(status,'')) != 'cancelled'"
            ).bind(cleanCode, `${cleanCode}|V1|%`).first();
            if (Number(cntRow?.cnt || 0) >= uLim) {
                return new Response(JSON.stringify({ success: false, error: "⛔ এই কুপনটির ব্যবহারের সীমা শেষ হয়ে গেছে!" }), { status: 400, headers: CORS });
            }
        }

        const parseArr = (val) => {
            if (Array.isArray(val)) return val;
            try { const a = JSON.parse(val || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
        };

        const appDists = parseArr(pr.applicable_districts);
        if (appDists.length > 0) {
            if (!district) {
                return new Response(JSON.stringify({ success: false, error: `⛔ Coupon only valid for: ${appDists.join(", ")} (Please select District first)` }), { status: 400, headers: CORS });
            }
            const distOk = appDists.some((d) => String(d).trim().toLowerCase() === district.toLowerCase());
            if (!distOk) {
                return new Response(JSON.stringify({ success: false, error: `⛔ Coupon only valid for: ${appDists.join(", ")}` }), { status: 400, headers: CORS });
            }
        }

        const appProds = parseArr(pr.applicable_products).map(String);
        const appCats = parseArr(pr.applicable_categories).map(String);
        const appPays = parseArr(pr.applicable_payments);

        let pcLookup = new Map();
        if (appCats.length > 0) {
            const pcRows = await env.DB.prepare("SELECT product_id, category_id FROM product_categories").all().catch(() => ({ results: [] }));
            for (const r of (pcRows.results || [])) {
                const pid = String(r.product_id || "");
                if (!pcLookup.has(pid)) pcLookup.set(pid, []);
                pcLookup.get(pid).push(String(r.category_id || ""));
            }
        }

        const promoBrand = pr.brand_id ? String(pr.brand_id) : "";
        let eligibleSub = 0;
        let hasBrandMatch = false;
        let hasProdMatch = false;
        let hasCatMatch = false;

        for (const it of itemsArr) {
            if (!it || typeof it !== "object") continue;
            const pid = String(it.productId || it.id || "");
            const brandOk = !promoBrand || String(it.brand_id || "") === promoBrand;
            if (brandOk) hasBrandMatch = true;
            const prodOk = appProds.length === 0 || appProds.includes(pid);
            if (prodOk) hasProdMatch = true;
            let catOk = appCats.length === 0;
            if (!catOk) {
                const itCats = [...(pcLookup.get(pid) || [])];
                if (it.category_id) itCats.push(String(it.category_id));
                catOk = itCats.some((c) => appCats.includes(c));
            }
            if (catOk) hasCatMatch = true;
            if (brandOk && prodOk && catOk) {
                eligibleSub += Number(it.price || 0) * Math.max(1, Number(it.quantity || 1));
            }
        }

        if (promoBrand && !hasBrandMatch) {
            return new Response(JSON.stringify({ success: false, error: "⛔ এই কুপনটি কার্টের বর্তমান ব্র্যান্ডের প্রোডাক্টের জন্য প্রযোজ্য নয়" }), { status: 400, headers: CORS });
        }
        if (appProds.length > 0 && !hasProdMatch) {
            return new Response(JSON.stringify({ success: false, error: "⛔ Coupon not valid for products in your cart" }), { status: 400, headers: CORS });
        }
        if (appCats.length > 0 && !hasCatMatch) {
            return new Response(JSON.stringify({ success: false, error: "⛔ Coupon not valid for categories in your cart" }), { status: 400, headers: CORS });
        }
        if (eligibleSub <= 0) {
            return new Response(JSON.stringify({ success: false, error: "⛔ Coupon not valid for selected items in your cart" }), { status: 400, headers: CORS });
        }
        const minSpend = Number(pr.min_spend || 0);
        if (minSpend > 0 && eligibleSub < minSpend) {
            return new Response(JSON.stringify({ success: false, error: `⛔ Minimum eligible cart value of ৳${minSpend} required` }), { status: 400, headers: CORS });
        }

        const outPromo = {
            ...pr,
            is_active: true,
            applicable_products: appProds,
            applicable_categories: appCats,
            applicable_districts: appDists,
            applicable_payments: appPays
        };

        return new Response(JSON.stringify({ success: true, promo: outPromo, eligible_subtotal: eligibleSub }), { headers: CORS });
    } catch (e) {
        return new Response(JSON.stringify({ success: false, error: e.message || "Verification failed" }), { status: 500, headers: CORS });
    }
}

export async function onRequestOptions() {
    return new Response(null, {
        status: 204,
        headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type"
        }
    });
}
