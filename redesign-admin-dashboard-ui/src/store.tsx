import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type {
  Addon, AuthUser, Banner, Brand, BrandColors, Category, CryptoCoin, Customer, CustomerVideo,
  CustomPaymentMethod, FraudReport, LogEntry, MessagingApp, Order, OrderItem, OrderPaymentProof, PayStatus, Perm, Product, Promo, Review,
  Section, Session, Settings, SizeGuide, Staff, Status, Variant, Zone,
} from "./types";
import { isValid } from "./lib/format";
import { d1AdminBatch, d1AdminQuery, d1BatchQuery, deleteR2MediaByUrls, getAdminToken, proxyFetch, recordApiDebug } from "./lib/api";
import { hasFeature, syncRuntimeFeatures } from "./lib/features";
import { MODULES } from "./data/demo";

export interface Coll<T> {
  items: T[];
  add: (x: T) => void;
  update: (id: string, p: Partial<T>) => void;
  remove: (id: string) => void;
  set: (f: (a: T[]) => T[]) => void;
}

export type Lang = "en" | "bn";
interface Toast { id: number; msg: string; kind: "ok" | "err" | "info" }

export const DEFAULT_BRAND_COLORS: BrandColors = {
  primary: "#8b1a1a",
  primary_light: "#b03535",
  primary_dark: "#680000",
  bg: "#fff8f0",
  bg_light: "#fffdf9",
  bg_card: "#ffffff",
  bg_subtle: "#f9f1e7",
  footer_bg: "#1a1a1a",
  border: "#e8ddd0",
  border_light: "#f0e8dc",
  text_dark: "#1a1a1a",
  text_body: "#333333",
  text_muted: "#777777",
};

function readInitialBrandColors(): BrandColors {
  try {
    const raw = typeof window !== "undefined" ? window.CONFIG?.BRAND_COLORS : undefined;
    if (raw) {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (parsed && typeof parsed === "object") {
        return { ...DEFAULT_BRAND_COLORS, ...parsed };
      }
    }
  } catch { }
  return { ...DEFAULT_BRAND_COLORS };
}

export function applyBrandColorsToDom(c: Partial<BrandColors>) {
  if (typeof document === "undefined") return;
  const r = document.documentElement;
  if (c.primary) r.style.setProperty("--primary", c.primary);
  if (c.primary_light) r.style.setProperty("--primary-light", c.primary_light);
  if (c.primary_dark) r.style.setProperty("--primary-dark", c.primary_dark);
}

const INITIAL_SETTINGS: Settings = {
  storeName: "Main Store",
  logo: "",
  favicon: "",
  footer: "",
  whatsapp: "",
  contactEmail: "",
  facebook: "",
  instagram: "",
  youtube: "",
  tiktok: "",
  seoTitle: "",
  seoDesc: "",
  seoKeywords: "",
  seoOgImage: "",
  canonical: "",
  gsc: "",
  cod: true,
  funPromise: true,
  allowWhatsappOrder: true,
  msgOrder: true,
  advanceAmount: 0,
  advanceMode: "manual",
  bkashNumber: "",
  nagadNumber: "",
  binanceManualUid: "",
  gateway: "cloudflare",
  gatewayVersion: "v1",
  gatewayKey: "",
  gatewayKeyV2: "",
  binanceUid: "",
  binanceProxyUrl: "",
  binanceApiKey: "",
  binanceApiSecret: "",
  web3WalletAddress: "",
  usdRate: 120,
  crypto: false,
  cryptoCoins: [],
  customPaymentMethods: [],
  megaSale: { enabled: true, productIds: ["", "", ""], title: "", subtitle: "" },
  supportDock: {
    whatsappEnabled: true,
    whatsapp: "",
    telegramEnabled: false,
    telegram: "",
    callEnabled: false,
    call: "",
    imoEnabled: false,
    imo: "",
    aiEnabled: true,
  },
  messagingApps: [],
  pickup: false,
  pickupAddress: "",
  pickupMap: "",
  tgMainToken: "",
  tgMainChat: "",
  tgMainChats: [],
  tgDraftToken: "",
  tgDraftChat: "",
  tgPickupToken: "",
  tgPickupChat: "",
  notifyNew: true,
  notifyCancel: true,
  notifyReview: true,
  notifyLowStock: true,
  imageProvider: "R2",
  imgbbApiKey: "",
  reviewImgbbKey: "",
  supabaseEdgeUrl: "",
  hfApiUrl: "",
  aiAdminKey: "",
  aiUserKey: "",
  aiModel: "gemini-4-live",
  aiAudioModel: "gemini-3.8-live",
  aiChat: true,
  aiVoice: true,
  aiCompare: true,
  adminCopilot: {
    sop: "সকল প্রোডাক্টে পরিষ্কার, বিশ্বাসযোগ্য ও রূপান্তর-বান্ধব বাংলা/ইংরেজি ব্যবহার করবে। প্রাইসিং সাজেশনের সময় কস্টের ওপর অন্তত ৩০-৩৫% মার্জিন রাখবে এবং অপ্রয়োজনীয় বড় দাবি করবে না।",
    learnedRules: [
      "প্রোডাক্ট ডিসক্রিপশনে সবসময় Key Highlights, Specifications টেবিল, Available Colors/Sizes এবং Delivery Charges সেকশন রাখবে।",
      "ফ্রড চেক হাই/ক্রিটিক্যাল রিস্ক দেখালে অর্ডার কনফার্ম করার আগে কল ভেরিফিকেশনের পরামর্শ দেবে।",
    ],
    defaultLang: "bn",
    templates: [
      {
        id: "tpl-panjabi",
        name: "Premium Panjabi Product Spec",
        scope: "product",
        prompt: "প্রিমিয়াম ফ্যাশন/পাঞ্জাবি স্টাইলে HTML স্পেসিফিকেশন কার্ড বানাও (হিরো অফার, ফ্যাব্রিক হাইলাইটস, কালার সোয়াচ, সাইজ পিল, ডেলিভারি চার্জ ঢাকা ৮০৳ / বাইরে ১৩০৳ ও অর্ডার CTA সহ)।",
      },
      {
        id: "tpl-gadget",
        name: "Gadget / Tech Product Spec",
        scope: "product",
        prompt: "গ্যাজেট/ইলেকট্রনিক্স প্রোডাক্টের জন্য আধুনিক স্পেসিফিকেশন টেবিল, Key Features, বক্সে যা থাকছে, ওয়ারেন্টি নোট ও P-to-P SEO তৈরি করো।",
      },
      {
        id: "tpl-order-triage",
        name: "Daily Order & Fraud Triage",
        scope: "order",
        prompt: "পেন্ডিং অর্ডারগুলো রিস্ক লেভেল (Fraud Check), পেমেন্ট স্ট্যাটাস ও বয়স (24h+) অনুযায়ী সাজিয়ে সংক্ষিপ্ত অ্যাকশন লিস্ট দাও।",
      },
    ],
  },
  repeatEnabled: false,
  repeatType: "Flat",
  repeatValue: 100,
  repeatCap: 0,
  repeatDays: 30,
  repeatMin: 500,
  repeatFreeShip: false,
  lowStockLimit: 5,
  maintenance: false,
  maintenanceMsg: "We are upgrading our store. We will be back shortly!",
  brandColors: readInitialBrandColors(),
  templateVersion: (typeof window !== "undefined" && window.CONFIG?.TEMPLATE_VERSION) || "v2",
  trackingMode: "Smart Fallback",
  metaPixel: "",
  ga4: "",
  gtm: "",
  clarity: "",
  trackingUrl: "",
};

function safeJson<T>(v: unknown, fallback: T): T {
  if (v === null || v === undefined || v === "") return fallback;
  if (typeof v !== "string") return (v as T) ?? fallback;
  try { return JSON.parse(v) as T; } catch { return fallback; }
}

function hashHue(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
  return Math.abs(h);
}

function parseVariantsFromD1(raw: unknown): Variant[] {
  const arr = safeJson<any[]>(raw, []);
  if (!Array.isArray(arr) || !arr.length) {
    return [{ color: "Default", hex: "#111827", variantCode: "", sizes: { Std: 10 }, extraPrices: { Std: 0 } }];
  }
  return arr.map((v) => {
    const color = String(v?.color || v?.colorName || "Default");
    const hex = String(v?.hex || v?.colorHex || "#111827");
    const image = String(v?.image || v?.imageUrl || "");
    const variantCode = String(v?.variantCode || v?.code || "");
    const sizes: Record<string, number> = {};
    const extraPrices: Record<string, number> = {};
    if (Array.isArray(v?.sizes)) {
      v.sizes.forEach((s: any) => {
        const k = String(s?.size || "Std");
        sizes[k] = Number(s?.stock ?? 0);
        extraPrices[k] = Number(s?.extraPrice ?? 0);
      });
    } else if (v?.sizes && typeof v.sizes === "object") {
      Object.entries(v.sizes).forEach(([k, val]) => {
        sizes[k] = Number(val ?? 0);
        extraPrices[k] = 0;
      });
    }
    if (!Object.keys(sizes).length) {
      sizes.Std = 10;
      extraPrices.Std = 0;
    }
    return { color, hex, image: image || undefined, variantCode: variantCode || undefined, sizes, extraPrices };
  });
}

function serializeVariantsForD1(variants: Variant[]) {
  return (variants || []).map((v) => ({
    colorName: v.color,
    colorHex: v.hex,
    imageUrl: v.image || "",
    color: v.color,
    hex: v.hex,
    image: v.image || "",
    variantCode: v.variantCode || "",
    sizes: Object.entries(v.sizes || {}).map(([size, stock]) => ({
      size,
      stock: Number(stock || 0),
      extraPrice: Number(v.extraPrices?.[size] ?? 0),
    })),
  }));
}

function buildCustomers(orders: Order[]): Customer[] {
  const map = new Map<string, Order[]>();
  orders.forEach((o) => {
    const ph = (o.customerPhone || "").trim();
    if (!ph) return;
    const a = map.get(ph) || [];
    a.push(o);
    map.set(ph, a);
  });
  const now = Date.now();
  return [...map.entries()].map(([phone, list]) => {
    const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
    const valid = sorted.filter(isValid);
    const spent = valid.reduce((s, o) => s + o.grand, 0);
    const last = sorted[0].date;
    const first = sorted[sorted.length - 1].date;
    const daysSince = (now - new Date(last).getTime()) / 86400000;
    const firstDays = (now - new Date(first).getTime()) / 86400000;
    let segment: Customer["segment"] = "Regular";
    if (spent >= 14000 || valid.length >= 4) segment = "VIP";
    else if (valid.length >= 2 && daysSince > 60) segment = "At risk";
    else if (valid.length >= 2) segment = "Loyal";
    else if (firstDays <= 30) segment = "New";
    const o = sorted[0];
    return { phone, name: o.customerName, email: sorted.find((x) => x.email)?.email, district: o.district, division: o.division, orders: sorted, valid, spent, first, last, segment };
  }).sort((a, b) => b.spent - a.spent);
}

export interface MasterStatus {
  username: string;
  hasPin: boolean;
  tgConfigured: boolean;
  tgChatMasked: string;
  tgSource: string;
  envLocked: boolean;
}

