/**
 * Non-Destructive Admin AI Tool Registry & Executor.
 *
 * Security & Permission Policy (HARD-ENFORCED):
 *  - ZERO delete/remove/purge permissions anywhere in this registry.
 *  - ZERO general Settings modifications allowed by default (store info, payments,
 *    API keys, Telegram tokens, maintenance mode, staff, and raw SQL are strictly read-only/blocked).
 *  - Only `propose_teach_ai_rule` may append a rule to `settings.adminCopilot.learnedRules`
 *    after explicit admin confirmation.
 *  - Every mutating proposal returns `{ pendingConfirmation: true }` and requires a manual
 *    Approve click in the UI confirmation card before any state change runs.
 *  - All read tools execute directly against in-memory `useStore()` state (<5ms, 0 D1/Worker calls).
 */

import { go } from "../router";
import { hasFeature } from "./features";
import { buildCtx, DIMS, explore, insightMap, INSIGHTS, METRICS } from "./insights";
type LabMetric = Parameters<typeof explore>[1];
type LabDim = Parameters<typeof explore>[2];
import type { ToolDeclaration, ToolHandler } from "./adminAi";
import type { Order, Promo, Status } from "../types";
import type { useStore } from "../store";

type AdminStore = ReturnType<typeof useStore>;

const STAGE_RANK: Record<Status, number> = {
  Pending: 0,
  Confirmed: 1,
  Processing: 2,
  Shipped: 3,
  Delivered: 4,
  Cancelled: 5,
};

const ALLOWED_NAV_PATHS = new Set([
  "/dashboard",
  "/insights",
  "/orders",
  "/customers",
  "/products",
  "/categories",
  "/brands",
  "/banners",
  "/sections",
  "/promos",
  "/reviews",
  "/video-reviews",
  "/delivery",
  "/addons",
  "/theme",
  "/tracking",
  "/settings",
]);

export const ADMIN_SAFETY_PROMPT = `
[HARD SAFETY & PERMISSION BOUNDARIES]
1. You have ZERO permission to delete, remove, wipe, or purge any order, product, category, brand, banner, section, promo, review, video, staff account, or database record. Refuse any delete request politely.
2. You have ZERO permission to modify Store Settings (payments, Telegram bots, API keys, SEO, maintenance mode, delivery charges, staff credentials, permissions, or raw SQL). Refuse settings-change requests politely and tell the admin to update Settings manually.
3. For allowed non-delete writes (moving an order forward, updating courier/note, approving a review, creating a promo code, or saving a new learned AI rule), you MUST call the corresponding \`propose_*\` tool so the admin can review and manually Approve/Cancel.
4. Always use read tools to inspect real live store data before answering — never guess counts, revenue, margins, or customer history.
`.trim();

export interface PendingAiProposal {
  id: string;
  tool:
    | "propose_order_status_update"
    | "propose_order_note_update"
    | "propose_approve_review"
    | "propose_create_promo"
    | "propose_teach_ai_rule";
  title: string;
  summary: string;
  warning?: string;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "cancelled";
}

