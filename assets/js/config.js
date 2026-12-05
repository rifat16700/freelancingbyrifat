// ============================================================
// Auto-generated during Cloudflare Build
// ============================================================

var CONFIG = {
    // ── Template / Site Version (Cloudflare Env Var: v1 বা v2) ──
    TEMPLATE_VERSION: 'v1',

    // ── Store Brand Colors (Cloudflare Env Var: BRAND_COLORS) ──
    BRAND_COLORS: '',

    // ── Canonical / Base Site URL (Cloudflare Env Var: SITE_URL) ──
    SITE_URL: '',

    // ── DB Provider ──────────────────────────────────────────
    DB_PROVIDER: 'cf_db',
    
    // ── Proxy Hosting Base URL (Cloudflare Env Var: PROXY_API_URL) ──
    PROXY_API_URL: 'https://ranonex1.alwaysdata.net',
    HF_API_BASE: '',

    // ── Supabase ─────────────────────────────────────────────
    SUPABASE_URL:      '',
    SUPABASE_ANON_KEY: '',

    // ── Appwrite ─────────────────────────────────────────────
    APPWRITE_ENDPOINT:    '',
    APPWRITE_PROJECT:     '',
    APPWRITE_DATABASE_ID: '',

    // (Tokens are securely hidden in the Hugging Face backend)

    // ── Maintenance Mode (Cloudflare Env Var দিয়ে নিয়ন্ত্রণ) ──
    MAINTENANCE_MODE:    false,
    MAINTENANCE_MESSAGE: 'আমরা শীঘ্রই ফিরে আসছি। কিছু technical কাজ চলছে।',

    // ── Frontend Constants ───────────────────────────────────
    CART_KEY:         'fbr_cart',
    DIRECT_ORDER_KEY: 'fbr_direct_order',
    SESSION_KEY:      'fbr_session',
    ADMIN_PATH:       '/admin',

    // ── Feature Flags (Cloudflare Env Var: FEATURE_FLAGS) ─────
    FEATURE_FLAGS_RAW: '',
    FLAG_STUDIO_PIN:   '2026',
    FEATURES:          {"prd":true,"var":true,"fls":true,"cat":true,"mbr":true,"low":true,"pblk":true,"pimp":true,"pvid":true,"pcsv":true,"bnr":true,"bhot":true,"hsec":true,"relp":true,"cshr":true,"tv2":true,"thm":true,"mnt":true,"pkp":true,"acc":true,"pol":true,"team":true,"cart":true,"dir":true,"dz":true,"adn":true,"ado":true,"fun":true,"wa":true,"msg":true,"cod":true,"adv":true,"mfs":true,"cpm":true,"ogw":true,"bnm":true,"cry":true,"web3":true,"prm":true,"ptg":true,"rep":true,"rev":true,"aic":true,"aiv":true,"aio":true,"aig":true,"dair":true,"ord":true,"oblk":true,"ocsv":true,"cour":true,"fpay":true,"spl":true,"inv":true,"trk":true,"frd":true,"kpi":true,"ins":true,"icsv":true,"crm":true,"pxl":true,"seo":true,"ogc":true,"iseo":true,"cmdk":true,"lang":true,"dark":true,"tawk":true,"offl":true,"ctxm":true,"tg":true,"t2f":true,"stf":true,"alog":true,"dev":true,"sql":true,"bkp":true,"cprg":true,"ccss":true,"r2m":true,"hprx":true,"tsal":true,"tid":true,"wrk":true}
};

window.hasFeature = function(code) {
    if (!CONFIG || !CONFIG.FEATURES || !code) return true;
    return CONFIG.FEATURES[code] !== false;
};

window.getImgMain = function(url) {
    var s = String(url || '').trim();
    var i = s.indexOf('#rx_thumb=');
    return i === -1 ? s : s.slice(0, i);
};

window.getImgThumb = function(url) {
    var s = String(url || '').trim();
    var i = s.indexOf('#rx_thumb=');
    if (i === -1) return s;
    try { return decodeURIComponent(s.slice(i + 10)) || s.slice(0, i); } catch (e) { return s.slice(0, i); }
};