function useStoreValue() {
  const [brandsList, setBrandsList] = useState<Brand[]>([
    { id: "main", name: "Main Store", slug: "", tagline: "Primary Storefront", color: "#8b1a1a", emoji: "🏪", active: true, seoTitle: "", isMain: true },
  ]);
  const [categoriesList, setCategoriesList] = useState<Category[]>([]);
  const [productsList, setProductsList] = useState<Product[]>([]);
  const [ordersList, setOrdersList] = useState<Order[]>([]);
  const [reviewsList, setReviewsList] = useState<Review[]>([]);
  const [customerVideosList, setCustomerVideosList] = useState<CustomerVideo[]>([]);
  const videosTableReadyRef = useRef<boolean>(false);
  const [promosList, setPromosList] = useState<Promo[]>([]);
  const [zonesList, setZonesList] = useState<Zone[]>([]);
  const [addonsList, setAddonsList] = useState<Addon[]>([]);
  const [bannersList, setBannersList] = useState<Banner[]>([]);
  const [sectionsList, setSectionsList] = useState<Section[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [logsList, setLogsList] = useState<LogEntry[]>([]);
  const [sessionsList, setSessionsList] = useState<Session[]>([]);
  const [settings, setSettingsState] = useState<Settings>(INITIAL_SETTINGS);
  const settingsRef = useRef<Settings>(INITIAL_SETTINGS);
  settingsRef.current = settings;
  const [customCss, setCustomCssState] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [masterStatus, setMasterStatus] = useState<MasterStatus>({
    username: "admin",
    hasPin: false,
    tgConfigured: false,
    tgChatMasked: "",
    tgSource: "env",
    envLocked: false,
  });

  const [themeMode, setThemeMode] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("fbr_admin_theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try { localStorage.setItem("fbr_admin_theme", next); } catch { }
      if (typeof document !== "undefined") {
        document.documentElement.setAttribute("data-admin-theme", next);
      }
      return next;
    });
  }, []);

  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("adm_lang") as Lang) || "en");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pinned, setPinned] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("adm_pins") || "null") || ["rev_total", "ord_total", "aov", "rev_trend", "pay_share", "hours"]; } catch { return []; }
  });

  const toast = useCallback((msg: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3400);
  }, []);

  const log = useCallback((action: string, target: string) => {
    setLogsList((prev) => [
      {
        id: "l" + Date.now() + Math.random(),
        time: new Date().toISOString(),
        actor: authUser?.email || "Master Admin",
        role: authUser?.role === "staff" ? "Staff" : "Master",
        action,
        target,
        ip: "—",
      },
      ...prev,
    ]);
  }, [authUser]);

  const hasPerm = useCallback((mod: string, action: "view" | "create" | "edit" | "delete" = "view"): boolean => {
    if (!authUser || authUser.role !== "staff") return true;
    const perms = authUser.permissions;
    if (Array.isArray(perms)) return perms.includes("*") || perms.includes(mod);
    if (perms && typeof perms === "object") {
      const mp = (perms as Record<string, Perm>)[mod];
      if (!mp) return false;
      if (action === "create") return Boolean(mp.create ?? mp.edit);
      return Boolean(mp[action]);
    }
    return false;
  }, [authUser]);

  // ── Real Data Loader from AlwaysData + Cloudflare D1 ──────────────────────
  const reloadAll = useCallback(async () => {
    if (!getAdminToken()) return;
    setLoading(true);
    try {
      const isStaff = authUser?.role === "staff";
      const safeQ = async (sql: string) => {
        try {
          const [res] = await d1BatchQuery([{ sql }]);
          return res || [];
        } catch (e: any) {
          recordApiDebug({
            method: "POST",
            path: "/d1-query",
            url: "D1 loadAll",
            status: 0,
            ok: false,
            ms: 0,
            error: `${sql.slice(0, 60)}: ${e?.message || "failed"}`,
          });
          return [];
        }
      };

      // Refresh runtime package flags first so locked modules execute zero D1 queries.
      await syncRuntimeFeatures().catch(() => false);

      let ordRows: any[] = [], prodRows: any[] = [], catRows: any[] = [], pcRows: any[] = [];
      let banRows: any[] = [], secRows: any[] = [], zoneRows: any[] = [], promoRows: any[] = [];
      let addonRows: any[] = [], revRows: any[] = [], setRows: any[] = [], brandRows: any[] = [], devRows: any[] = [];

      // Only query D1 tables for features enabled in the active package to avoid
      // leaking or loading locked module data.
      const queries: Array<{ key: string; sql: string }> = [
        { key: "settings", sql: "SELECT * FROM settings WHERE id = 1" },
      ];
      if (hasFeature("ord") || hasFeature("kpi") || hasFeature("crm") || hasFeature("ins")) {
        queries.push({ key: "orders", sql: "SELECT * FROM orders ORDER BY created_at DESC" });
      }
      if (hasFeature("prd") || hasFeature("kpi") || hasFeature("ins")) {
        queries.push({ key: "products", sql: "SELECT * FROM products ORDER BY created_at DESC" });
      }
      if (hasFeature("cat") || hasFeature("prd")) {
        queries.push({ key: "categories", sql: "SELECT * FROM categories ORDER BY sort_order ASC" });
        queries.push({ key: "product_categories", sql: "SELECT * FROM product_categories" });
      }
      if (hasFeature("bnr")) {
        queries.push({ key: "banners", sql: "SELECT * FROM banners ORDER BY sort_order ASC" });
      }
      if (hasFeature("hsec")) {
        queries.push({ key: "home_sections", sql: "SELECT * FROM home_sections ORDER BY sort_order ASC" });
      }
      if (hasFeature("dz")) {
        queries.push({ key: "delivery_zones", sql: "SELECT * FROM delivery_zones" });
      }
      if (hasFeature("prm")) {
        queries.push({ key: "promos", sql: "SELECT * FROM promos ORDER BY created_at DESC" });
      }
      if (hasFeature("adn")) {
        queries.push({ key: "addons", sql: "SELECT * FROM addons" });
      }
      if (hasFeature("rev")) {
        queries.push({ key: "reviews", sql: "SELECT * FROM reviews ORDER BY created_at DESC" });
      }
      if (hasFeature("mbr")) {
        queries.push({ key: "brands", sql: "SELECT * FROM brands ORDER BY sort_order ASC" });
      }

      const byKey: Record<string, any[]> = {};
      try {
        const batch = await d1BatchQuery(queries.map((q) => ({ sql: q.sql })));
        queries.forEach((q, idx) => { byKey[q.key] = batch[idx] || []; });
      } catch {
        const results = await Promise.all(queries.map((q) => safeQ(q.sql)));
        queries.forEach((q, idx) => { byKey[q.key] = results[idx] || []; });
      }
      ordRows = byKey.orders || [];
      prodRows = byKey.products || [];
      catRows = byKey.categories || [];
      pcRows = byKey.product_categories || [];
      banRows = byKey.banners || [];
      secRows = byKey.home_sections || [];
      zoneRows = byKey.delivery_zones || [];
      promoRows = byKey.promos || [];
      addonRows = byKey.addons || [];
      revRows = byKey.reviews || [];
      setRows = byKey.settings || [];
      brandRows = byKey.brands || [];

      if (!isStaff && (hasFeature("dev") || hasFeature("thm") || hasFeature("pxl"))) {
        devRows = await safeQ("SELECT * FROM devtools");
      }

      // 1. Settings & Devtools
      const sr = setRows?.[0] || {};
      const devMap: Record<string, string> = {};
      (devRows || []).forEach((r: any) => {
        if (r?.key_name) devMap[String(r.key_name)] = String(r.value ?? "");
      });

      const aiCfg = safeJson<Record<string, any>>(sr.ai_config, {});
      const themeColors = safeJson<Partial<BrandColors>>(sr.theme_colors || devMap.theme_colors, {});
      const mergedBrandColors: BrandColors = {
        ...readInitialBrandColors(),
        ...themeColors,
      };
      applyBrandColorsToDom(mergedBrandColors);

      const mainChats = safeJson<string[]>(sr.telegram_main_chats, []);
      const trackCfg = safeJson<Record<string, any>>(devMap.tracking_config, {});

      // Check repeat config row in promos
      const repRow = (promoRows || []).find((r: any) => Number(r.is_repeated_config) === 1 || r.code === "__REPEATED_CFG__");

      const nextSettings: Settings = {
        storeName: sr.store_name || INITIAL_SETTINGS.storeName,
        logo: sr.logo_url || "",
        favicon: sr.favicon_url || "",
        footer: sr.footer_text || "",
        whatsapp: sr.whatsapp_number || "",
        contactEmail: sr.support_email || aiCfg.supportEmail || "",
        facebook: sr.facebook_url || "",
        instagram: sr.instagram_url || "",
        youtube: sr.youtube_url || "",
        tiktok: sr.tiktok_url || aiCfg.tiktokUrl || "",
        seoTitle: sr.seo_title || "",
        seoDesc: sr.seo_description || "",
        seoKeywords: sr.seo_keywords || "",
        seoOgImage: sr.seo_og_image || "",
        canonical: sr.site_url || "",
        gsc: sr.google_site_verification || "",
        cod: sr.allow_cod !== undefined ? Boolean(Number(sr.allow_cod)) : true,
        funPromise: sr.enable_fun_checkbox !== undefined ? Boolean(Number(sr.enable_fun_checkbox)) : true,
        allowWhatsappOrder: sr.allow_whatsapp_order !== undefined ? Boolean(Number(sr.allow_whatsapp_order)) : true,
        msgOrder: sr.allow_msg_order !== undefined ? Boolean(Number(sr.allow_msg_order)) : true,
        advanceAmount: Number(sr.advance_amount ?? 0),
        advanceMode: sr.advance_method === "auto" ? "auto" : "manual",
        bkashNumber: sr.bkash_number || "",
        nagadNumber: sr.nagad_number || "",
        binanceManualUid: sr.binance_manual_uid || "",
        gateway: sr.verify_mode || "cloudflare",
        gatewayVersion: sr.gateway_version || "v1",
        gatewayKey: sr.gateway_api_key || "",
        gatewayKeyV2: sr.gateway_api_key_v2 || "",
        binanceUid: sr.binance_pay_uid || "",
        binanceProxyUrl: sr.binance_proxy_url || "",
        binanceApiKey: sr.binance_api_key || "",
        binanceApiSecret: sr.binance_api_secret || "",
        web3WalletAddress: sr.web3_wallet_address || aiCfg.web3WalletAddress || "",
        megaSale: {
          enabled: aiCfg.megaSale?.enabled !== undefined ? Boolean(aiCfg.megaSale.enabled) : true,
          productIds: Array.isArray(aiCfg.megaSale?.productIds)
            ? [String(aiCfg.megaSale.productIds[0] || ""), String(aiCfg.megaSale.productIds[1] || ""), String(aiCfg.megaSale.productIds[2] || "")]
            : ["", "", ""],
          title: String(aiCfg.megaSale?.title || ""),
          subtitle: String(aiCfg.megaSale?.subtitle || ""),
        },
        usdRate: Number(sr.usd_to_bdt_rate || 120),
        crypto: Boolean(sr.binance_pay_uid || sr.binance_manual_uid || sr.binance_api_key || sr.web3_wallet_address || (safeJson<any[]>(sr.crypto_coins, []).length > 0)),
        cryptoCoins: (safeJson<any[]>(sr.crypto_coins, []) || []).map((c: any): CryptoCoin =>
          typeof c === "string"
            ? { symbol: c, name: c, networks: [] }
            : {
              symbol: String(c?.symbol || ""),
              name: String(c?.name || ""),
              networks: Array.isArray(c?.networks)
                ? c.networks.map((n: any) => ({ name: String(n?.name || ""), address: String(n?.address || ""), qr_url: String(n?.qr_url || "") }))
                : [],
            }
        ),
        customPaymentMethods: (safeJson<any[]>(sr.custom_payment_methods, [])?.length
          ? safeJson<any[]>(sr.custom_payment_methods, [])
          : (Array.isArray(aiCfg.customPaymentMethods) ? aiCfg.customPaymentMethods : [])
        ).map((m: any, idx: number): CustomPaymentMethod => ({
          id: String(m?.id || `cpm_${idx}`),
          name: String(m?.name || ""),
          subtitle: String(m?.subtitle || ""),
          photoUrl: String(m?.photoUrl || ""),
          active: m?.active !== false,
          details: Array.isArray(m?.details)
            ? m.details.map((d: any, di: number) => ({
              id: String(d?.id || `dt_${idx}_${di}`),
              header: String(d?.header || ""),
              value: String(d?.value || ""),
              copyable: d?.copyable !== false,
            }))
            : [],
          verifyFields: Array.isArray(m?.verifyFields)
            ? m.verifyFields.map((vf: any, vi: number) => ({
              id: String(vf?.id || `vf_${idx}_${vi}`),
              label: String(vf?.label || ""),
              placeholder: String(vf?.placeholder || ""),
              required: vf?.required !== false,
            }))
            : [],
          screenshotEnabled: Boolean(m?.screenshotEnabled),
          screenshotRequired: Boolean(m?.screenshotRequired),
        })),
        messagingApps: (safeJson<any[]>(sr.messaging_apps, []) || []).map((a: any): MessagingApp => ({
          key: String(a?.key || ""),
          name: String(a?.name || a?.key || ""),
          enabled: Boolean(a?.enabled),
          contact: String(a?.contact || ""),
        })),
        pickup: Boolean(Number(sr.allow_pickup ?? 0)),
        pickupAddress: sr.store_address || "",
        pickupMap: sr.store_map_link || "",
        tgMainToken: sr.telegram_main_bot || "",
        tgMainChat: Array.isArray(mainChats) && mainChats.length ? mainChats.join(", ") : String(sr.telegram_main_chats || ""),
        tgMainChats: Array.isArray(mainChats) ? mainChats : [],
        tgDraftToken: sr.telegram_draft_bot || "",
        tgDraftChat: sr.telegram_draft_chat || "",
        tgPickupToken: sr.pickup_bot_token || "",
        tgPickupChat: sr.pickup_chat_id || "",
        notifyNew: aiCfg.notifyNew !== undefined ? Boolean(aiCfg.notifyNew) : true,
        notifyCancel: aiCfg.notifyCancel !== undefined ? Boolean(aiCfg.notifyCancel) : true,
        notifyReview: aiCfg.notifyReview !== undefined ? Boolean(aiCfg.notifyReview) : true,
        notifyLowStock: aiCfg.notifyLowStock !== undefined ? Boolean(aiCfg.notifyLowStock) : true,
        imageProvider: aiCfg.imageProvider || (sr.review_imgbb_key ? "ImgBB" : "R2"),
        imgbbApiKey: aiCfg.imgbbApiKey || sr.review_imgbb_key || "",
        reviewImgbbKey: sr.review_imgbb_key || "",
        supabaseEdgeUrl: sr.supabase_edge_url || "",
        hfApiUrl: sr.hf_api_url || "",
        // Legacy DB keys are ignored in the UI; runtime Master AI Key comes from server env.
        aiAdminKey: "",
        aiUserKey: "",
        // Strict dual-model policy: only gemini-4-live (page studios) and gemini-3.8-live (live call).
        aiModel: "gemini-4-live",
        aiAudioModel: "gemini-3.8-live",
        maxAiDiscount: aiCfg.maxAiDiscount !== undefined && Number.isFinite(Number(aiCfg.maxAiDiscount))
          ? Math.max(0, Math.min(5000, Math.round(Number(aiCfg.maxAiDiscount))))
          : 50,
        adminCopilot: aiCfg.adminCopilot && typeof aiCfg.adminCopilot === "object"
          ? {
            sop: String(aiCfg.adminCopilot.sop ?? INITIAL_SETTINGS.adminCopilot!.sop),
            learnedRules: Array.isArray(aiCfg.adminCopilot.learnedRules)
              ? aiCfg.adminCopilot.learnedRules.map((x: any) => String(x || "")).filter(Boolean)
              : INITIAL_SETTINGS.adminCopilot!.learnedRules,
            templates: Array.isArray(aiCfg.adminCopilot.templates)
              ? aiCfg.adminCopilot.templates
                .filter((t: any) => t && t.name && t.prompt)
                .map((t: any, idx: number) => ({
                  id: String(t.id || `tpl-${idx + 1}`),
                  name: String(t.name),
                  scope: (["all", "product", "order", "insights", "marketing"].includes(t.scope) ? t.scope : "all") as "all" | "product" | "order" | "insights" | "marketing",
                  prompt: String(t.prompt),
                }))
              : INITIAL_SETTINGS.adminCopilot!.templates,
            defaultLang: aiCfg.adminCopilot.defaultLang === "en" ? "en" : "bn",
          }
          : INITIAL_SETTINGS.adminCopilot,
        supportDock: aiCfg.supportDock && typeof aiCfg.supportDock === "object"
          ? {
            whatsappEnabled: aiCfg.supportDock.whatsappEnabled !== false,
            whatsapp: String(aiCfg.supportDock.whatsapp || sr.whatsapp_number || ""),
            telegramEnabled: Boolean(aiCfg.supportDock.telegramEnabled),
            telegram: String(aiCfg.supportDock.telegram || ""),
            callEnabled: Boolean(aiCfg.supportDock.callEnabled),
            call: String(aiCfg.supportDock.call || ""),
            imoEnabled: Boolean(aiCfg.supportDock.imoEnabled),
            imo: String(aiCfg.supportDock.imo || ""),
            aiEnabled: aiCfg.supportDock.aiEnabled !== false,
          }
          : {
            whatsappEnabled: true,
            whatsapp: String(sr.whatsapp_number || ""),
            telegramEnabled: false,
            telegram: "",
            callEnabled: false,
            call: "",
            imoEnabled: false,
            imo: "",
            aiEnabled: aiCfg.chatEnabled !== false || aiCfg.voiceEnabled !== false,
          },
        aiChat: aiCfg.chatEnabled !== undefined ? Boolean(aiCfg.chatEnabled) : true,
        aiVoice: aiCfg.voiceEnabled !== undefined ? Boolean(aiCfg.voiceEnabled) : true,
        aiCompare: aiCfg.compareEnabled !== undefined ? Boolean(aiCfg.compareEnabled) : true,
        repeatEnabled: repRow ? Boolean(Number(repRow.is_active ?? 1)) : false,
        repeatType: repRow?.rep_type === "percent" || repRow?.rep_type === "Percent" ? "Percent" : "Flat",
        repeatValue: Number(repRow?.rep_value ?? 100),
        repeatCap: Number(repRow?.rep_cap ?? 0),
        repeatDays: Number(repRow?.rep_expiry_days ?? 30),
        repeatMin: Number(repRow?.rep_min_spend ?? 500),
        repeatFreeShip: repRow?.rep_del_reward === "free",
        lowStockLimit: Number(aiCfg.lowStockLimit ?? 5),
        maintenance: Boolean(Number(sr.maintenance_mode ?? (devMap.maintenance_mode === "1" ? 1 : 0))),
        maintenanceMsg: sr.maintenance_message || devMap.maintenance_message || INITIAL_SETTINGS.maintenanceMsg,
        brandColors: mergedBrandColors,
        templateVersion: devMap.template_version || INITIAL_SETTINGS.templateVersion,
        trackingMode: trackCfg.mode || devMap.tracking_mode || "Smart Fallback",
        metaPixel: trackCfg.metaPixel || devMap.meta_pixel_id || "",
        ga4: trackCfg.ga4 || devMap.ga4_measurement_id || "",
        gtm: trackCfg.gtm || devMap.gtm_container_id || "",
        clarity: trackCfg.clarity || devMap.clarity_project_id || "",
        trackingUrl: trackCfg.trackingUrl || devMap.custom_tracking_url || "",
      };
      setSettingsState(nextSettings);
      if (devMap.custom_css !== undefined) setCustomCssState(devMap.custom_css);

      // 2. Brands
      const mainBrand: Brand = {
        id: "main",
        name: nextSettings.storeName || "Main Store",
        slug: "",
        tagline: "Primary Storefront",
        color: mergedBrandColors.primary || "#8b1a1a",
        emoji: "🏪",
        logoUrl: nextSettings.logo || "",
        faviconUrl: nextSettings.favicon || "",
        active: true,
        seoTitle: nextSettings.seoTitle || "",
        isMain: true,
      };
      const subBrands: Brand[] = (brandRows || []).map((b: any) => {
        const tc = safeJson<Record<string, string>>(b.theme_colors, {});
        return {
          id: String(b.id),
          name: String(b.name || b.slug || "Brand"),
          slug: String(b.slug || ""),
          tagline: String(b.tagline || ""),
          color: tc.primary || "#8b1a1a",
          accentColor: tc.accent || tc.primary_light || "#b03535",
          emoji: b.logo_url ? "🏷️" : "🏪",
          logoUrl: b.logo_url || "",
          faviconUrl: b.favicon_url || "",
          active: Boolean(Number(b.is_active ?? 1)),
          seoTitle: b.seo_title || "",
          seoDesc: b.seo_description || "",
          seoKeywords: b.seo_keywords || "",
          seoOgImage: b.seo_og_image || "",
          footerText: b.footer_text || "",
          whatsapp: b.whatsapp_number || "",
          facebook: b.facebook_url || "",
          instagram: b.instagram_url || "",
          youtube: b.youtube_url || "",
          sort: Number(b.sort_order ?? 0),
          isMain: false,
        };
      });
      setBrandsList([mainBrand, ...subBrands.filter((b) => b.id !== "main")]);

      // 3. Categories & Product-Categories map
      const pcMap = new Map<string, string[]>();
      (pcRows || []).forEach((r: any) => {
        const pid = String(r.product_id || "");
        const cid = String(r.category_id || "");
        if (!pid || !cid) return;
        const cur = pcMap.get(pid) || [];
        if (!cur.includes(cid)) cur.push(cid);
        pcMap.set(pid, cur);
      });

      setCategoriesList(
        (catRows || []).map((c: any, idx: number) => ({
          id: String(c.id),
          name: String(c.name || ""),
          icon: String(c.icon_url || c.icon || "🛍️"),
          brandId: c.brand_id ? String(c.brand_id) : "main",
          sort: Number(c.sort_order ?? idx + 1),
          active: Boolean(Number(c.is_active ?? 1)),
          sharedBrandIds: safeJson<string[]>(c.shared_brand_ids, []),
          shareIncludeProducts: Boolean(Number(c.share_include_products ?? 0)),
          shareUrlMode: c.share_url_mode === "main" ? "main" : "brand",
        }))
      );

      // 4. Products
      setProductsList(
        (prodRows || []).map((p: any) => {
          const gallery = safeJson<string[]>(p.gallery_images, []);
          const variants = parseVariantsFromD1(p.variants);
          const id = String(p.id);
          const parsedSg = safeJson<any>(p.size_guide, undefined);
          let productSource: Product["productSource"] = undefined;
          if (p.product_source) {
            const rawSrc = typeof p.product_source === "string" ? p.product_source.trim() : p.product_source;
            if (rawSrc && typeof rawSrc === "object") {
              productSource = {
                url: String(rawSrc.url || ""),
                addedBy: rawSrc.added_by === "ai" || rawSrc.addedBy === "ai" ? "ai" : "admin",
                sourceName: String(rawSrc.source_name || rawSrc.sourceName || ""),
                details: String(rawSrc.details || ""),
              };
            } else if (typeof rawSrc === "string") {
              try {
                const parsedSrc = JSON.parse(rawSrc);
                if (parsedSrc && typeof parsedSrc === "object") {
                  productSource = {
                    url: String(parsedSrc.url || ""),
                    addedBy: parsedSrc.added_by === "ai" || parsedSrc.addedBy === "ai" ? "ai" : "admin",
                    sourceName: String(parsedSrc.source_name || parsedSrc.sourceName || ""),
                    details: String(parsedSrc.details || ""),
                  };
                }
              } catch {
                productSource = { url: /^https?:\/\//i.test(rawSrc) ? rawSrc : "", addedBy: "admin", sourceName: "", details: rawSrc };
              }
            }
          }
          return {
            id,
            name: String(p.name || ""),
            sku: String(p.sku || ""),
            brandId: p.brand_id ? String(p.brand_id) : "main",
            showOnMain: Boolean(Number(p.show_on_main ?? 0)),
            catIds: pcMap.get(id) || [],
            price: Number(p.base_price ?? 0),
            cost: Number(p.cost_price ?? 0),
            flash: Number(p.flash_sale_price ?? 0),
            flashEnd: p.flash_sale_end ? String(p.flash_sale_end) : undefined,
            active: Boolean(Number(p.is_active ?? 1)),
            featured: Boolean(Number(p.is_featured ?? 0)),
            addOnce: Boolean(Number(p.is_add_once ?? 0)),
            emoji: "🛍️",
            hue: hashHue(id + (p.name || "")),
            galleryImages: Array.isArray(gallery) ? gallery : [],
            videoUrl: p.video_url ? String(p.video_url) : "",
            videoType: p.video_type ? String(p.video_type) : "auto",
            model3dUrl: String(p.model_3d_url || parsedSg?._model3dUrl || ""),
            model3dIosUrl: String(p.model_3d_ios_url || parsedSg?._model3dIosUrl || ""),
            desc: String(p.description || ""),
            variants,
            sizeGuide: parsedSg && (parsedSg.enabled || (Array.isArray(parsedSg.columns) && parsedSg.columns.length)) ? parsedSg : undefined,
            productSource,
            tags: String(p.tags || ""),
            seoTitle: String(p.seo_title || ""),
            seoSlug: String(p.slug || ""),
            seoDesc: String(p.seo_description || ""),
            seoKeywords: String(p.seo_keywords || ""),
            views: Number(p.views ?? 0),
            created: String(p.created_at || new Date().toISOString()),
          };
        })
      );

      // 5. Orders
      const phoneCounts = new Map<string, number>();
      (ordRows || []).forEach((o: any) => {
        const ph = String(o.customer_phone || "").trim();
        if (ph) phoneCounts.set(ph, (phoneCounts.get(ph) || 0) + 1);
      });

      setOrdersList(
        (ordRows || []).map((o: any): Order => {
          const rawItems = safeJson<any[]>(o.items, []);
          const items: OrderItem[] = (Array.isArray(rawItems) ? rawItems : []).map((it: any) => ({
            productId: String(it?.productId || it?.id || it?.product_id || ""),
            name: String(it?.name || it?.product_name || "Item"),
            qty: Number(it?.qty || it?.quantity || 1),
            price: Number(it?.price || it?.unit_price || 0),
            color: String(it?.color || it?.colorName || "Default"),
            size: String(it?.size || "Std"),
            image: it?.image || it?.imageUrl || undefined,
            sku: it?.sku || undefined,
          }));
          const rawAddons = safeJson<any[]>(o.addons, []);
          const addons: string[] = (Array.isArray(rawAddons) ? rawAddons : []).map((a: any) =>
            typeof a === "string" ? a : String(a?.name || "")
          ).filter(Boolean);

          const grandNum = Number(o.grand_total ?? o.final_total ?? 0);
          const advNum = Number(o.advance_payable ?? 0);
          const methodStr = String(o.payment_method || "COD");
          const rawSt = String(o.status || "Pending");
          const validStatuses: Status[] = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];
          const status: Status = (validStatuses.includes(rawSt as Status) ? rawSt : "Pending") as Status;
          const rawPay = String(o.payment_status || "Unpaid");
          const isPartialAdvance = advNum > 0 && advNum < grandNum;
          const payStatus: PayStatus =
            rawPay.toLowerCase().includes("advance")
              ? "Advance Paid"
              : rawPay === "Paid"
                ? (isPartialAdvance && status !== "Delivered" && /cod|hybrid/i.test(methodStr) ? "Advance Paid" : "Paid")
                : "Unpaid";
          const ph = String(o.customer_phone || "").trim();

          return {
            id: String(o.id),
            orderGroupId: o.order_group_id ? String(o.order_group_id) : undefined,
            date: String(o.created_at || new Date().toISOString()),
            customerPhone: ph,
            customerName: String(o.customer_name || "Customer"),
            email: o.customer_email ? String(o.customer_email) : undefined,
            division: String(o.division || ""),
            district: String(o.district || ""),
            upazila: String(o.upazila || ""),
            address: String(o.address || ""),
            items: items.length ? items : [{ productId: "", name: "Order Item", qty: 1, price: Number(o.grand_total || 0), color: "Default", size: "Std" }],
            subtotal: Number(o.subtotal ?? o.cart_total ?? o.grand_total ?? 0),
            promoCode: o.promo_code ? String(o.promo_code) : undefined,
            promoDiscount: Number(o.promo_discount ?? o.discount ?? 0),
            deliveryCharge: Number(o.delivery_charge ?? 0),
            deliveryDiscount: Number(o.delivery_discount ?? 0),
            addons,
            addonTotal: Number(o.addon_total ?? 0),
            grand: grandNum,
            advance: advNum,
            method: methodStr,
            trxId: o.payment_trx_id || o.transaction_id || undefined,
            sender: o.payment_sender || undefined,
            paymentProof: safeJson<OrderPaymentProof | undefined>(o.payment_proof, undefined),
            payStatus,
            status,
            type: o.order_type === "pickup" ? "pickup" : "delivery",
            brandId: o.brand_id ? String(o.brand_id) : "main",
            source: String(o.traffic_source || o.source || "Direct"),
            device: String(o.device_type || "Mobile"),
            failed: rawPay.toLowerCase().includes("fail"),
            cancelReason: o.cancel_reason ? String(o.cancel_reason) : undefined,
            isRepeat: (phoneCounts.get(ph) || 0) > 1,
            note: o.admin_note || o.customer_note || undefined,
            courierName: o.courier_name ? String(o.courier_name) : undefined,
            trackingNumber: o.tracking_number ? String(o.tracking_number) : undefined,
            trackingUrl: o.tracking_url ? String(o.tracking_url) : undefined,
            ...(() => {
              const fc = safeJson<FraudReport | null>(o.fraud_check_data, null);
              const lvl = String(o.fraud_risk_level || fc?.primaryCondition?.riskLevel || "");
              return { fraudCheck: fc, fraudRiskLevel: lvl || undefined };
            })(),
          };
        })
      );

      // 6. Banners (parse JSON link_url for area hotspots & outbound URL flags)
      const parseBannerLink = (rawVal: any) => {
        const raw = String(rawVal || "").trim();
        if (raw.startsWith("{") && raw.endsWith("}")) {
          try {
            const obj = JSON.parse(raw);
            if (obj && typeof obj === "object") {
              const t = String(obj.type || "").toLowerCase();
              const isArea = t === "area";
              return {
                link: String(obj.url || ""),
                linkType: isArea ? (obj.outbound ? "external" : "area") : (t === "external" || t === "outbound" || obj.outbound ? "external" : "url"),
                areaX: obj.x !== undefined ? Number(obj.x) : undefined,
                areaY: obj.y !== undefined ? Number(obj.y) : undefined,
                areaW: obj.w !== undefined ? Number(obj.w) : undefined,
                areaH: obj.h !== undefined ? Number(obj.h) : undefined,
              };
            }
          } catch { }
        }
        return { link: raw, linkType: "url", areaX: undefined, areaY: undefined, areaW: undefined, areaH: undefined };
      };
      setBannersList(
        (banRows || []).map((b: any, idx: number): Banner => {
          const parsedLink = parseBannerLink(b.link_url);
          return {
            id: String(b.id),
            title: String(b.title || ""),
            subtitle: String(b.subtitle || ""),
            imageUrl: b.image_url ? String(b.image_url) : "",
            brandId: b.brand_id ? String(b.brand_id) : "main",
            hue: hashHue(String(b.id || idx)),
            link: parsedLink.link,
            linkType: parsedLink.linkType || (b.link_type ? String(b.link_type) : "url"),
            areaX: parsedLink.areaX ?? (b.area_x !== undefined ? Number(b.area_x) : undefined),
            areaY: parsedLink.areaY ?? (b.area_y !== undefined ? Number(b.area_y) : undefined),
            areaW: parsedLink.areaW ?? (b.area_w !== undefined ? Number(b.area_w) : undefined),
            areaH: parsedLink.areaH ?? (b.area_h !== undefined ? Number(b.area_h) : undefined),
            sort: Number(b.sort_order ?? idx + 1),
            active: Boolean(Number(b.is_active ?? 1)),
            impressions: Number(b.impressions ?? 0),
            clicks: Number(b.clicks ?? 0),
          };
        })
      );

      // 7. Home Sections
      setSectionsList(
        (secRows || []).map((s: any, idx: number): Section => {
          const rawT = String(s.type || s.section_type || "category").toLowerCase();
          const type: Section["type"] =
            rawT === "custom" ? "Custom" : rawT.includes("all") ? "All Products" : "Category";
          return {
            id: String(s.id),
            title: String(s.title || ""),
            type,
            brandId: s.brand_id ? String(s.brand_id) : "main",
            catId: s.category_id ? String(s.category_id) : undefined,
            productIds: safeJson<string[]>(s.product_ids, []),
            max: Number(s.max_products ?? 10) || 10,
            sort: Number(s.sort_order ?? s.display_order ?? idx + 1),
            active: Boolean(Number(s.is_active ?? 1)),
          };
        })
      );

      // 8. Delivery Zones
      setZonesList(
        (zoneRows || []).map((z: any): Zone => {
          let dists = safeJson<string[]>(z.districts, []);
          if (!Array.isArray(dists) && typeof z.districts === "string") {
            dists = z.districts.split(",").map((x: string) => x.trim()).filter(Boolean);
          }
          return {
            id: String(z.id),
            name: String(z.zone_name || z.name || ""),
            charge: Number(z.charge ?? 0),
            districts: Array.isArray(dists) ? dists : [],
          };
        })
      );

      // 9. Promos
      setPromosList(
        (promoRows || [])
          .filter((p: any) => Number(p.is_repeated_config) !== 1 && p.code !== "__REPEATED_CFG__")
          .map((p: any): Promo => ({
            id: String(p.id),
            code: String(p.code || ""),
            visibility: String(p.type || "public").toLowerCase() === "private" ? "Private" : "Public",
            discountType: String(p.disc_type || "flat").toLowerCase().startsWith("perc") ? "Percent" : "Flat",
            value: Number(p.disc_val ?? p.discount ?? 0),
            cap: p.max_cap ? Number(p.max_cap) : undefined,
            usageLimit: p.usage_limit ? Number(p.usage_limit) : undefined,
            expiry: p.expires_at ? String(p.expires_at) : undefined,
            minSpend: Number(p.min_spend ?? 0),
            freeDelivery: p.del_reward === "free",
            delReward: String(p.del_reward || "none"),
            delDiscAmount: p.del_disc_amount ? Number(p.del_disc_amount) : undefined,
            delDiscCap: p.del_disc_cap ? Number(p.del_disc_cap) : undefined,
            applicableProducts: safeJson<string[]>(p.applicable_products, []),
            applicableCategories: safeJson<string[]>(p.applicable_categories, []),
            applicableDistricts: safeJson<string[]>(p.applicable_districts, []),
            applicablePayments: safeJson<string[]>(p.applicable_payments, []),
            brandId: p.brand_id ? String(p.brand_id) : "all",
            active: Boolean(Number(p.is_active ?? 1)),
            note: String(p.note || ""),
          }))
      );

      // 10. Addons
      setAddonsList(
        (addonRows || []).map((a: any): Addon => ({
          id: String(a.id),
          icon: String(a.icon || "🎁"),
          name: String(a.name || ""),
          price: Number(a.price ?? 0),
          active: Boolean(Number(a.is_active ?? 1)),
        }))
      );

      // 11. Reviews
      setReviewsList(
        (revRows || []).map((r: any): Review => ({
          id: String(r.id),
          productId: String(r.product_id || ""),
          name: String(r.customer_name || "Customer"),
          phone: r.customer_phone ? String(r.customer_phone) : undefined,
          rating: Number(r.rating ?? 5),
          text: String(r.review_text || ""),
          image: r.review_image ? String(r.review_image) : undefined,
          date: String(r.created_at || new Date().toISOString()),
          approved: Boolean(Number(r.is_approved ?? 0)),
          hasPhoto: Boolean(r.review_image),
        }))
      );

      // 11b. Customer Video Reviews (auto-creates table lazily so existing stores never break)
      if (hasFeature("rev")) {
        try {
          if (!videosTableReadyRef.current) {
            await d1AdminQuery(
              "CREATE TABLE IF NOT EXISTS customer_videos (id TEXT PRIMARY KEY, title TEXT NOT NULL, video_url TEXT NOT NULL, sort_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP)"
            );
            videosTableReadyRef.current = true;
          }
          const vRows = await safeQ("SELECT id, title, video_url, sort_order, is_active, created_at FROM customer_videos ORDER BY sort_order ASC, created_at DESC");
          setCustomerVideosList(
            (vRows || []).map((v: any, idx: number): CustomerVideo => ({
              id: String(v.id),
              title: String(v.title || ""),
              videoUrl: String(v.video_url || ""),
              sort: Number(v.sort_order ?? idx + 1),
              active: Boolean(Number(v.is_active ?? 1)),
              createdAt: v.created_at ? String(v.created_at) : undefined,
            }))
          );
        } catch {
          setCustomerVideosList([]);
        }
      }

      // 12. Master Admin Only: Staff, Active Sessions, Master Status, Audit Logs
      if (!isStaff && hasFeature("stf")) {
        const [stRes, sessRes, statRes, logRes] = await Promise.all([
          proxyFetch("/staff", { action: "list" }).catch(() => null),
          proxyFetch("/master-security", { action: "list_sessions" }).catch(() => null),
          proxyFetch("/master-security", { action: "status" }).catch(() => null),
          proxyFetch("/staff-logs", { limit: 200 }).catch(() => null),
        ]);

        if (stRes?.success && Array.isArray(stRes.staff)) {
          setStaffList(
            stRes.staff.map((s: any): Staff => {
              const rawP = s.permissions || {};
              const perms: Record<string, Perm> = {};
              MODULES.forEach((m) => {
                const mp = rawP[m] || {};
                perms[m] = {
                  view: Boolean(mp.view),
                  create: Boolean(mp.create ?? mp.edit),
                  edit: Boolean(mp.edit),
                  delete: Boolean(mp.delete),
                };
              });
              return {
                id: String(s.id),
                name: String(s.name || ""),
                email: String(s.email || ""),
                tg: String(s.telegram_chat_id || ""),
                perms,
                lastLogin: s.last_login ? String(s.last_login) : "",
                active: Boolean(s.is_active ?? true),
              };
            })
          );
        }

        if (sessRes?.success && Array.isArray(sessRes.sessions)) {
          setSessionsList(
            sessRes.sessions.map((s: any): Session => ({
              id: String(s.jti),
              who: String(s.sub || "Admin"),
              role: s.role === "master_admin" ? "Master" : "Staff",
              ip: String(s.ip || ""),
              device: String(s.ua_label || "Browser"),
              expires: s.expires_at ? new Date(Number(s.expires_at)).toISOString() : new Date().toISOString(),
              isCurrent: Boolean(s.is_current),
            }))
          );
        }

        if (statRes?.success && statRes.data) {
          const d = statRes.data;
          setMasterStatus({
            username: String(d.username || "admin"),
            hasPin: Boolean(d.has_pin),
            tgConfigured: Boolean(d.telegram?.configured),
            tgChatMasked: String(d.telegram?.master_chat_masked || ""),
            tgSource: String(d.telegram?.source || "env"),
            envLocked: Boolean(d.telegram?.env_locked),
          });
        }

        if (logRes?.success && Array.isArray(logRes.logs)) {
          setLogsList(
            logRes.logs.map((l: any, idx: number): LogEntry => ({
              id: String(l.id || "log_" + idx),
              time: String(l.time || l.created_at || new Date().toISOString()),
              actor: String(l.actor || "admin"),
              role: l.role === "master_admin" ? "Master" : String(l.role || "Staff"),
              action: String(l.action || ""),
              target: String(l.target || "") + (l.details ? ` (${l.details})` : ""),
              details: l.details ? String(l.details) : undefined,
              ip: String(l.ip || ""),
            }))
          );
        }
      }
    } catch (err: any) {
      toast(err?.message || "Failed to load store data", "err");
    } finally {
      setLoading(false);
    }
  }, [authUser, toast]);

  useEffect(() => {
    if (authUser && getAdminToken()) {
      reloadAll();
    }
  }, [authUser, reloadAll]);

  // ── Collection Wrappers with Real AlwaysData + D1 Persistence ──────────────
  const saveBrandViaD1AdminQuery = useCallback(async (payload: Record<string, any>) => {
    const action = String(payload.action || "save").toLowerCase();

    if (action === "delete") {
      const brandId = String(payload.id || "").trim();
      if (!brandId) return { success: false, error: "Brand ID required" };
      await d1AdminQuery("UPDATE products SET brand_id = NULL, show_on_main = 0 WHERE brand_id = ?", [brandId]).catch(() => {});
      await d1AdminQuery("UPDATE categories SET brand_id = NULL WHERE brand_id = ?", [brandId]).catch(() => {});
      await d1AdminQuery("DELETE FROM banners WHERE brand_id = ?", [brandId]).catch(() => {});
      await d1AdminQuery("DELETE FROM home_sections WHERE brand_id = ?", [brandId]).catch(() => {});
      await d1AdminQuery("UPDATE promos SET brand_id = NULL WHERE brand_id = ?", [brandId]).catch(() => {});
      await d1AdminQuery("DELETE FROM brand_slug_history WHERE brand_id = ?", [brandId]).catch(() => {});
      await d1AdminQuery("DELETE FROM brands WHERE id = ?", [brandId]);
      return { success: true };
    }

    const name = String(payload.name || "").trim();
    const rawSlug = String(payload.slug || name).toLowerCase().trim();
    const slug = rawSlug.replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
    if (!name) return { success: false, error: "ব্র্যান্ডের নাম দেওয়া আবশ্যক।" };
    if (!slug) return { success: false, error: "ব্র্যান্ডের URL পাথ (slug) দেওয়া আবশ্যক।" };

    // Auto-create brands table & any missing columns on older D1 schemas before writing
    await d1AdminQuery(
      `CREATE TABLE IF NOT EXISTS brands (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        tagline TEXT DEFAULT '', logo_url TEXT DEFAULT '', favicon_url TEXT DEFAULT '',
        theme_colors TEXT DEFAULT '{}', seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '',
        seo_keywords TEXT DEFAULT '', seo_og_image TEXT DEFAULT '', footer_text TEXT DEFAULT '',
        settings_override TEXT DEFAULT '{}', is_active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`
    ).catch(() => {});
    try {
      const colsRows: any[] = await d1AdminQuery("PRAGMA table_info(brands)");
      const existing = new Set((colsRows || []).map((r) => String(r?.name || "").toLowerCase()));
      const requiredCols: [string, string][] = [
        ["slug", "TEXT DEFAULT ''"],
        ["name", "TEXT DEFAULT ''"],
        ["tagline", "TEXT DEFAULT ''"],
        ["logo_url", "TEXT DEFAULT ''"],
        ["favicon_url", "TEXT DEFAULT ''"],
        ["theme_colors", "TEXT DEFAULT '{}'"],
        ["seo_title", "TEXT DEFAULT ''"],
        ["seo_description", "TEXT DEFAULT ''"],
        ["seo_keywords", "TEXT DEFAULT ''"],
        ["seo_og_image", "TEXT DEFAULT ''"],
        ["footer_text", "TEXT DEFAULT ''"],
        ["settings_override", "TEXT DEFAULT '{}'"],
        ["is_active", "INTEGER DEFAULT 1"],
        ["sort_order", "INTEGER DEFAULT 0"],
        ["created_at", "TEXT DEFAULT CURRENT_TIMESTAMP"],
      ];
      for (const [col, def] of requiredCols) {
        if (!existing.has(col)) {
          await d1AdminQuery(`ALTER TABLE brands ADD COLUMN ${col} ${def}`).catch(() => {});
        }
      }
    } catch {}

    let brandId = String(payload.id || "").trim();
    const dupRows: any[] = await d1AdminQuery("SELECT id FROM brands WHERE lower(slug) = ? LIMIT 1", [slug]).catch(() => []);
    if (dupRows?.length && String(dupRows[0].id) !== brandId) {
      return { success: false, error: `"${slug}" পাথটি ইতিমধ্যে অন্য ব্র্যান্ডে ব্যবহৃত হচ্ছে।` };
    }

    const themeColors = typeof payload.theme_colors === "string"
      ? payload.theme_colors
      : JSON.stringify(payload.theme_colors && typeof payload.theme_colors === "object" ? payload.theme_colors : {});
    const ovObj: Record<string, any> = payload.settings_override && typeof payload.settings_override === "object"
      ? { ...payload.settings_override }
      : {};
    for (const k of ["whatsapp_number", "facebook_url", "instagram_url", "youtube_url", "tiktok_url", "support_email"]) {
      if (payload[k] !== undefined) ovObj[k] = payload[k];
    }
    const settingsOverride = typeof payload.settings_override === "string"
      ? payload.settings_override
      : JSON.stringify(ovObj);
    const isActive = payload.is_active === undefined ? 1 : (payload.is_active ? 1 : 0);
    const sortOrder = Number.isFinite(Number(payload.sort_order)) ? Number(payload.sort_order) : 0;

    if (brandId) {
      await d1AdminQuery(
        `UPDATE brands SET
          slug = ?, name = ?, tagline = ?, logo_url = ?, favicon_url = ?,
          theme_colors = ?, seo_title = ?, seo_description = ?, seo_keywords = ?,
          seo_og_image = ?, footer_text = ?, settings_override = ?,
          is_active = ?, sort_order = ?
         WHERE id = ?`,
        [
          slug, name, String(payload.tagline || ""), String(payload.logo_url || ""), String(payload.favicon_url || ""),
          themeColors, String(payload.seo_title || ""), String(payload.seo_description || ""), String(payload.seo_keywords || ""),
          String(payload.seo_og_image || ""), String(payload.footer_text || ""), settingsOverride,
          isActive, sortOrder, brandId,
        ]
      );
    } else {
      brandId = "brand_" + Date.now();
      await d1AdminQuery(
        `INSERT INTO brands (
          id, slug, name, tagline, logo_url, favicon_url,
          theme_colors, seo_title, seo_description, seo_keywords,
          seo_og_image, footer_text, settings_override,
          is_active, sort_order, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [
          brandId, slug, name, String(payload.tagline || ""), String(payload.logo_url || ""), String(payload.favicon_url || ""),
          themeColors, String(payload.seo_title || ""), String(payload.seo_description || ""), String(payload.seo_keywords || ""),
          String(payload.seo_og_image || ""), String(payload.footer_text || ""), settingsOverride,
          isActive, sortOrder,
        ]
      );
    }

    return { success: true, brand: { id: brandId, slug, name } };
  }, []);

  const saveBrandToApi = useCallback(async (payload: Record<string, any>) => {
    // Priority 1: Same-origin Cloudflare Pages /api/brands (handles slug history & edge cache purge)
    const tok = getAdminToken();
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (tok) headers["Authorization"] = "Bearer " + tok;
      const r = await fetch("/api/brands", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      if (r.status !== 401 && r.status !== 404) {
        const j = await r.json().catch(() => null);
        if (j && typeof j.success === "boolean") return j;
      }
    } catch {
      // Fall through to browser-signed /admin-query fallback below
    }
    // Priority 2: Direct D1 write via AlwaysData /admin-query (avoids stale Go binary /brands SQL
    // and sends the browser's exact User-Agent so Go proxy UAHash session checks always pass).
    return saveBrandViaD1AdminQuery(payload);
  }, [saveBrandViaD1AdminQuery]);

  const brands: Coll<Brand> = useMemo(() => ({
    items: brandsList,
    set: setBrandsList,
    add: (b) => {
      setBrandsList((prev) => [...prev, b]);
      saveBrandToApi({
        action: "save",
        id: b.id.startsWith("b_") ? "" : b.id,
        name: b.name,
        slug: b.slug,
        tagline: b.tagline,
        logo_url: b.logoUrl || "",
        favicon_url: b.faviconUrl || "",
        theme_colors: { primary: b.color, accent: b.accentColor || b.color },
        footer_text: b.footerText || "",
        whatsapp_number: b.whatsapp || "",
        facebook_url: b.facebook || "",
        instagram_url: b.instagram || "",
        youtube_url: b.youtube || "",
        seo_title: b.seoTitle || "",
        seo_description: b.seoDesc || "",
        seo_keywords: b.seoKeywords || "",
        seo_og_image: b.seoOgImage || "",
        is_active: b.active ? 1 : 0,
        sort_order: b.sort ?? brandsList.length,
      }).then((res) => {
        if (!res?.success) {
          // Roll back optimistic ghost brand so the UI never pretends an unsaved brand exists
          setBrandsList((prev) => prev.filter((x) => x.id !== b.id));
          toast(res?.error || "Brand save failed — ডাটাবেজে সেভ হয়নি!", "err");
        } else if (res.brand?.id) {
          setBrandsList((prev) => prev.map((x) => (x.id === b.id ? { ...x, id: String(res.brand.id), slug: String(res.brand.slug || x.slug) } : x)));
        }
      }).catch((e) => {
        setBrandsList((prev) => prev.filter((x) => x.id !== b.id));
        toast(e?.message || "Brand save failed — ডাটাবেজে সেভ হয়নি!", "err");
      });
    },
    update: (id, p) => {
      const prevSnapshot = brandsList;
      const curBase = prevSnapshot.find((i) => i.id === id);
      const nextList = prevSnapshot.map((i) => (i.id === id ? { ...i, ...p } : i));
      const cur = nextList.find((i) => i.id === id);
      setBrandsList(nextList);
      if (cur && !cur.isMain) {
        saveBrandToApi({
          action: "save",
          id: cur.id,
          name: cur.name,
          slug: cur.slug,
          tagline: cur.tagline,
          logo_url: cur.logoUrl || "",
          favicon_url: cur.faviconUrl || "",
          theme_colors: { primary: cur.color, accent: cur.accentColor || cur.color },
          footer_text: cur.footerText || "",
          whatsapp_number: cur.whatsapp || "",
          facebook_url: cur.facebook || "",
          instagram_url: cur.instagram || "",
          youtube_url: cur.youtube || "",
          seo_title: cur.seoTitle || "",
          seo_description: cur.seoDesc || "",
          seo_keywords: cur.seoKeywords || "",
          seo_og_image: cur.seoOgImage || "",
          is_active: cur.active ? 1 : 0,
          sort_order: cur.sort ?? 0,
        }).then((res) => {
          if (!res?.success) {
            if (curBase) {
              setBrandsList((curr) => curr.map((x) => (x.id === id ? curBase : x)));
            }
            toast(res?.error || "Brand update failed", "err");
          }
        }).catch((e) => {
          if (curBase) {
            setBrandsList((curr) => curr.map((x) => (x.id === id ? curBase : x)));
          }
          toast(e?.message || "Brand update failed", "err");
        });
      }
    },
    remove: (id) => {
      const removed = brandsList.find((i) => i.id === id);
      setBrandsList((prev) => prev.filter((i) => i.id !== id));
      saveBrandToApi({ action: "delete", id }).then((res) => {
        if (!res?.success) {
          if (removed) setBrandsList((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, removed]));
          toast(res?.error || "Brand delete failed", "err");
        }
      }).catch((e) => {
        if (removed) setBrandsList((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, removed]));
        toast(e?.message || "Brand delete failed", "err");
      });
    },
  }), [brandsList, saveBrandToApi, toast]);

  const categories: Coll<Category> = useMemo(() => ({
    items: categoriesList,
    set: setCategoriesList,
    add: (c) => {
      const id = c.id || ("cat_" + Date.now());
      const next = { ...c, id };
      setCategoriesList((prev) => [...prev, next]);
      d1AdminQuery(
        "INSERT INTO categories (id, name, icon_url, sort_order, is_active, brand_id, shared_brand_ids, share_include_products, share_url_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          next.name,
          next.icon || "🛍️",
          next.sort || 1,
          next.active ? 1 : 0,
          next.brandId && next.brandId !== "main" ? next.brandId : null,
          JSON.stringify(next.sharedBrandIds || []),
          next.shareIncludeProducts ? 1 : 0,
          next.shareUrlMode || "brand",
        ]
      ).catch(() =>
        d1AdminQuery(
          "INSERT INTO categories (id, name, icon_url, sort_order, is_active, brand_id) VALUES (?, ?, ?, ?, ?, ?)",
          [id, next.name, next.icon || "🛍️", next.sort || 1, next.active ? 1 : 0, next.brandId && next.brandId !== "main" ? next.brandId : null]
        )
      ).catch((e) => toast(e.message, "err"));
    },
    update: (id, p) => {
      setCategoriesList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...p } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          d1AdminQuery(
            "UPDATE categories SET name = ?, icon_url = ?, sort_order = ?, is_active = ?, brand_id = ?, shared_brand_ids = ?, share_include_products = ?, share_url_mode = ? WHERE id = ?",
            [
              cur.name,
              cur.icon || "🛍️",
              cur.sort || 1,
              cur.active ? 1 : 0,
              cur.brandId && cur.brandId !== "main" ? cur.brandId : null,
              JSON.stringify(cur.sharedBrandIds || []),
              cur.shareIncludeProducts ? 1 : 0,
              cur.shareUrlMode || "brand",
              id,
            ]
          ).catch(() =>
            d1AdminQuery(
              "UPDATE categories SET name = ?, icon_url = ?, sort_order = ?, is_active = ?, brand_id = ? WHERE id = ?",
              [cur.name, cur.icon || "🛍️", cur.sort || 1, cur.active ? 1 : 0, cur.brandId && cur.brandId !== "main" ? cur.brandId : null, id]
            )
          ).catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      setCategoriesList((prev) => prev.filter((i) => i.id !== id));
      d1AdminBatch([
        { sql: "DELETE FROM product_categories WHERE category_id = ?", params: [id] },
        { sql: "DELETE FROM categories WHERE id = ?", params: [id] },
      ]).catch((e) => toast(e.message, "err"));
    },
  }), [categoriesList, toast]);

  const serializeProductPayload = (p: Product) => {
    const sgPayload = (p.sizeGuide || p.model3dUrl || p.model3dIosUrl)
      ? JSON.stringify({
        ...(p.sizeGuide || { enabled: false, title: "", columns: [], rows: [] }),
        _model3dUrl: p.model3dUrl || "",
        _model3dIosUrl: p.model3dIosUrl || "",
      })
      : "";
    return {
      id: p.id,
      name: p.name,
      description: p.desc || "",
      base_price: Number(p.price || 0),
      cost_price: Number(p.cost || 0),
      flash_sale_price: Number(p.flash || 0),
      flash_sale_end: p.flash > 0 && p.flashEnd ? p.flashEnd : null,
      gallery_images: p.galleryImages || [],
      video_url: p.videoUrl || "",
      video_type: p.videoType || "auto",
      model_3d_url: p.model3dUrl || "",
      model_3d_ios_url: p.model3dIosUrl || "",
      sku: p.sku || "",
      variants: serializeVariantsForD1(p.variants),
      size_guide: sgPayload,
      is_active: p.active ? 1 : 0,
      is_featured: p.featured ? 1 : 0,
      is_add_once: p.addOnce ? 1 : 0,
      tags: p.tags || "",
      seo_keywords: p.seoKeywords || p.tags || "",
      seo_title: p.seoTitle || "",
      seo_description: p.seoDesc || "",
      slug: p.seoSlug || "",
      brand_id: p.brandId && p.brandId !== "main" ? p.brandId : null,
      show_on_main: p.brandId && p.brandId !== "main" && p.showOnMain ? 1 : 0,
      product_source: p.productSource && (p.productSource.url?.trim() || p.productSource.sourceName?.trim() || p.productSource.details?.trim())
        ? {
          url: (p.productSource.url || "").trim(),
          added_by: p.productSource.addedBy === "ai" ? "ai" : "admin",
          source_name: (p.productSource.sourceName || "").trim(),
          details: (p.productSource.details || "").trim(),
        }
        : null,
      category_ids: p.catIds || [],
    };
  };

  const products: Coll<Product> = useMemo(() => ({
    items: productsList,
    set: setProductsList,
    add: (p) => {
      setProductsList((prev) => [p, ...prev]);
      proxyFetch("/add-product", serializeProductPayload(p)).then((res) => {
        if (!res?.success) toast(res?.error || "Product add failed", "err");
        else if (res.id && res.id !== p.id) {
          setProductsList((prev) => prev.map((x) => (x.id === p.id ? { ...x, id: String(res.id) } : x)));
        }
      }).catch((e) => toast(e.message, "err"));
    },
    update: (id, patch) => {
      setProductsList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...patch } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          proxyFetch("/update-product", serializeProductPayload(cur)).then((res) => {
            if (!res?.success) toast(res?.error || "Product update failed", "err");
          }).catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      const target = productsList.find((i) => i.id === id);
      // Gather all media URLs/HTML from the deleted product so R2 orphans are cleaned even
      // when proxyFetch routes /delete-product through AlwaysData instead of CF Pages directly.
      const mediaUrls: string[] = [];
      if (target) {
        if (Array.isArray(target.galleryImages)) {
          target.galleryImages.forEach((u) => { if (u) mediaUrls.push(String(u)); });
        }
        if (Array.isArray(target.variants)) {
          target.variants.forEach((v) => { if (v?.image) mediaUrls.push(String(v.image)); });
        }
        if (target.videoUrl) mediaUrls.push(String(target.videoUrl));
        if (target.model3dUrl) mediaUrls.push(String(target.model3dUrl));
        if (target.model3dIosUrl) mediaUrls.push(String(target.model3dIosUrl));
        if (target.desc) mediaUrls.push(String(target.desc));
      }

      setProductsList((prev) => prev.filter((i) => i.id !== id));
      proxyFetch("/delete-product", { id }).then((res) => {
        if (!res?.success) {
          toast(res?.error || "Product delete failed", "err");
          return;
        }
        if (mediaUrls.length > 0) {
          deleteR2MediaByUrls(mediaUrls)
            .then((r2) => {
              if (r2?.deletedCount > 0) {
                toast(`R2 থেকে ${r2.deletedCount}টি unused মিডিয়া ডিলিট হয়েছে`, "ok");
              }
            })
            .catch(() => {});
        }
      }).catch((e) => toast(e.message, "err"));
    },
  }), [productsList, toast]);

  const orders: Coll<Order> = useMemo(() => ({
    items: ordersList,
    set: setOrdersList,
    add: (o) => setOrdersList((prev) => [o, ...prev]),
    update: (id, patch) => {
      setOrdersList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...patch } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          const upData: Record<string, any> = {};
          if (patch.status !== undefined) upData.status = cur.status;
          if (patch.payStatus !== undefined) upData.payment_status = cur.payStatus;
          if (patch.advance !== undefined) upData.advance_payable = cur.advance;
          if (patch.trxId !== undefined) upData.payment_trx_id = cur.trxId;
          if (Object.keys(upData).length > 0) {
            const allowRepeat = hasFeature("rep");
            proxyFetch<{ success?: boolean; generated_coupon?: any }>("/update-order", { id, upData, allow_repeat_reward: allowRepeat })
              .then((res) => {
                const gc = res?.generated_coupon;
                if (allowRepeat && gc?.code) {
                  toast(`Repeat reward coupon ready: ${gc.code}`, "ok");
                  setPromosList((pPrev) => {
                    const createdPromo: Promo = {
                      id: String(gc.id),
                      code: String(gc.code),
                      visibility: "Private",
                      discountType: gc.discountType === "Percent" ? "Percent" : "Flat",
                      value: Number(gc.value ?? 0),
                      cap: gc.cap ? Number(gc.cap) : undefined,
                      usageLimit: Number(gc.usageLimit ?? 1),
                      expiry: gc.expiry ? String(gc.expiry) : undefined,
                      minSpend: Number(gc.minSpend ?? 0),
                      freeDelivery: Boolean(gc.freeDelivery),
                      delReward: String(gc.delReward || "none"),
                      applicableProducts: [],
                      applicableCategories: [],
                      applicableDistricts: [],
                      applicablePayments: [],
                      brandId: String(gc.brandId || "all"),
                      active: true,
                      note: gc.customer_phone ? `Repeat reward for ${gc.customer_name || ""} (${gc.customer_phone})` : "Auto-generated repeat reward",
                    };
                    if (pPrev.some((x) => x.id === gc.id || x.code === gc.code)) {
                      return pPrev.map((x) => (x.id === gc.id || x.code === gc.code ? createdPromo : x));
                    }
                    return [createdPromo, ...pPrev];
                  });
                }
              })
              .catch((e) => toast(e.message, "err"));
          }
          if (
            patch.courierName !== undefined ||
            patch.trackingNumber !== undefined ||
            patch.trackingUrl !== undefined ||
            patch.note !== undefined ||
            patch.cancelReason !== undefined
          ) {
            d1AdminQuery(
              "UPDATE orders SET courier_name = ?, tracking_number = ?, tracking_url = ?, admin_note = ?, cancel_reason = ? WHERE id = ?",
              [
                cur.courierName || null,
                cur.trackingNumber || null,
                cur.trackingUrl || null,
                cur.note || null,
                cur.cancelReason || null,
                id,
              ]
            ).catch(async () => {
              await d1AdminQuery("ALTER TABLE orders ADD COLUMN courier_name TEXT").catch(() => { });
              await d1AdminQuery("ALTER TABLE orders ADD COLUMN tracking_number TEXT").catch(() => { });
              await d1AdminQuery("ALTER TABLE orders ADD COLUMN tracking_url TEXT").catch(() => { });
              await d1AdminQuery("ALTER TABLE orders ADD COLUMN admin_note TEXT").catch(() => { });
              await d1AdminQuery("ALTER TABLE orders ADD COLUMN cancel_reason TEXT").catch(() => { });
              await d1AdminQuery(
                "UPDATE orders SET courier_name = ?, tracking_number = ?, tracking_url = ?, admin_note = ?, cancel_reason = ? WHERE id = ?",
                [
                  cur.courierName || null,
                  cur.trackingNumber || null,
                  cur.trackingUrl || null,
                  cur.note || null,
                  cur.cancelReason || null,
                  id,
                ]
              );
            }).catch((e) => toast(e.message, "err"));
          }
          if (patch.fraudCheck !== undefined || patch.fraudRiskLevel !== undefined) {
            const fcJson = cur.fraudCheck ? JSON.stringify(cur.fraudCheck) : null;
            const fcLevel = cur.fraudRiskLevel || cur.fraudCheck?.primaryCondition?.riskLevel || null;
            d1AdminQuery(
              "UPDATE orders SET fraud_check_data = ?, fraud_risk_level = ? WHERE id = ?",
              [fcJson, fcLevel, id]
            ).catch(async () => {
              await d1AdminQuery("ALTER TABLE orders ADD COLUMN fraud_check_data TEXT").catch(() => { });
              await d1AdminQuery("ALTER TABLE orders ADD COLUMN fraud_risk_level TEXT").catch(() => { });
              await d1AdminQuery(
                "UPDATE orders SET fraud_check_data = ?, fraud_risk_level = ? WHERE id = ?",
                [fcJson, fcLevel, id]
              );
            }).catch((e) => toast(e.message, "err"));
          }
        }
        return list;
      });
    },
    remove: (id) => {
      setOrdersList((prev) => prev.filter((i) => i.id !== id));
      proxyFetch("/delete-order", { id }).then((res) => {
        if (!res?.success) toast(res?.error || "Order delete failed", "err");
      }).catch((e) => toast(e.message, "err"));
    },
  }), [ordersList, toast]);

  const reviews: Coll<Review> = useMemo(() => ({
    items: reviewsList,
    set: (f) => {
      setReviewsList((prev) => {
        const next = f(prev);
        // Bulk approve check
        if (next.length === prev.length && next.every((r) => r.approved) && prev.some((r) => !r.approved)) {
          d1AdminQuery("UPDATE reviews SET is_approved = 1 WHERE is_approved = 0").catch((e) => toast(e.message, "err"));
        }
        return next;
      });
    },
    add: (r) => setReviewsList((prev) => [r, ...prev]),
    update: (id, p) => {
      setReviewsList((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));
      if (p.approved !== undefined) {
        d1AdminQuery("UPDATE reviews SET is_approved = ? WHERE id = ?", [p.approved ? 1 : 0, id]).catch((e) => toast(e.message, "err"));
      }
    },
    remove: (id) => {
      setReviewsList((prev) => prev.filter((i) => i.id !== id));
      d1AdminQuery("DELETE FROM reviews WHERE id = ?", [id]).catch((e) => toast(e.message, "err"));
    },
  }), [reviewsList, toast]);

  const promos: Coll<Promo> = useMemo(() => ({
    items: promosList,
    set: setPromosList,
    add: (p) => {
      const id = p.id || ("prm_" + Date.now());
      const next = { ...p, id };
      setPromosList((prev) => [next, ...prev]);
      d1AdminQuery(
        `INSERT INTO promos (
          id, code, type, discount, disc_type, disc_val, max_cap, min_spend,
          del_reward, del_disc_amount, del_disc_cap,
          applicable_products, applicable_categories, applicable_districts, applicable_payments,
          is_active, usage_limit, expires_at, brand_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          next.code,
          next.visibility.toLowerCase(),
          next.value,
          next.discountType.toLowerCase(),
          next.value,
          next.cap ?? null,
          next.minSpend || 0,
          next.freeDelivery ? "free" : (next.delReward || "none"),
          next.delDiscAmount ?? null,
          next.delDiscCap ?? null,
          JSON.stringify(next.applicableProducts || []),
          JSON.stringify(next.applicableCategories || []),
          JSON.stringify(next.applicableDistricts || []),
          JSON.stringify(next.applicablePayments || []),
          next.active ? 1 : 0,
          next.usageLimit ?? null,
          next.expiry ?? null,
          next.brandId && next.brandId !== "all" && next.brandId !== "main" ? next.brandId : null,
        ]
      ).catch((e) => toast(e.message, "err"));
    },
    update: (id, patch) => {
      setPromosList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...patch } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          d1AdminQuery(
            `UPDATE promos SET
              code = ?, type = ?, discount = ?, disc_type = ?, disc_val = ?, max_cap = ?, min_spend = ?,
              del_reward = ?, del_disc_amount = ?, del_disc_cap = ?,
              applicable_products = ?, applicable_categories = ?, applicable_districts = ?, applicable_payments = ?,
              is_active = ?, usage_limit = ?, expires_at = ?, brand_id = ?
            WHERE id = ?`,
            [
              cur.code,
              cur.visibility.toLowerCase(),
              cur.value,
              cur.discountType.toLowerCase(),
              cur.value,
              cur.cap ?? null,
              cur.minSpend || 0,
              cur.freeDelivery ? "free" : (cur.delReward || "none"),
              cur.delDiscAmount ?? null,
              cur.delDiscCap ?? null,
              JSON.stringify(cur.applicableProducts || []),
              JSON.stringify(cur.applicableCategories || []),
              JSON.stringify(cur.applicableDistricts || []),
              JSON.stringify(cur.applicablePayments || []),
              cur.active ? 1 : 0,
              cur.usageLimit ?? null,
              cur.expiry ?? null,
              cur.brandId && cur.brandId !== "all" && cur.brandId !== "main" ? cur.brandId : null,
              id,
            ]
          ).catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      setPromosList((prev) => prev.filter((i) => i.id !== id));
      d1AdminQuery("DELETE FROM promos WHERE id = ?", [id]).catch((e) => toast(e.message, "err"));
    },
  }), [promosList, toast]);

  const zones: Coll<Zone> = useMemo(() => ({
    items: zonesList,
    set: setZonesList,
    add: (z) => {
      const id = z.id || ("zn_" + Date.now());
      const next = { ...z, id };
      setZonesList((prev) => [...prev, next]);
      d1AdminQuery(
        "INSERT INTO delivery_zones (id, zone_name, charge, districts, is_active) VALUES (?, ?, ?, ?, 1)",
        [id, next.name, next.charge, JSON.stringify(next.districts || [])]
      ).catch((e) => toast(e.message, "err"));
    },
    update: (id, p) => {
      setZonesList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...p } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          d1AdminQuery(
            "UPDATE delivery_zones SET zone_name = ?, charge = ?, districts = ? WHERE id = ?",
            [cur.name, cur.charge, JSON.stringify(cur.districts || []), id]
          ).catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      setZonesList((prev) => prev.filter((i) => i.id !== id));
      d1AdminQuery("DELETE FROM delivery_zones WHERE id = ?", [id]).catch((e) => toast(e.message, "err"));
    },
  }), [zonesList, toast]);

  const addons: Coll<Addon> = useMemo(() => ({
    items: addonsList,
    set: setAddonsList,
    add: (a) => {
      const id = a.id || ("add_" + Date.now());
      const next = { ...a, id };
      setAddonsList((prev) => [...prev, next]);
      d1AdminQuery(
        "INSERT INTO addons (id, name, price, icon, is_active) VALUES (?, ?, ?, ?, ?)",
        [id, next.name, next.price, next.icon || "🎁", next.active ? 1 : 0]
      ).catch((e) => toast(e.message, "err"));
    },
    update: (id, p) => {
      setAddonsList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...p } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          d1AdminQuery(
            "UPDATE addons SET name = ?, price = ?, icon = ?, is_active = ? WHERE id = ?",
            [cur.name, cur.price, cur.icon || "🎁", cur.active ? 1 : 0, id]
          ).catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      setAddonsList((prev) => prev.filter((i) => i.id !== id));
      d1AdminQuery("DELETE FROM addons WHERE id = ?", [id]).catch((e) => toast(e.message, "err"));
    },
  }), [addonsList, toast]);

  const banners: Coll<Banner> = useMemo(() => ({
    items: bannersList,
    set: setBannersList,
    add: (b) => {
      const id = b.id || ("ban_" + Date.now());
      const next = { ...b, id };
      const hasArea = [next.areaX, next.areaY, next.areaW, next.areaH].every((v) => typeof v === "number" && Number.isFinite(v));
      const isOutbound = next.linkType === "external" || next.linkType === "outbound";
      const serializedLink = (next.link && (hasArea || isOutbound || next.linkType === "area"))
        ? JSON.stringify(
          hasArea
            ? { type: "area", url: next.link.trim(), outbound: isOutbound, x: next.areaX, y: next.areaY, w: next.areaW, h: next.areaH }
            : { type: "external", url: next.link.trim(), outbound: true }
        )
        : (next.link || "").trim();
      setBannersList((prev) => [...prev, next]);
      d1AdminQuery(
        "INSERT INTO banners (id, image_url, title, subtitle, link_url, is_active, sort_order, brand_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [id, next.imageUrl || "", next.title, next.subtitle, serializedLink, next.active ? 1 : 0, next.sort || 1, next.brandId && next.brandId !== "main" ? next.brandId : null]
      ).catch((e) => toast(e.message, "err"));
    },
    update: (id, p) => {
      setBannersList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...p } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          const hasArea = [cur.areaX, cur.areaY, cur.areaW, cur.areaH].every((v) => typeof v === "number" && Number.isFinite(v));
          const isOutbound = cur.linkType === "external" || cur.linkType === "outbound";
          const serializedLink = (cur.link && (hasArea || isOutbound || cur.linkType === "area"))
            ? JSON.stringify(
              hasArea
                ? { type: "area", url: cur.link.trim(), outbound: isOutbound, x: cur.areaX, y: cur.areaY, w: cur.areaW, h: cur.areaH }
                : { type: "external", url: cur.link.trim(), outbound: true }
            )
            : (cur.link || "").trim();
          d1AdminQuery(
            "UPDATE banners SET image_url = ?, title = ?, subtitle = ?, link_url = ?, is_active = ?, sort_order = ?, brand_id = ? WHERE id = ?",
            [cur.imageUrl || "", cur.title, cur.subtitle, serializedLink, cur.active ? 1 : 0, cur.sort || 1, cur.brandId && cur.brandId !== "main" ? cur.brandId : null, id]
          ).catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      setBannersList((prev) => prev.filter((i) => i.id !== id));
      d1AdminQuery("DELETE FROM banners WHERE id = ?", [id]).catch((e) => toast(e.message, "err"));
    },
  }), [bannersList, toast]);

  const sections: Coll<Section> = useMemo(() => ({
    items: sectionsList,
    set: setSectionsList,
    add: (s) => {
      const id = s.id || ("sec_" + Date.now());
      const next = { ...s, id };
      setSectionsList((prev) => [...prev, next]);
      const dbType = next.type === "Custom" ? "custom" : next.type === "All Products" ? "all" : "category";
      d1AdminQuery(
        "INSERT INTO home_sections (id, title, type, category_id, product_ids, max_products, sort_order, is_active, brand_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          next.title,
          dbType,
          next.catId || null,
          JSON.stringify(next.productIds || []),
          next.max || 10,
          next.sort || 1,
          next.active ? 1 : 0,
          next.brandId && next.brandId !== "main" ? next.brandId : null,
        ]
      ).catch((e) => toast(e.message, "err"));
    },
    update: (id, p) => {
      setSectionsList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...p } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          const dbType = cur.type === "Custom" ? "custom" : cur.type === "All Products" ? "all" : "category";
          d1AdminQuery(
            "UPDATE home_sections SET title = ?, type = ?, category_id = ?, product_ids = ?, max_products = ?, sort_order = ?, is_active = ?, brand_id = ? WHERE id = ?",
            [
              cur.title,
              dbType,
              cur.catId || null,
              JSON.stringify(cur.productIds || []),
              cur.max || 10,
              cur.sort || 1,
              cur.active ? 1 : 0,
              cur.brandId && cur.brandId !== "main" ? cur.brandId : null,
              id,
            ]
          ).catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      setSectionsList((prev) => prev.filter((i) => i.id !== id));
      d1AdminQuery("DELETE FROM home_sections WHERE id = ?", [id]).catch((e) => toast(e.message, "err"));
    },
  }), [sectionsList, toast]);

  const ensureCustomerVideosTable = useCallback(async () => {
    if (videosTableReadyRef.current) return;
    await d1AdminQuery(
      "CREATE TABLE IF NOT EXISTS customer_videos (id TEXT PRIMARY KEY, title TEXT NOT NULL, video_url TEXT NOT NULL, sort_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP)"
    );
    videosTableReadyRef.current = true;
  }, []);

  const customerVideos: Coll<CustomerVideo> = useMemo(() => ({
    items: customerVideosList,
    set: setCustomerVideosList,
    add: (v) => {
      const id = v.id || ("vid_" + Date.now());
      const createdAt = v.createdAt || new Date().toISOString();
      const next: CustomerVideo = { ...v, id, createdAt };
      setCustomerVideosList((prev) => [...prev, next].sort((a, b) => a.sort - b.sort));
      ensureCustomerVideosTable()
        .then(() =>
          d1AdminQuery(
            "INSERT INTO customer_videos (id, title, video_url, sort_order, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            [id, next.title, next.videoUrl, Number(next.sort || 0), next.active ? 1 : 0, createdAt]
          )
        )
        .catch((e) => toast(e.message, "err"));
    },
    update: (id, p) => {
      setCustomerVideosList((prev) => {
        const list = prev.map((i) => (i.id === id ? { ...i, ...p } : i));
        const cur = list.find((i) => i.id === id);
        if (cur) {
          ensureCustomerVideosTable()
            .then(() =>
              d1AdminQuery(
                "UPDATE customer_videos SET title = ?, video_url = ?, sort_order = ?, is_active = ? WHERE id = ?",
                [cur.title, cur.videoUrl, Number(cur.sort || 0), cur.active ? 1 : 0, id]
              )
            )
            .catch((e) => toast(e.message, "err"));
        }
        return list;
      });
    },
    remove: (id) => {
      setCustomerVideosList((prev) => prev.filter((i) => i.id !== id));
      ensureCustomerVideosTable()
        .then(() => d1AdminQuery("DELETE FROM customer_videos WHERE id = ?", [id]))
        .catch((e) => toast(e.message, "err"));
    },
  }), [customerVideosList, ensureCustomerVideosTable, toast]);

  const reorderCustomerVideos = useCallback(async (orderedIds: string[]) => {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
    setCustomerVideosList((prev) =>
      prev
        .map((v) => (orderMap.has(v.id) ? { ...v, sort: orderMap.get(v.id)! } : v))
        .sort((a, b) => a.sort - b.sort)
    );
    try {
      await ensureCustomerVideosTable();
      await d1AdminBatch(
        orderedIds.map((id, idx) => ({
          sql: "UPDATE customer_videos SET sort_order = ? WHERE id = ?",
          params: [idx + 1, id],
        }))
      );
    } catch (e: any) {
      toast(e?.message || "Failed to save video order", "err");
    }
  }, [ensureCustomerVideosTable, toast]);

  const staff: Coll<Staff> = useMemo(() => ({
    items: staffList,
    set: setStaffList,
    add: (s) => setStaffList((prev) => [s, ...prev]),
    update: (id, p) => setStaffList((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i))),
    remove: (id) => {
      setStaffList((prev) => prev.filter((i) => i.id !== id));
      proxyFetch("/staff", { action: "delete", id }).then((res) => {
        if (!res?.success) toast(res?.error || "Failed to delete staff", "err");
      }).catch((e) => toast(e.message, "err"));
    },
  }), [staffList, toast]);

  const logs: Coll<LogEntry> = useMemo(() => ({
    items: logsList,
    set: setLogsList,
    add: (l) => setLogsList((prev) => [l, ...prev]),
    update: (id, p) => setLogsList((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i))),
    remove: (id) => setLogsList((prev) => prev.filter((i) => i.id !== id)),
  }), [logsList]);

  const sessions: Coll<Session> = useMemo(() => ({
    items: sessionsList,
    set: setSessionsList,
    add: (s) => setSessionsList((prev) => [s, ...prev]),
    update: (id, p) => setSessionsList((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i))),
    remove: (id) => {
      setSessionsList((prev) => prev.filter((i) => i.id !== id));
      proxyFetch("/master-security", { action: "revoke_session", jti: id }).catch((e) => toast(e.message, "err"));
    },
  }), [sessionsList, toast]);

  // ── Persist Settings, Repeat Promo Config, Theme & Tracking ──────────────
  const setSettings = useCallback(async (patch: Partial<Settings>): Promise<{ ok: boolean; error?: string }> => {
    const prev = settingsRef.current;
    const next = { ...prev, ...patch };
    if (patch.brandColors) {
      applyBrandColorsToDom(next.brandColors);
    }

    const mainChatsArr = next.tgMainChats?.length
      ? next.tgMainChats
      : (next.tgMainChat || "").split(",").map((x) => x.trim()).filter(Boolean);

    // Save main settings table to BOTH Cloudflare (/api/update-settings) and proxy
    const settingsPayload = {
      store_name: next.storeName,
      logo_url: next.logo,
      favicon_url: next.favicon,
      footer_text: next.footer,
      whatsapp_number: next.whatsapp,
      facebook_url: next.facebook,
      instagram_url: next.instagram,
      youtube_url: next.youtube,
      bkash_number: next.bkashNumber,
      nagad_number: next.nagadNumber,
      binance_manual_uid: next.binanceManualUid,
      gateway_api_key: next.gatewayKey,
      gateway_api_key_v2: next.gatewayKeyV2,
      gateway_version: next.gatewayVersion,
      allow_cod: next.cod ? 1 : 0,
      enable_fun_checkbox: next.funPromise ? 1 : 0,
      allow_whatsapp_order: next.allowWhatsappOrder ? 1 : 0,
      allow_msg_order: next.msgOrder ? 1 : 0,
      advance_amount: next.advanceAmount,
      advance_method: next.advanceMode,
      telegram_main_bot: next.tgMainToken,
      telegram_main_chats: JSON.stringify(mainChatsArr),
      telegram_draft_bot: next.tgDraftToken,
      telegram_draft_chat: next.tgDraftChat,
      messaging_apps: JSON.stringify(next.messagingApps || []),
      allow_pickup: next.pickup ? 1 : 0,
      store_address: next.pickupAddress,
      store_map_link: next.pickupMap,
      pickup_bot_token: next.tgPickupToken,
      pickup_chat_id: next.tgPickupChat,
      binance_pay_uid: next.binanceUid,
      binance_proxy_url: next.binanceProxyUrl,
      binance_api_key: next.binanceApiKey,
      binance_api_secret: next.binanceApiSecret,
      web3_wallet_address: next.web3WalletAddress,
      usd_to_bdt_rate: next.usdRate,
      verify_mode: next.gateway,
      supabase_edge_url: next.supabaseEdgeUrl,
      hf_api_url: next.hfApiUrl,
      crypto_coins: JSON.stringify(next.cryptoCoins || []),
      custom_payment_methods: JSON.stringify(next.customPaymentMethods || []),
      review_imgbb_key: next.reviewImgbbKey || next.imgbbApiKey,
      seo_title: next.seoTitle,
      seo_description: next.seoDesc,
      seo_keywords: next.seoKeywords,
      seo_og_image: next.seoOgImage,
      google_site_verification: next.gsc,
      site_url: next.canonical,
      ai_config: JSON.stringify({
        adminModel: "gemini-4-live",
        audioModel: "gemini-3.8-live",
        adminCopilot: next.adminCopilot || INITIAL_SETTINGS.adminCopilot,
        chatEnabled: next.aiChat,
        voiceEnabled: next.aiVoice,
        compareEnabled: next.aiCompare,
        imageProvider: next.imageProvider,
        imgbbApiKey: next.imgbbApiKey,
        lowStockLimit: next.lowStockLimit,
        notifyNew: next.notifyNew,
        notifyCancel: next.notifyCancel,
        notifyReview: next.notifyReview,
        notifyLowStock: next.notifyLowStock,
        web3WalletAddress: (next.web3WalletAddress || "").trim(),
        customPaymentMethods: next.customPaymentMethods || [],
        megaSale: next.megaSale || { enabled: true, productIds: ["", "", ""], title: "", subtitle: "" },
        supportDock: next.supportDock || INITIAL_SETTINGS.supportDock,
        tiktokUrl: (next.tiktok || "").trim(),
        supportEmail: (next.contactEmail || "").trim(),
        maxAiDiscount: next.maxAiDiscount !== undefined && Number.isFinite(Number(next.maxAiDiscount))
          ? Math.max(0, Math.min(5000, Math.round(Number(next.maxAiDiscount))))
          : 50,
      }),
    };

    const admTok = typeof localStorage !== "undefined" ? localStorage.getItem("admin_token") || "" : "";

    const saveViaCf = async (): Promise<{ ok: boolean; error?: string }> => {
      const t0 = performance.now();
      try {
        const res = await fetch("/api/update-settings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(admTok ? { Authorization: "Bearer " + admTok } : {}),
          },
          body: JSON.stringify(settingsPayload),
        });
        const ms = Math.round(performance.now() - t0);
        const json: any = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
        const ok = res.ok && json?.success !== false;
        const err = !ok ? (json?.error || json?.message || `HTTP ${res.status}`) : undefined;
        recordApiDebug({ method: "POST", path: "/api/update-settings", url: "/api/update-settings", status: res.status, ok, ms, error: err });
        return { ok, error: err };
      } catch (e: any) {
        const ms = Math.round(performance.now() - t0);
        const err = e?.message || "Network error";
        recordApiDebug({ method: "POST", path: "/api/update-settings", url: "/api/update-settings", status: 0, ok: false, ms, error: err });
        return { ok: false, error: err };
      }
    };

    const saveViaProxy = async (): Promise<{ ok: boolean; error?: string }> => {
      try {
        const r = await proxyFetch<any>("/update-settings", settingsPayload);
        const ok = Boolean(r && r.success !== false);
        return { ok, error: ok ? undefined : (r?.error || r?.message || "Proxy update failed") };
      } catch (e: any) {
        return { ok: false, error: e?.message || "Proxy network error" };
      }
    };

    const [cfSettled, proxySettled] = await Promise.allSettled([saveViaCf(), saveViaProxy()]);
    const cfOut = cfSettled.status === "fulfilled" ? cfSettled.value : { ok: false, error: "Cloudflare call rejected" };
    const proxyOut = proxySettled.status === "fulfilled" ? proxySettled.value : { ok: false, error: "Proxy call rejected" };

    if (!cfOut.ok && !proxyOut.ok) {
      const errMsg = proxyOut.error || cfOut.error || "Server rejected settings update";
      return { ok: false, error: errMsg };
    }

    settingsRef.current = next;
    setSettingsState(next);

    if (
      patch.storeName !== undefined ||
      patch.logo !== undefined ||
      patch.favicon !== undefined ||
      patch.seoTitle !== undefined
    ) {
      setBrandsList((bPrev) =>
        bPrev.map((b) =>
          b.isMain || b.id === "main"
            ? {
              ...b,
              name: patch.storeName !== undefined ? patch.storeName || "Main Store" : b.name,
              logoUrl: patch.logo !== undefined ? patch.logo : b.logoUrl,
              faviconUrl: patch.favicon !== undefined ? patch.favicon : b.faviconUrl,
              seoTitle: patch.seoTitle !== undefined ? patch.seoTitle : b.seoTitle,
            }
            : b
        )
      );
    }

    // Secondary D1 updates (only run after primary save succeeded)
    d1AdminQuery("UPDATE settings SET web3_wallet_address = ? WHERE id = 1", [(next.web3WalletAddress || "").trim()]).catch(() => { });

    if (patch.maintenance !== undefined || patch.maintenanceMsg !== undefined) {
      d1AdminBatch([
        { sql: "UPDATE settings SET maintenance_mode = ?, maintenance_message = ? WHERE id = 1", params: [next.maintenance ? 1 : 0, next.maintenanceMsg] },
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_maint', 'maintenance_mode', ?)", params: [next.maintenance ? "1" : "0"] },
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_maint_msg', 'maintenance_message', ?)", params: [next.maintenanceMsg] },
      ]).catch((e) => toast(e?.message || "Maintenance mode sync failed", "err"));
    }

    if (patch.brandColors !== undefined || patch.templateVersion !== undefined) {
      d1AdminBatch([
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_theme', 'theme_colors', ?)", params: [JSON.stringify(next.brandColors)] },
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_tpl', 'template_version', ?)", params: [next.templateVersion] },
      ]).catch((e) => toast(e?.message || "Theme sync failed", "err"));
    }

    if (
      patch.trackingMode !== undefined ||
      patch.metaPixel !== undefined ||
      patch.ga4 !== undefined ||
      patch.gtm !== undefined ||
      patch.clarity !== undefined ||
      patch.trackingUrl !== undefined
    ) {
      const tJson = JSON.stringify({
        mode: next.trackingMode,
        metaPixel: next.metaPixel,
        ga4: next.ga4,
        gtm: next.gtm,
        clarity: next.clarity,
        trackingUrl: next.trackingUrl,
      });
      d1AdminBatch([
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_track', 'tracking_config', ?)", params: [tJson] },
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_pixel', 'meta_pixel_id', ?)", params: [next.metaPixel] },
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_ga4', 'ga4_measurement_id', ?)", params: [next.ga4] },
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_gtm', 'gtm_container_id', ?)", params: [next.gtm] },
        { sql: "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_clarity', 'clarity_project_id', ?)", params: [next.clarity] },
      ]).catch((e) => toast(e?.message || "Tracking sync failed", "err"));
    }

    // Only sync repeat-customer reward row when a repeat* value actually changed (avoids needless writes on unrelated saves).
    const repeatChanged =
      prev.repeatEnabled !== next.repeatEnabled ||
      prev.repeatType !== next.repeatType ||
      prev.repeatValue !== next.repeatValue ||
      prev.repeatCap !== next.repeatCap ||
      prev.repeatDays !== next.repeatDays ||
      prev.repeatMin !== next.repeatMin ||
      prev.repeatFreeShip !== next.repeatFreeShip;

    if (repeatChanged) {
      const repeatSql = `INSERT OR REPLACE INTO promos (
          id, code, type, is_active, is_repeated_config,
          rep_type, rep_value, rep_cap, rep_expiry_days, rep_min_spend, rep_del_reward
        ) VALUES ('rep_cfg_1', '__REPEATED_CFG__', 'private', ?, 1, ?, ?, ?, ?, ?, ?)`;
      const repeatParams = [
        next.repeatEnabled ? 1 : 0,
        next.repeatType.toLowerCase(),
        next.repeatValue,
        next.repeatCap,
        next.repeatDays,
        next.repeatMin,
        next.repeatFreeShip ? "free" : "none",
      ];
      d1AdminQuery(repeatSql, repeatParams).catch(async (e) => {
        const msg = String(e?.message || "");
        // Legacy D1 databases may lack repeat-reward columns; auto-migrate once and retry cleanly.
        if (/no column named/i.test(msg)) {
          const alters = [
            "ALTER TABLE promos ADD COLUMN is_repeated_config INTEGER DEFAULT 0",
            "ALTER TABLE promos ADD COLUMN rep_type TEXT DEFAULT 'flat'",
            "ALTER TABLE promos ADD COLUMN rep_value REAL DEFAULT 100",
            "ALTER TABLE promos ADD COLUMN rep_cap REAL DEFAULT 0",
            "ALTER TABLE promos ADD COLUMN rep_expiry_days INTEGER DEFAULT 30",
            "ALTER TABLE promos ADD COLUMN rep_min_spend REAL DEFAULT 500",
            "ALTER TABLE promos ADD COLUMN rep_del_reward TEXT DEFAULT 'none'",
          ];
          for (const sql of alters) {
            await d1AdminQuery(sql, []).catch(() => {});
          }
          await d1AdminQuery(repeatSql, repeatParams).catch((retryErr) =>
            toast(retryErr?.message || "Repeat promo sync failed", "err")
          );
          return;
        }
        toast(msg || "Repeat promo sync failed", "err");
      });
    }

    return { ok: true };
  }, [toast]);

  const saveCustomCss = useCallback((cssStr: string) => {
    setCustomCssState(cssStr);
    d1AdminQuery(
      "INSERT OR REPLACE INTO devtools (id, key_name, value) VALUES ('dt_css', 'custom_css', ?)",
      [cssStr]
    ).catch((e) => toast(e.message, "err"));
  }, [toast]);

  const togglePin = (id: string) =>
    setPinned((p) => {
      const n = p.includes(id) ? p.filter((x) => x !== id) : [...p, id];
      localStorage.setItem("adm_pins", JSON.stringify(n));
      return n;
    });

  const customers = useMemo(() => buildCustomers(orders.items), [orders.items]);

  return {
    brands, categories, products, orders, reviews, customerVideos, reorderCustomerVideos, promos, zones, addons, banners, sections, staff, logs, sessions,
    settings,
    setSettings,
    customCss,
    saveCustomCss,
    loading,
    reloadAll,
    authUser,
    setAuthUser,
    masterStatus,
    setMasterStatus,
    hasPerm,
    themeMode,
    toggleTheme,
    lang,
    setLang: (l: Lang) => { localStorage.setItem("adm_lang", l); setLang(l); },
    t: (en: string, bn: string) => (lang === "bn" ? bn : en),
    toasts, toast, log, pinned, togglePin, customers,
    brandName: (id: string) => {
      if (id === "all") return "All brands";
      const found = brands.items.find((b) => b.id === id);
      if (id === "main" || found?.isMain) return settings.storeName || found?.name || "Main Store";
      return found?.name || id;
    },
    brandOf: (id: string) => brands.items.find((b) => b.id === id),
    catName: (id: string) => categories.items.find((c) => c.id === id)?.name || id,
    productOf: (id: string) => products.items.find((p) => p.id === id),
  };
}

export type Store = ReturnType<typeof useStoreValue>;
const Ctx = createContext<Store | null>(null);
export function StoreProvider({ children }: { children: ReactNode }) {
  const v = useStoreValue();
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useStore = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("no store");
  return c;
};