export const ADMIN_AI_TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: "get_store_overview",
    description: "Get instant live store summary: today/7d/30d revenue & orders, pending/stale orders, high-risk fraud orders, low-stock products, pending reviews, and counts.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "query_orders",
    description: "Search and filter orders from live store memory (read-only).",
    parameters: {
      type: "OBJECT",
      properties: {
        status: { type: "STRING", description: "Pending | Confirmed | Processing | Shipped | Delivered | Cancelled" },
        search: { type: "STRING", description: "Order ID, customer name, phone, or product name" },
        district: { type: "STRING", description: "District filter" },
        highRiskOnly: { type: "BOOLEAN", description: "Only return high/critical fraud-risk orders" },
        failedOnly: { type: "BOOLEAN", description: "Only return failed-payment orders" },
        limit: { type: "NUMBER", description: "Max rows to return (default 15, max 30)" },
      },
    },
  },
  {
    name: "get_order_details",
    description: "Inspect full details for a single order by ID including items, payment proof summary, fraud check result, and courier tracking.",
    parameters: {
      type: "OBJECT",
      properties: {
        orderId: { type: "STRING", description: "Exact order ID" },
      },
      required: ["orderId"],
    },
  },
  {
    name: "query_products",
    description: "Search and filter products including selling price, flash discount amount, cost, margin %, and stock.",
    parameters: {
      type: "OBJECT",
      properties: {
        search: { type: "STRING", description: "Product name, SKU, or tag" },
        brandId: { type: "STRING", description: "Brand ID filter" },
        lowStockOnly: { type: "BOOLEAN", description: "Only items at or below lowStockLimit" },
        flashOnly: { type: "BOOLEAN", description: "Only products with active flash discount" },
        activeOnly: { type: "BOOLEAN", description: "Filter active products only" },
        limit: { type: "NUMBER", description: "Max rows (default 15, max 30)" },
      },
    },
  },
  {
    name: "query_customers",
    description: "List and filter customers aggregated by phone number with LTV, order count, and segment.",
    parameters: {
      type: "OBJECT",
      properties: {
        segment: { type: "STRING", description: "VIP | Loyal | New | At risk | Regular" },
        search: { type: "STRING", description: "Name, phone, or district" },
        limit: { type: "NUMBER", description: "Max rows (default 15, max 30)" },
      },
    },
  },
  {
    name: "run_custom_lab_query",
    description: "Run an analytics query directly on the Insights Research Lab engine (0 D1 calls).",
    parameters: {
      type: "OBJECT",
      properties: {
        metric: {
          type: "STRING",
          description: "revenue | orders | units | aov | profit | customers | discount | delivery | cancel | advance",
        },
        dimension: {
          type: "STRING",
          description: "day | week | month | weekday | hour | category | product | color | size | brand | division | district | upazila | method | payStatus | status | source | device | promo | type | buyer | addon | cancelReason",
        },
        days: { type: "NUMBER", description: "Lookback window: 7, 30, 90, or 180 (default 30)" },
        brandId: { type: "STRING", description: "Brand ID or 'all' (default 'all')" },
        mode: { type: "STRING", description: "'valid' (exclude cancelled) or 'all'" },
        topN: { type: "NUMBER", description: "Max rows/bars to return (default 10, max 25)" },
      },
      required: ["metric", "dimension"],
    },
  },
  {
    name: "run_prebuilt_insight",
    description: "Search and execute any of the 90+ prebuilt Insights metrics by ID or keyword.",
    parameters: {
      type: "OBJECT",
      properties: {
        insightId: { type: "STRING", description: "Exact insight ID (e.g. rev_total, cancel_rate, aov)" },
        query: { type: "STRING", description: "Keyword to search insights if ID is unknown" },
        days: { type: "NUMBER", description: "Lookback window: 7, 30, 90, or 180 (default 30)" },
        brandId: { type: "STRING", description: "Brand ID or 'all'" },
      },
    },
  },
  {
    name: "query_marketing_and_reviews",
    description: "Read active promo codes, banners, homepage sections, video reviews, and customer reviews (read-only).",
    parameters: {
      type: "OBJECT",
      properties: {
        pendingReviewsOnly: { type: "BOOLEAN", description: "Only return pending reviews awaiting approval" },
      },
    },
  },
  {
    name: "navigate_admin_page",
    description: "Navigate the admin panel to an allowed page path (e.g. /orders, /products, /insights, /customers).",
    parameters: {
      type: "OBJECT",
      properties: {
        path: { type: "STRING", description: "Route path such as /orders or /orders?status=Pending" },
      },
      required: ["path"],
    },
  },
  {
    name: "propose_order_status_update",
    description: "Propose moving an order forward in status (requires manual admin confirmation; never deletes).",
    parameters: {
      type: "OBJECT",
      properties: {
        orderId: { type: "STRING", description: "Order ID" },
        nextStatus: { type: "STRING", description: "Confirmed | Processing | Shipped | Delivered | Cancelled" },
        reason: { type: "STRING", description: "Optional short reason or cancel reason" },
      },
      required: ["orderId", "nextStatus"],
    },
  },
  {
    name: "propose_order_note_update",
    description: "Propose updating courier tracking details or internal note on an order (requires manual admin confirmation).",
    parameters: {
      type: "OBJECT",
      properties: {
        orderId: { type: "STRING", description: "Order ID" },
        courierName: { type: "STRING" },
        trackingNumber: { type: "STRING" },
        trackingUrl: { type: "STRING" },
        note: { type: "STRING" },
      },
      required: ["orderId"],
    },
  },
  {
    name: "propose_approve_review",
    description: "Propose approving a pending customer review (requires manual admin confirmation; never deletes).",
    parameters: {
      type: "OBJECT",
      properties: {
        reviewId: { type: "STRING", description: "Review ID" },
      },
      required: ["reviewId"],
    },
  },
  {
    name: "propose_create_promo",
    description: "Propose creating a new promo coupon code (requires manual admin confirmation; never deletes).",
    parameters: {
      type: "OBJECT",
      properties: {
        code: { type: "STRING", description: "Uppercase coupon code (e.g. SAVE100)" },
        discountType: { type: "STRING", description: "Flat | Percent" },
        discountValue: { type: "NUMBER", description: "Discount amount or percentage" },
        minSpend: { type: "NUMBER", description: "Minimum cart spend (default 0)" },
        isPublic: { type: "BOOLEAN", description: "Show publicly on storefront ticker?" },
      },
      required: ["code", "discountType", "discountValue"],
    },
  },
  {
    name: "propose_teach_ai_rule",
    description: "Propose adding a new learned SOP rule to AI Brain memory (requires manual admin confirmation; does NOT change store/payment/security settings).",
    parameters: {
      type: "OBJECT",
      properties: {
        rule: { type: "STRING", description: "Clear rule to remember for future admin AI tasks" },
      },
      required: ["rule"],
    },
  },
];

function buildInsightsContext(store: AdminStore, days = 30, brandId = "all") {
  const safeDays = [7, 30, 90, 180].includes(days) ? days : 30;
  return buildCtx(
    {
      products: store.products.items,
      prodMap: new Map(store.products.items.map((p) => [p.id, p])),
      reviews: store.reviews.items,
      promos: store.promos.items,
      banners: store.banners.items,
      addons: store.addons.items,
      zones: store.zones.items,
      customers: store.customers,
      lowLimit: store.settings.lowStockLimit,
      catName: store.catName,
      brandName: store.brandName,
    },
    store.orders.items,
    safeDays,
    brandId || "all"
  );
}

function productTotalStock(p: { variants?: Array<{ sizes?: Record<string, number> }> }): number {
  let sum = 0;
  for (const v of p.variants || []) {
    for (const qty of Object.values(v.sizes || {})) sum += Number(qty || 0);
  }
  return sum;
}

function compactOrder(o: Order) {
  return {
    id: o.id,
    date: o.date.slice(0, 16),
    customer: o.customerName,
    phone: o.customerPhone,
    district: o.district,
    grand: o.grand,
    advance: o.advance,
    method: o.method,
    payStatus: o.payStatus,
    status: o.status,
    failed: Boolean(o.failed),
    fraudRiskLevel: o.fraudRiskLevel || o.fraudCheck?.primaryCondition?.riskLevel || "unchecked",
    fraudCondition: o.fraudCheck?.primaryCondition?.labelBn || "",
    courier: o.courierName || "",
    tracking: o.trackingNumber || "",
    itemsCount: o.items.length,
    firstItem: o.items[0]?.name || "",
  };
}

export function createAdminToolExecutor(
  store: AdminStore,
  onProposeAction: (proposal: PendingAiProposal) => void
): ToolHandler {
  return async (name, args) => {
    const a = args || {};

    if (name === "get_store_overview") {
      const startToday = new Date();
      startToday.setHours(0, 0, 0, 0);
      const t0 = startToday.getTime();
      const d7 = Date.now() - 7 * 86400000;
      const d30 = Date.now() - 30 * 86400000;

      const valid = store.orders.items.filter((o) => !o.failed && o.status !== "Cancelled");
      const todayOrders = valid.filter((o) => new Date(o.date).getTime() >= t0);
      const orders7 = valid.filter((o) => new Date(o.date).getTime() >= d7);
      const orders30 = valid.filter((o) => new Date(o.date).getTime() >= d30);
      const pending = store.orders.items.filter((o) => !o.failed && o.status === "Pending");
      const stale24h = pending.filter((o) => Date.now() - new Date(o.date).getTime() > 86400000);
      const highRisk = pending.filter((o) => o.fraudRiskLevel === "high" || o.fraudRiskLevel === "critical");
      const lowLimit = Number(store.settings.lowStockLimit || 5);
      const lowStock = store.products.items.filter((p) => p.active && productTotalStock(p) <= lowLimit);

      return {
        ok: true,
        storeName: store.settings.storeName,
        today: { orders: todayOrders.length, revenue: todayOrders.reduce((s, o) => s + Number(o.grand || 0), 0) },
        last7d: { orders: orders7.length, revenue: orders7.reduce((s, o) => s + Number(o.grand || 0), 0) },
        last30d: { orders: orders30.length, revenue: orders30.reduce((s, o) => s + Number(o.grand || 0), 0) },
        queues: {
          pendingOrders: pending.length,
          stalePendingOver24h: stale24h.length,
          highRiskPendingOrders: highRisk.length,
          lowStockProducts: lowStock.length,
          pendingReviews: store.reviews.items.filter((r) => !r.approved).length,
        },
        counts: {
          products: store.products.items.length,
          categories: store.categories.items.length,
          brands: store.brands.items.length,
          customers: store.customers.length,
          promos: store.promos.items.filter((p) => p.active).length,
          zones: store.zones.items.length,
        },
      };
    }

    if (name === "query_orders") {
      if (!store.hasPerm("orders", "view")) return { ok: false, error: "Permission denied for orders." };
      const limit = Math.min(30, Math.max(1, Number(a.limit) || 15));
      const search = String(a.search || "").trim().toLowerCase();
      const status = String(a.status || "").trim();
      const district = String(a.district || "").trim().toLowerCase();
      const highRiskOnly = Boolean(a.highRiskOnly);
      const failedOnly = Boolean(a.failedOnly);

      const rows = store.orders.items.filter((o) => {
        if (failedOnly && !o.failed) return false;
        if (!failedOnly && status && o.status.toLowerCase() !== status.toLowerCase()) return false;
        if (district && !String(o.district || "").toLowerCase().includes(district)) return false;
        if (highRiskOnly && o.fraudRiskLevel !== "high" && o.fraudRiskLevel !== "critical") return false;
        if (search) {
          const hay = `${o.id} ${o.customerName} ${o.customerPhone} ${o.district} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

      return {
        ok: true,
        totalMatches: rows.length,
        returned: Math.min(rows.length, limit),
        orders: rows.slice(0, limit).map(compactOrder),
      };
    }

    if (name === "get_order_details") {
      if (!store.hasPerm("orders", "view")) return { ok: false, error: "Permission denied for orders." };
      const id = String(a.orderId || "").trim();
      const o = store.orders.items.find((x) => x.id.toLowerCase() === id.toLowerCase());
      if (!o) return { ok: false, error: `Order "${id}" not found.` };
      return {
        ok: true,
        order: {
          ...compactOrder(o),
          address: `${o.address}, ${o.upazila}, ${o.district}, ${o.division}`,
          subtotal: o.subtotal,
          deliveryCharge: o.deliveryCharge,
          promoCode: o.promoCode || "",
          promoDiscount: o.promoDiscount || 0,
          trxId: o.trxId || "",
          note: o.note || "",
          cancelReason: o.cancelReason || "",
          items: o.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price, color: i.color, size: i.size })),
          fraudSummary: o.fraudCheck
            ? {
                code: o.fraudCheck.primaryCondition.code,
                riskLevel: o.fraudCheck.primaryCondition.riskLevel,
                labelBn: o.fraudCheck.primaryCondition.labelBn,
                actionBn: o.fraudCheck.primaryCondition.actionBn,
                successRate: o.fraudCheck.overall.successRate,
              }
            : null,
        },
      };
    }

    if (name === "query_products") {
      if (!store.hasPerm("products", "view")) return { ok: false, error: "Permission denied for products." };
      const limit = Math.min(30, Math.max(1, Number(a.limit) || 15));
      const search = String(a.search || "").trim().toLowerCase();
      const brandId = String(a.brandId || "").trim();
      const lowLimit = Number(store.settings.lowStockLimit || 5);

      const rows = store.products.items.filter((p) => {
        if (brandId && p.brandId !== brandId) return false;
        if (a.activeOnly && !p.active) return false;
        if (a.flashOnly && Number(p.flash || 0) <= 0) return false;
        if (a.lowStockOnly && productTotalStock(p) > lowLimit) return false;
        if (search) {
          const hay = `${p.name} ${p.sku} ${p.tags || ""} ${p.seoKeywords || ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

      return {
        ok: true,
        totalMatches: rows.length,
        products: rows.slice(0, limit).map((p) => {
          const finalPrice = Math.max(0, Number(p.price || 0) - Number(p.flash || 0));
          const cost = Number(p.cost || 0);
          const marginPct = finalPrice > 0 && cost > 0 ? Math.round(((finalPrice - cost) / finalPrice) * 100) : null;
          return {
            id: p.id,
            name: p.name,
            sku: p.sku,
            brand: store.brandName(p.brandId),
            price: p.price,
            flashDiscount: p.flash,
            sellingPrice: finalPrice,
            cost,
            marginPct,
            stock: productTotalStock(p),
            active: p.active,
            featured: p.featured,
            variantsCount: p.variants?.length || 0,
          };
        }),
      };
    }

    if (name === "query_customers") {
      if (!store.hasPerm("orders", "view")) return { ok: false, error: "Permission denied for customers." };
      const limit = Math.min(30, Math.max(1, Number(a.limit) || 15));
      const seg = String(a.segment || "").trim().toLowerCase();
      const search = String(a.search || "").trim().toLowerCase();
      const rows = store.customers.filter((c) => {
        if (seg && c.segment.toLowerCase() !== seg) return false;
        if (search && !`${c.name} ${c.phone} ${c.district}`.toLowerCase().includes(search)) return false;
        return true;
      });
      return {
        ok: true,
        totalMatches: rows.length,
        customers: rows.slice(0, limit).map((c) => ({
          name: c.name,
          phone: c.phone,
          district: c.district,
          segment: c.segment,
          orders: c.valid.length,
          spent: c.spent,
          lastOrder: c.last.slice(0, 10),
        })),
      };
    }

    if (name === "run_custom_lab_query") {
      const metric = String(a.metric || "revenue") as LabMetric;
      const dimension = String(a.dimension || "district") as LabDim;
      if (!METRICS.some((m) => m.id === metric)) {
        return { ok: false, error: `Invalid metric "${metric}". Allowed: ${METRICS.map((m) => m.id).join(", ")}` };
      }
      if (!DIMS.some((d) => d.id === dimension)) {
        return { ok: false, error: `Invalid dimension "${dimension}". Allowed: ${DIMS.map((d) => d.id).join(", ")}` };
      }
      const mode = a.mode === "all" ? "all" : "valid";
      const topN = Math.min(25, Math.max(1, Number(a.topN) || 10));
      const ctx = buildInsightsContext(store, Number(a.days) || 30, String(a.brandId || "all"));
      const result = explore(ctx, metric, dimension, mode, topN);
      return { ok: true, metric, dimension, days: Number(a.days) || 30, mode, result };
    }

    if (name === "run_prebuilt_insight") {
      const ctx = buildInsightsContext(store, Number(a.days) || 30, String(a.brandId || "all"));
      const id = String(a.insightId || "").trim();
      if (id && insightMap.has(id)) {
        const ins = insightMap.get(id)!;
        return { ok: true, id: ins.id, title: ins.title, group: ins.group, why: ins.why, result: ins.run(ctx) };
      }
      const q = String(a.query || "").trim().toLowerCase();
      const matches = INSIGHTS.filter((i) => !q || `${i.id} ${i.title} ${i.why} ${i.group}`.toLowerCase().includes(q)).slice(0, 8);
      if (matches.length === 1) {
        const ins = matches[0];
        return { ok: true, id: ins.id, title: ins.title, group: ins.group, result: ins.run(ctx) };
      }
      return {
        ok: true,
        matches: matches.map((m) => ({ id: m.id, title: m.title, group: m.group, why: m.why })),
        hint: "Call run_prebuilt_insight again with an exact insightId.",
      };
    }

    if (name === "query_marketing_and_reviews") {
      const pendingOnly = Boolean(a.pendingReviewsOnly);
      return {
        ok: true,
        promos: store.promos.items.slice(0, 20).map((p) => ({
          code: p.code,
          type: p.discountType,
          value: p.value,
          minSpend: p.minSpend,
          active: p.active,
          visibility: p.visibility,
        })),
        bannersCount: store.banners.items.length,
        sectionsCount: store.sections.items.length,
        videoReviewsCount: store.customerVideos.items.length,
        reviews: store.reviews.items
          .filter((r) => !pendingOnly || !r.approved)
          .slice(0, 15)
          .map((r) => ({ id: r.id, name: r.name, rating: r.rating, approved: r.approved, text: r.text.slice(0, 140) })),
      };
    }

    if (name === "navigate_admin_page") {
      const raw = String(a.path || "").trim();
      const base = raw.split("?")[0];
      if (!ALLOWED_NAV_PATHS.has(base)) {
        return { ok: false, error: `Navigation to "${base}" is not allowed.` };
      }
      go(raw);
      return { ok: true, navigatedTo: raw };
    }

    // ── Non-delete write proposals (ALWAYS require manual admin Approve click) ──
    if (name === "propose_order_status_update") {
      if (!store.hasPerm("orders", "edit")) return { ok: false, error: "Permission denied: cannot edit orders." };
      const orderId = String(a.orderId || "").trim();
      const nextStatus = String(a.nextStatus || "").trim() as Status;
      const o = store.orders.items.find((x) => x.id.toLowerCase() === orderId.toLowerCase());
      if (!o) return { ok: false, error: `Order "${orderId}" not found.` };
      if (!(nextStatus in STAGE_RANK)) return { ok: false, error: `Invalid status "${nextStatus}".` };
      if (nextStatus !== "Cancelled" && (o.status === "Cancelled" || STAGE_RANK[o.status] >= STAGE_RANK[nextStatus])) {
        return { ok: false, error: `Forward-only guard: cannot move ${o.id} from ${o.status} to ${nextStatus}.` };
      }
      const risky = nextStatus === "Confirmed" && (o.fraudRiskLevel === "high" || o.fraudRiskLevel === "critical");
      const proposal: PendingAiProposal = {
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: "propose_order_status_update",
        title: `Order ${o.id}: ${o.status} → ${nextStatus}`,
        summary: `${o.customerName} (${o.customerPhone}) • ৳${o.grand}${a.reason ? ` • Reason: ${String(a.reason)}` : ""}`,
        warning: risky ? "⚠️ High/Critical fraud risk saved on this order — verify by phone before confirming!" : undefined,
        payload: { orderId: o.id, nextStatus, reason: String(a.reason || "") },
        status: "pending",
      };
      onProposeAction(proposal);
      return { ok: true, pendingConfirmation: true, proposalId: proposal.id, message: "Confirmation card shown to admin." };
    }

    if (name === "propose_order_note_update") {
      if (!store.hasPerm("orders", "edit")) return { ok: false, error: "Permission denied: cannot edit orders." };
      const orderId = String(a.orderId || "").trim();
      const o = store.orders.items.find((x) => x.id.toLowerCase() === orderId.toLowerCase());
      if (!o) return { ok: false, error: `Order "${orderId}" not found.` };
      const proposal: PendingAiProposal = {
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: "propose_order_note_update",
        title: `Update courier / note on ${o.id}`,
        summary: [
          a.courierName && `Courier: ${String(a.courierName)}`,
          a.trackingNumber && `Tracking: ${String(a.trackingNumber)}`,
          a.note && `Note: ${String(a.note)}`,
        ].filter(Boolean).join(" • ") || "Update order fields",
        payload: {
          orderId: o.id,
          courierName: a.courierName !== undefined ? String(a.courierName) : undefined,
          trackingNumber: a.trackingNumber !== undefined ? String(a.trackingNumber) : undefined,
          trackingUrl: a.trackingUrl !== undefined ? String(a.trackingUrl) : undefined,
          note: a.note !== undefined ? String(a.note) : undefined,
        },
        status: "pending",
      };
      onProposeAction(proposal);
      return { ok: true, pendingConfirmation: true, proposalId: proposal.id };
    }

    if (name === "propose_approve_review") {
      if (!store.hasPerm("reviews", "edit")) return { ok: false, error: "Permission denied: cannot edit reviews." };
      const reviewId = String(a.reviewId || "").trim();
      const rev = store.reviews.items.find((r) => r.id === reviewId);
      if (!rev) return { ok: false, error: `Review "${reviewId}" not found.` };
      const proposal: PendingAiProposal = {
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: "propose_approve_review",
        title: `Approve review by ${rev.name}`,
        summary: `Rating ${rev.rating}/5 • "${rev.text.slice(0, 90)}"`,
        payload: { reviewId: rev.id },
        status: "pending",
      };
      onProposeAction(proposal);
      return { ok: true, pendingConfirmation: true, proposalId: proposal.id };
    }

    if (name === "propose_create_promo") {
      if (!store.hasPerm("promos", "create")) return { ok: false, error: "Permission denied: cannot create promos." };
      if (!hasFeature("prm")) return { ok: false, error: "Promo feature is locked on this package." };
      const code = String(a.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      if (!code) return { ok: false, error: "Invalid promo code." };
      const discountType = a.discountType === "Percent" ? "Percent" : "Flat";
      const discountValue = Math.max(1, Number(a.discountValue) || 0);
      const minSpend = Math.max(0, Number(a.minSpend) || 0);
      const isPublic = Boolean(a.isPublic);
      const proposal: PendingAiProposal = {
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: "propose_create_promo",
        title: `Create promo code ${code}`,
        summary: `${discountType === "Percent" ? `${discountValue}%` : `৳${discountValue}`} off • Min spend ৳${minSpend} • ${isPublic ? "Public" : "Private"}`,
        payload: { code, discountType, discountValue, minSpend, isPublic },
        status: "pending",
      };
      onProposeAction(proposal);
      return { ok: true, pendingConfirmation: true, proposalId: proposal.id };
    }

    if (name === "propose_teach_ai_rule") {
      const rule = String(a.rule || "").trim();
      if (!rule) return { ok: false, error: "Rule text is empty." };
      const proposal: PendingAiProposal = {
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: "propose_teach_ai_rule",
        title: "Save new AI Brain rule",
        summary: rule,
        payload: { rule },
        status: "pending",
      };
      onProposeAction(proposal);
      return { ok: true, pendingConfirmation: true, proposalId: proposal.id };
    }

    return { ok: false, error: `Unknown or forbidden tool "${name}". Delete and settings-write actions are disabled.` };
  };
}

/**
 * Executes an approved non-delete proposal after the admin clicks Approve.
 */
export async function executeApprovedProposal(store: AdminStore, prop: PendingAiProposal): Promise<void> {
  const p = prop.payload;
  if (prop.tool === "propose_order_status_update") {
    const id = String(p.orderId);
    const nextStatus = String(p.nextStatus) as Status;
    const patch: Partial<Order> = { status: nextStatus };
    if (nextStatus === "Delivered") patch.payStatus = "Paid";
    if (nextStatus === "Cancelled" && p.reason) patch.cancelReason = String(p.reason);
    store.orders.update(id, patch);
    store.log(`AI approved: ${id} → ${nextStatus}`, id);
    store.toast(`${id} → ${nextStatus} ✔`);
    return;
  }

  if (prop.tool === "propose_order_note_update") {
    const id = String(p.orderId);
    const patch: Partial<Order> = {};
    if (p.courierName !== undefined) patch.courierName = String(p.courierName);
    if (p.trackingNumber !== undefined) patch.trackingNumber = String(p.trackingNumber);
    if (p.trackingUrl !== undefined) patch.trackingUrl = String(p.trackingUrl);
    if (p.note !== undefined) patch.note = String(p.note);
    store.orders.update(id, patch);
    store.log(`AI approved courier/note update`, id);
    store.toast(`${id} updated ✔`);
    return;
  }

  if (prop.tool === "propose_approve_review") {
    const id = String(p.reviewId);
    store.reviews.update(id, { approved: true });
    store.log(`AI approved review`, id);
    store.toast("Review approved ✔");
    return;
  }

  if (prop.tool === "propose_create_promo") {
    const newPromo: Promo = {
      id: `prm-${Date.now()}`,
      code: String(p.code),
      visibility: p.isPublic ? "Public" : "Private",
      discountType: p.discountType === "Percent" ? "Percent" : "Flat",
      value: Number(p.discountValue || 0),
      minSpend: Number(p.minSpend || 0),
      freeDelivery: false,
      brandId: "all",
      active: true,
      note: "Created via Admin AI Copilot",
    };
    store.promos.add(newPromo);
    store.log(`AI created promo ${newPromo.code}`, newPromo.id);
    store.toast(`Promo ${newPromo.code} created ✔`);
    return;
  }

  if (prop.tool === "propose_teach_ai_rule") {
    const rule = String(p.rule || "").trim();
    if (!rule) return;
    const cur = store.settings.adminCopilot || { sop: "", learnedRules: [], templates: [], defaultLang: "bn" as const };
    if (cur.learnedRules.includes(rule)) {
      store.toast("Rule already exists");
      return;
    }
    const res = await store.setSettings({
      adminCopilot: { ...cur, learnedRules: [...cur.learnedRules, rule] },
    });
    if (res.ok) store.toast("New rule saved to AI Brain ✔");
    else store.toast(res.error || "Failed to save rule", "err");
  }
}
