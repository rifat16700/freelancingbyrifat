import { useEffect, useMemo, useState } from "react";
import { Ban, CheckCircle2, Copy, Download, MapPin, MessageCircle, Package, Phone, Printer, Save, Send, ShieldAlert, ShieldCheck, Sparkles, Trash2, Truck, X } from "lucide-react";
import { useStore } from "../store";
import { go, useRoute } from "../router";
import { Avatar, Badge, Button, Card, Check2, Chips, ConfirmButton, Drawer, Empty, Field, Input, Modal, PayBadge, Pager, SearchBox, Select, StatusBadge, Tabs, Td, Textarea, Th, usePaged } from "../components/ui";
import { FraudCheckModal } from "../components/FraudCheckModal";
import { SteadfastModal } from "../components/SteadfastModal";
import { openAdminAiCopilot } from "../components/AdminAiCopilot";
import { getSteadfastConfig } from "../lib/steadfast";
import { getRiskTagStyle, isRiskyCondition, normalizeBDPhone } from "../lib/fraudRules";
import { ago, dateFull, downloadCSV, money, timeFull } from "../lib/format";
import { hasFeature } from "../lib/features";
import { cn } from "../utils/cn";
import type { FraudReport, Order, Status } from "../types";

const FLOW: Status[] = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered"];
const NEXT: Partial<Record<Status, Status>> = { Pending: "Confirmed", Confirmed: "Processing", Processing: "Shipped", Shipped: "Delivered" };
const NEXT_LABEL: Partial<Record<Status, string>> = { Pending: "Confirm order", Confirmed: "Start processing", Processing: "Mark as shipped", Shipped: "Mark as delivered" };
const STAGE_RANK: Record<Status, number> = { Pending: 0, Confirmed: 1, Processing: 2, Shipped: 3, Delivered: 4, Cancelled: 5 };
const AUTO_DEL_30D_KEY = "rx_auto_delete_30d";
const AUTO_DEL_LAST_KEY = "rx_auto_delete_30d_last";
const THIRTY_DAYS_MS = 30 * 86400000;

const calcCollectDue = (o: Order): number => {
  if (o.status === "Cancelled" || o.status === "Delivered") return 0;
  const grand = Number(o.grand || 0);
  const adv = Number(o.advance || 0);
  const isPartialAdvance = adv > 0 && adv < grand;
  if (o.payStatus === "Paid" && !isPartialAdvance) return 0;
  return Math.max(0, grand - adv);
};

const isCodMethod = (o: Order): boolean => /cod|cash/i.test(o.method || "COD");

const isPartialAdvanceOrder = (o: Order): boolean => Number(o.advance || 0) > 0 && Number(o.advance || 0) < Number(o.grand || 0);

const hasUpfrontPayment = (o: Order): boolean =>
  Number(o.advance || 0) > 0 ||
  Boolean(o.trxId && o.trxId.trim()) ||
  Boolean(o.paymentProof && ((o.paymentProof.fields && o.paymentProof.fields.length > 0) || o.paymentProof.screenshotUrl)) ||
  !isCodMethod(o);

export function Orders() {
  const { orders, brands, t, toast, log, brandName, brandOf, settings, hasPerm } = useStore();
  // Declare permission flags before hooks (e.g. 30-day auto-delete useEffect) to avoid TDZ crashes in minified builds.
  const canEdit = hasPerm("orders", "edit");
  const canDelete = hasPerm("orders", "delete");
  const { query } = useRoute();
  const [tab, setTab] = useState<string>(query.get("failed") ? "Failed" : query.get("status") || "All");
  const [q, setQ] = useState("");
  const [pay, setPay] = useState("");
  const [method, setMethod] = useState("");
  const [type, setType] = useState("");
  const [brand, setBrand] = useState("");
  const [sort, setSort] = useState("newest");
  const [when, setWhen] = useState<"all" | "today" | "7" | "30">("all");
  const [sel, setSel] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(query.get("id"));
  const [cancelFor, setCancelFor] = useState<Order | null>(null);
  const [fraudModal, setFraudModal] = useState<{ order: Order; mode: "check" | "details" } | null>(null);
  const [steadfastOrder, setSteadfastOrder] = useState<Order | null>(null);
  const [steadfastSettingsOpen, setSteadfastSettingsOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [bulkDelOpen, setBulkDelOpen] = useState(false);
  const [bulkConflict, setBulkConflict] = useState<{ target: Status; conflicts: Order[]; valid: Order[] } | null>(null);
  const [autoDelete30d, setAutoDelete30d] = useState<boolean>(() => {
    try { return localStorage.getItem(AUTO_DEL_30D_KEY) === "1"; } catch { return false; }
  });
  const [courierDraft, setCourierDraft] = useState({ courierName: "", trackingNumber: "", trackingUrl: "", note: "" });

  const old30dOrders = useMemo(
    () => orders.items.filter((o) => {
      const ts = new Date(o.date).getTime();
      return Number.isFinite(ts) && Date.now() - ts > THIRTY_DAYS_MS;
    }),
    [orders.items]
  );

  // Automatic 30-day order cleanup (runs at most once every 24h when toggle is enabled)
  useEffect(() => {
    if (!autoDelete30d || !canDelete || old30dOrders.length === 0) return;
    try {
      const last = Number(localStorage.getItem(AUTO_DEL_LAST_KEY) || 0);
      if (Date.now() - last < 86400000) return;
      localStorage.setItem(AUTO_DEL_LAST_KEY, String(Date.now()));
    } catch {}
    const count = old30dOrders.length;
    old30dOrders.forEach((o) => orders.remove(o.id));
    log(`Auto-deleted ${count} orders older than 30 days`, "Orders");
    toast(`৩০ দিনের পুরোনো ${count}টি অর্ডার অটো ডিলিট হয়েছে`);
  }, [autoDelete30d, canDelete, old30dOrders.length]); // eslint-disable-line

  const toggleAutoDelete30d = (next: boolean) => {
    setAutoDelete30d(next);
    try { localStorage.setItem(AUTO_DEL_30D_KEY, next ? "1" : "0"); } catch {}
    toast(next ? "Auto-delete 30d+ চালু হয়েছে" : "Auto-delete 30d+ বন্ধ করা হয়েছে");
  };

  const deleteAll30dOrders = () => {
    if (!canDelete) return toast("Missing delete permission", "err");
    const ids = old30dOrders.map((o) => o.id);
    if (ids.length === 0) return setCleanupOpen(false);
    ids.forEach((id) => orders.remove(id));
    log(`Deleted ${ids.length} orders older than 30 days`, "Orders");
    toast(`৩০ দিনের পুরোনো ${ids.length}টি অর্ডার ডিলিট হয়েছে ✔`);
    setCleanupOpen(false);
  };

  const confirmBulkDelete = () => {
    if (!canDelete) return toast("Missing delete permission", "err");
    const count = sel.length;
    sel.forEach((id) => orders.remove(id));
    log(`Bulk deleted ${count} orders`, "Orders");
    toast(`${count}টি অর্ডার ডিলিট করা হয়েছে ✔`);
    setSel([]);
    setBulkDelOpen(false);
  };

  const countSiteDelivered = (phone: string) => {
    const clean = normalizeBDPhone(phone);
    if (!clean) return 0;
    return orders.items.filter((x) => x.status === "Delivered" && normalizeBDPhone(x.customerPhone) === clean).length;
  };

  const handleSaveFraudResult = (orderId: string, report: FraudReport) => {
    orders.update(orderId, {
      fraudCheck: report,
      fraudRiskLevel: report.primaryCondition.riskLevel,
    });
    log(`Fraud checked → ${report.primaryCondition.code}`, orderId);
    toast(`Fraud check saved: ${report.primaryCondition.labelBn}`);
  };

  const handleSafeConfirm = (o: Order) => {
    // Guard: if a high/critical fraud check is already saved on a pending order, show the decision gate first
    if (o.status === "Pending" && (o.fraudRiskLevel === "critical" || o.fraudRiskLevel === "high") && o.fraudCheck) {
      setFraudModal({ order: o, mode: "details" });
      return;
    }
    setStatus(o, NEXT[o.status]!);
  };

  useEffect(() => {
    setOpenId(query.get("id"));
    if (query.get("status")) setTab(query.get("status")!);
    if (query.get("failed")) setTab("Failed");
  }, [query]);

  const open = orders.items.find((o) => o.id === openId) || null;

  useEffect(() => {
    if (open) {
      setCourierDraft({
        courierName: open.courierName || "",
        trackingNumber: open.trackingNumber || "",
        trackingUrl: open.trackingUrl || "",
        note: open.note || "",
      });
    }
  }, [open?.id]); // eslint-disable-line

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: 0, Failed: 0 };
    orders.items.forEach((o) => { if (o.failed) c.Failed++; else { c.All++; c[o.status] = (c[o.status] || 0) + 1; } });
    return c;
  }, [orders.items]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const cut = when === "today" ? new Date().setHours(0, 0, 0, 0) : when === "7" ? Date.now() - 7 * 86400000 : when === "30" ? Date.now() - 30 * 86400000 : 0;
    let l = orders.items.filter((o) => {
      if (tab === "Failed" ? !o.failed : o.failed || (tab !== "All" && o.status !== tab)) return false;
      if (pay && o.payStatus !== pay) return false;
      if (method && o.method !== method) return false;
      if (type && o.type !== type) return false;
      if (brand && o.brandId !== brand) return false;
      if (cut && new Date(o.date).getTime() < cut) return false;
      if (s && !(o.id.toLowerCase().includes(s) || o.customerName.toLowerCase().includes(s) || o.customerPhone.includes(s) || o.items.some((i) => i.name.toLowerCase().includes(s)) || o.district.toLowerCase().includes(s))) return false;
      return true;
    });
    if (sort === "oldest") l = [...l].reverse();
    if (sort === "highest") l = [...l].sort((a, b) => b.grand - a.grand);
    return l;
  }, [orders.items, tab, q, pay, method, type, brand, sort, when]);
  const pg = usePaged(list, 12);
  useEffect(() => { pg.setPage(0); setSel([]); /* eslint-disable-next-line */ }, [tab, q, pay, method, type, brand, sort, when]);

  const setStatus = (o: Order, s: Status, extra?: Partial<Order>, skipSteadfastPopup = false) => {
    if (!canEdit) return toast("You don't have permission to edit orders", "err");
    const wasPending = o.status === "Pending";
    const patch: Partial<Order> = { status: s, ...extra };
    if (s === "Delivered") { patch.payStatus = "Paid"; patch.deliveryDays = o.deliveryDays || 2; }
    orders.update(o.id, patch);
    log(`Order status → ${s}`, o.id);
    toast(`${o.id} → ${s}`);
    // Auto-open SteadFast booking popup when a Pending order becomes Confirmed
    if (!skipSteadfastPopup && wasPending && s === "Confirmed" && !o.trackingNumber && getSteadfastConfig().autoPopupOnConfirm) {
      setSteadfastOrder({ ...o, ...patch });
    }
  };
  const bulk = (s: Status) => {
    if (!canEdit) return toast("Missing edit permission", "err");
    const chosen = sel.map((id) => orders.items.find((x) => x.id === id)).filter(Boolean) as Order[];
    if (chosen.length === 0) return;

    // Forward-only guard: never pull already-advanced orders (e.g. Delivered/Shipped) backwards
    const conflicts: Order[] = [];
    const valid: Order[] = [];
    for (const o of chosen) {
      const curRank = STAGE_RANK[o.status] ?? 0;
      const targetRank = STAGE_RANK[s] ?? 0;
      if (s === "Cancelled") {
        if (o.status === "Delivered" || o.status === "Cancelled") conflicts.push(o);
        else valid.push(o);
      } else {
        if (o.status === "Cancelled" || curRank >= targetRank) conflicts.push(o);
        else valid.push(o);
      }
    }

    if (conflicts.length > 0) {
      setBulkConflict({ target: s, conflicts, valid });
      return;
    }

    valid.forEach((o) => setStatus(o, s, undefined, true));
    setSel([]);
  };
  const exportCSV = () => downloadCSV("orders.csv", ["Order", "Date", "Customer", "Phone", "District", "Items", "Total", "Method", "Payment", "Status", "Courier", "Tracking"], list.map((o) => [o.id, o.date.slice(0, 16), o.customerName, o.customerPhone, o.district, o.items.map((i) => `${i.name} x${i.qty}`).join("; "), o.grand, o.method, o.payStatus, o.status, o.courierName || "", o.trackingNumber || ""]));

  const openPremiumInvoice = (o: Order, printType: "bill" | "full") => {
    const b = brandOf(o.brandId);
    const isMainBrand = !b || b.isMain || o.brandId === "main";
    const payload = {
      id: o.id,
      created_at: o.date,
      customer_name: o.customerName,
      customer_phone: o.customerPhone,
      customer_email: o.email || "",
      division: o.division || "",
      district: o.district || "",
      upazila: o.upazila || "",
      address: o.address || "",
      items: (o.items || []).map((i) => ({
        product_id: i.productId,
        name: i.name,
        quantity: i.qty,
        price: i.price,
        color: i.color,
        size: i.size,
        sku: i.sku || "",
        image: i.image || "",
      })),
      addons: Array.isArray(o.addons) ? o.addons.join(", ") : "",
      subtotal: o.subtotal,
      addon_total: o.addonTotal || 0,
      delivery_charge: o.deliveryCharge || 0,
      delivery_discount: o.deliveryDiscount || 0,
      promo_code: o.promoCode || "",
      promo_discount: o.promoDiscount || 0,
      grand_total: o.grand,
      advance_payable: o.advance || 0,
      cod_due: calcCollectDue(o),
      payment_method: o.method,
      payment_status: o.payStatus,
      payment_trx_id: o.trxId || "",
      status: o.status,
      order_type: o.type,
      brand_id: isMainBrand ? null : o.brandId,
      order_group_id: o.orderGroupId || o.id,
      _invoiceMode: "brand",
      _brandInfo: !isMainBrand && b ? {
        id: b.id,
        name: b.name,
        slug: b.slug || "",
        logo_url: b.logoUrl || settings.logo || "",
        phone: settings.whatsapp || "",
        address: settings.pickupAddress || "",
        is_main: false,
      } : undefined,
      _storeSettings: {
        store_name: settings.storeName || "",
        main_store_name: settings.storeName || "",
        logo_url: settings.logo || "",
        main_logo_url: settings.logo || "",
        whatsapp_number: settings.whatsapp || "",
        store_address: settings.pickupAddress || "",
      },
    };
    try {
      localStorage.setItem("print_order", JSON.stringify(payload));
      localStorage.setItem("print_type", printType);
    } catch {}
    if (typeof window !== "undefined" && (window as any).AndroidAdminApp?.openInvoice) {
      (window as any).AndroidAdminApp.openInvoice();
      return;
    }
    const w = window.open("/invoice", "_blank");
    if (!w) toast("Allow pop-ups to open invoice", "err");
  };

  const invoice = (o: Order) => openPremiumInvoice(o, "bill");
  const parcelSlip = (o: Order) => openPremiumInvoice(o, "full");

  const copyCourierBlock = (o: Order) => {
    const codDue = calcCollectDue(o);
    const txt = `Order: ${o.id}\nName: ${o.customerName}\nPhone: ${o.customerPhone}\nAddress: ${o.address}, ${o.upazila}, ${o.district}, ${o.division}\nCOD Amount: ${codDue} BDT\nItems: ${o.items.map((i) => `${i.name} (${i.color}/${i.size}) x${i.qty}`).join(", ")}`;
    navigator.clipboard?.writeText(txt);
    toast("Courier address block copied 📋");
  };

  const saveCourierAndNote = () => {
    if (!open || !canEdit) return;
    orders.update(open.id, {
      courierName: courierDraft.courierName.trim(),
      trackingNumber: courierDraft.trackingNumber.trim(),
      trackingUrl: courierDraft.trackingUrl.trim(),
      note: courierDraft.note.trim(),
    });
    log("Order courier/note updated", open.id);
    toast("Courier & note saved ✔");
  };

  const tabIds = hasFeature("fpay")
    ? ["All", "Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled", "Failed"]
    : ["All", "Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];
  const tabs = tabIds.map((id) => ({ id, label: id === "Failed" ? "Failed payment" : id, count: counts[id] || 0 }));

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("Orders", "অর্ডার")}</h1>
          <p className="mt-0.5 text-sm text-slate-500">{t("Confirm, pack, ship and track every order in one place.", "এক জায়গা থেকে সব অর্ডার কনফার্ম, প্যাক ও শিপ করুন।")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(hasFeature("aig") || hasFeature("aic") || hasFeature("aiv")) && (
            <Button
              variant="soft"
              icon={<Sparkles size={15} />}
              onClick={() => openAdminAiCopilot({ mode: "deep", prompt: "পেন্ডিং ও ২৪ ঘণ্টা+ পুরোনো অর্ডারগুলো ট্রায়াজ করো। ফ্রড চেক রিস্ক, পেমেন্ট স্ট্যাটাস ও অগ্রাধিকার অনুযায়ী কী কী করা উচিত সংক্ষেপে সাজিয়ে দাও।", autoRun: true })}
            >
              AI Triage
            </Button>
          )}
          <Button icon={<Truck size={15} />} onClick={() => setSteadfastSettingsOpen(true)}>SteadFast API</Button>
          {canDelete && (
            <Button
              variant="secondary"
              className={old30dOrders.length > 0 ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" : ""}
              icon={<Trash2 size={15} />}
              onClick={() => setCleanupOpen(true)}
            >
              Cleanup 30d+ ({old30dOrders.length})
            </Button>
          )}
          {hasFeature("ocsv") && <Button icon={<Download size={15} />} onClick={exportCSV}>Export {list.length} orders</Button>}
        </div>
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-4" />

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <SearchBox value={q} onChange={setQ} placeholder="Search order ID, name, phone, product, district…" className="flex-1" />
          <Chips options={[{ id: "all", label: "All time" }, { id: "today", label: "Today" }, { id: "7", label: "7 days" }, { id: "30", label: "30 days" }]} value={when} onChange={setWhen} />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 md:grid-cols-5">
          <Select value={pay} onChange={(e) => setPay(e.target.value)}><option value="">Any payment status</option><option>Unpaid</option><option>Advance Paid</option><option>Paid</option></Select>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}><option value="">Any method</option>{["COD", "bKash", "Nagad", "Online Gateway", "Binance Pay"].map((m) => <option key={m}>{m}</option>)}</Select>
          <Select value={type} onChange={(e) => setType(e.target.value)}><option value="">Delivery & pickup</option><option value="delivery">🚚 Delivery</option><option value="pickup">🚶 Pickup</option></Select>
          <Select value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">All brands</option>{brands.items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="highest">Highest amount</option></Select>
        </div>
      </Card>

      {sel.length > 0 && (canEdit || canDelete) && (
        <div className="sticky top-[72px] z-10 mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
          <span className="font-semibold">{sel.length} selected</span>
          <span className="mx-1 h-4 w-px bg-white/20" />
          {canEdit && (
            <>
              <Button size="sm" variant="primary" icon={<CheckCircle2 size={14} />} onClick={() => bulk("Confirmed")}>Confirm</Button>
              <Button size="sm" className="bg-white/10 text-white border-0 hover:bg-white/20" icon={<Truck size={14} />} onClick={() => bulk("Shipped")}>Mark shipped</Button>
              <Button size="sm" className="bg-white/10 text-white border-0 hover:bg-white/20" icon={<Ban size={14} />} onClick={() => bulk("Cancelled")}>Cancel</Button>
            </>
          )}
          {canDelete && (
            <Button size="sm" className="bg-rose-600 text-white border-0 hover:bg-rose-700" icon={<Trash2 size={14} />} onClick={() => setBulkDelOpen(true)}>Delete Selected</Button>
          )}
          <button className="ml-auto text-slate-400 hover:text-white" onClick={() => setSel([])}><X size={16} /></button>
        </div>
      )}

      <Card className="overflow-hidden">
        {list.length === 0 ? <Empty title="No orders match" sub="Try clearing a filter or search term." action={<Button onClick={() => { setQ(""); setPay(""); setMethod(""); setType(""); setBrand(""); setWhen("all"); setTab("All"); }}>Reset filters</Button>} /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead><tr>
                  <Th className="w-10"><button onClick={() => setSel(sel.length === pg.rows.length ? [] : pg.rows.map((o) => o.id))}><Check2 on={sel.length > 0 && sel.length === pg.rows.length} /></button></Th>
                  <Th>Order</Th><Th>Customer</Th><Th>Items</Th><Th>Total</Th><Th>Payment</Th><Th>Status</Th><Th className="text-right">Next step</Th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {pg.rows.map((o) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-slate-50/70" onClick={() => go(`/orders?id=${o.id}`)}>
                      <Td className="w-10"><button onClick={(e) => { e.stopPropagation(); setSel((s) => (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id])); }}><Check2 on={sel.includes(o.id)} /></button></Td>
                      <Td><div className="font-semibold text-slate-900">{o.id}</div><div className="text-xs text-slate-400">{ago(o.date)} · {brandName(o.brandId)}</div></Td>
                      <Td><div className="flex items-center gap-2.5"><Avatar name={o.customerName} size={32} /><div><div className="flex items-center gap-1.5 font-medium">{o.customerName}{o.isRepeat && <Badge tone="violet" className="!px-1.5 !py-0 text-[10px]">Repeat</Badge>}</div><div className="text-xs text-slate-400">{o.customerPhone} · {o.district}</div></div></div></Td>
                      <Td className="max-w-[220px]"><div className="truncate">{o.items[0]?.name}</div><div className="text-xs text-slate-400">{o.items.length > 1 ? `+${o.items.length - 1} more` : `${o.items[0]?.color || ""} / ${o.items[0]?.size || ""}`}</div></Td>
                      <Td><div className="font-semibold">{money(o.grand)}</div>{o.promoCode && <div className="text-[11px] text-pink-600">🏷 {o.promoCode}</div>}</Td>
                      <Td><PayBadge s={o.payStatus} /><div className="mt-0.5 text-[11px] text-slate-400">{o.method}</div></Td>
                      <Td><StatusBadge s={o.status} />{o.failed && <div className="mt-0.5 text-[11px] text-rose-500">Payment failed</div>}</Td>
                      <Td className="text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFraudModal({ order: o, mode: o.fraudCheck ? "details" : "check" });
                            }}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition",
                              o.fraudCheck
                                ? getRiskTagStyle(o.fraudCheck.primaryCondition.riskLevel, o.fraudCheck.primaryCondition.color).soft
                                : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                            )}
                            title={o.fraudCheck ? "View saved fraud check details" : "Check customer fraud risk"}
                          >
                            <ShieldAlert size={13} />
                            {o.fraudCheck
                              ? getRiskTagStyle(o.fraudCheck.primaryCondition.riskLevel, o.fraudCheck.primaryCondition.color).labelEn
                              : "Fraud Check"}
                          </button>
                          {canEdit && NEXT[o.status] && !o.failed ? (
                            <Button size="sm" variant="soft" onClick={(e) => { e.stopPropagation(); handleSafeConfirm(o); }}>
                              {NEXT_LABEL[o.status]}
                            </Button>
                          ) : !o.fraudCheck ? (
                            <span className="text-xs text-slate-300">—</span>
                          ) : null}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager {...pg} />
          </>
        )}
      </Card>

      <Drawer
        open={!!open}
        onClose={() => go("/orders")}
        title={open ? `Order ${open.id}` : ""}
        sub={open ? `${timeFull(open.date)} · ${brandName(open.brandId)}` : ""}
        footer={
          open && (
            <>
              <Button
                variant="secondary"
                className={cn(
                  open.fraudCheck && getRiskTagStyle(open.fraudCheck.primaryCondition.riskLevel, open.fraudCheck.primaryCondition.color).soft
                )}
                icon={<ShieldAlert size={15} />}
                onClick={() => setFraudModal({ order: open, mode: open.fraudCheck ? "details" : "check" })}
              >
                {open.fraudCheck ? "Fraud Details" : "Fraud Check"}
              </Button>
              {canEdit && NEXT[open.status] && !open.failed && <Button variant="primary" className="flex-1" onClick={() => handleSafeConfirm(open)}>{NEXT_LABEL[open.status]}</Button>}
              {canEdit && open.status !== "Cancelled" && open.status !== "Delivered" && (
                <Button variant="secondary" className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" icon={<Send size={14} />} onClick={() => setSteadfastOrder(open)}>
                  SteadFast
                </Button>
              )}
              {canEdit && open.status !== "Cancelled" && open.status !== "Delivered" && <Button variant="secondary" className="text-rose-600" icon={<Ban size={15} />} onClick={() => setCancelFor(open)}>Cancel</Button>}
              <Button icon={<Printer size={15} />} onClick={() => invoice(open)}>Invoice</Button>
              <Button icon={<Truck size={15} />} onClick={() => parcelSlip(open)}>Parcel Slip</Button>
              {canDelete && (
                <ConfirmButton
                  label="Delete?"
                  onConfirm={() => {
                    orders.remove(open.id);
                    log("Order deleted", open.id);
                    toast("Order permanently deleted");
                    go("/orders");
                  }}
                >
                  <Trash2 size={15} />
                </ConfirmButton>
              )}
            </>
          )
        }
      >
        {open && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex gap-1.5"><StatusBadge s={open.status} /><PayBadge s={open.payStatus} />{open.failed && <Badge tone="red">Payment failed</Badge>}</div>
              <span className="text-xl font-bold">{money(open.grand)}</span>
            </div>
            {open.status !== "Cancelled" && !open.failed && (
              <div className="flex items-center">
                {FLOW.map((s, i) => {
                  const cur = FLOW.indexOf(open.status);
                  const done = cur >= i;
                  const isCurrent = cur === i;
                  return (
                    <div key={s} className="flex flex-1 items-center last:flex-none">
                      <button disabled={!canEdit} onClick={() => setStatus(open, s)} title={`Set ${s}`} className="flex flex-col items-center gap-1 disabled:opacity-60">
                        <span className={cn("grid h-9 w-9 place-items-center rounded-full text-xs font-bold transition", done ? "bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-600/30" : "bg-slate-200 text-slate-500", isCurrent && "scale-110 ring-4 ring-indigo-200")}>{done ? "✓" : i + 1}</span>
                        <span className={cn("text-[10px]", done ? "font-semibold text-slate-700" : "text-slate-400")}>{s}</span>
                      </button>
                      {i < FLOW.length - 1 && <div className={cn("mx-1 mb-4 h-1 flex-1 rounded-full", cur > i ? "bg-gradient-to-r from-indigo-500 to-indigo-600" : "bg-slate-200")} />}
                    </div>
                  );
                })}
              </div>
            )}
            {open.status === "Cancelled" && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 shadow-sm"><b>Cancelled</b> — {open.cancelReason || "no reason recorded"}</div>}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Customer</h3>
                <button type="button" onClick={() => copyCourierBlock(open)} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">
                  <Copy size={12} /> Copy Courier Info
                </button>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <Avatar name={open.customerName} size={42} />
                  <div className="flex-1"><div className="font-bold text-slate-900">{open.customerName}</div><div className="text-sm font-semibold tabular-nums text-slate-600">{open.customerPhone}</div></div>
                  <a href={`tel:${open.customerPhone}`}><Button size="sm" variant="soft" icon={<Phone size={14} />}>Call</Button></a>
                  <a href={`https://wa.me/88${open.customerPhone}`} target="_blank" rel="noreferrer"><Button size="sm" className="border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm hover:bg-emerald-100" icon={<MessageCircle size={14} />}>WhatsApp</Button></a>
                </div>
                <div className="mt-3 flex items-start gap-2 text-sm text-slate-600">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
                  {open.type === "pickup" ? "Store pickup — " + settings.pickupAddress : `${open.address}, ${open.upazila}, ${open.district}, ${open.division}`}
                </div>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Fraud Check Intelligence</h3>
              {open.fraudCheck ? (
                (() => {
                  const fc = open.fraudCheck;
                  const cond = fc.primaryCondition;
                  const st = getRiskTagStyle(cond.riskLevel, cond.color);
                  return (
                    <div className={cn("rounded-2xl border p-4 shadow-sm", st.panel)}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("rounded-full border px-2.5 py-0.5 text-[11px] font-bold", st.pill)}>{st.labelEn}</span>
                          <span className="font-mono text-[11px] font-bold text-slate-700">#{cond.id} · {cond.labelBn}</span>
                        </div>
                        {fc.overall.successRate !== null && (
                          <span className="font-mono text-xs font-extrabold text-slate-900">সফল {fc.overall.successRate}%</span>
                        )}
                      </div>
                      <p className="mt-2 text-xs font-medium text-slate-800">{cond.actionBn}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" icon={<ShieldAlert size={13} />} onClick={() => setFraudModal({ order: open, mode: "details" })}>
                          Fraud Details
                        </Button>
                        <Button size="sm" variant="soft" onClick={() => setFraudModal({ order: open, mode: "check" })}>
                          Re-check
                        </Button>
                        {isRiskyCondition(cond.riskLevel) && open.status === "Pending" && canEdit && (
                          <Button size="sm" className="bg-rose-600 text-white hover:bg-rose-700" onClick={() => setCancelFor(open)}>
                            Cancel (Recommended)
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
                  <div className="text-xs text-slate-600">এই অর্ডার কনফার্ম করার আগে কাস্টমারের ৭-কুরিয়ার ফ্রড রিস্ক যাচাই করুন।</div>
                  <Button size="sm" variant="primary" icon={<ShieldAlert size={14} />} onClick={() => setFraudModal({ order: open, mode: "check" })}>
                    Fraud Check
                  </Button>
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Items</h3>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {open.items.map((i, k) => (
                  <div key={k} className="flex items-center gap-3 p-3.5">
                    {i.image ? <img src={i.image} alt="" className="h-10 w-10 rounded-xl object-cover border border-slate-200 shadow-sm ring-1 ring-slate-200/60" /> : <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-500 ring-1 ring-slate-200/60"><Package size={18} /></div>}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><span className="truncate text-sm font-semibold text-slate-800">{i.name}</span><span className="shrink-0 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-indigo-700 ring-1 ring-inset ring-indigo-200/60">×{i.qty}</span></div>
                      <div className="text-xs text-slate-400">{i.color} / {i.size}{i.sku ? ` · ${i.sku}` : ""}</div>
                    </div>
                    <div className="text-sm font-bold tabular-nums text-slate-900">{money(i.price * i.qty)}</div>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Payment</h3>
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm shadow-sm">
                {([["Subtotal", money(open.subtotal)], open.promoDiscount ? [`Coupon ${open.promoCode}`, "−" + money(open.promoDiscount)] : null, ["Delivery", open.deliveryDiscount ? `Free (saved ${money(open.deliveryDiscount)})` : money(open.deliveryCharge)], open.addonTotal ? [`Add-ons (${open.addons.join(", ")})`, money(open.addonTotal)] : null] as ([string, string] | null)[]).filter(Boolean).map((r, i) => <div key={i} className="flex justify-between text-slate-600"><span>{r![0]}</span><span className="font-semibold tabular-nums text-slate-800">{r![1]}</span></div>)}
                <div className="flex justify-between border-t-2 border-slate-200 pt-2.5 text-base font-extrabold text-slate-900"><span>Total</span><span className="tabular-nums">{money(open.grand)}</span></div>
                <div className="flex justify-between text-slate-600"><span>Method</span><span>{open.method}{open.trxId ? ` · TrxID: ${open.trxId}` : ""}{open.sender ? ` · Sender: ${open.sender}` : ""}</span></div>
                <div className="flex justify-between text-slate-600"><span>Advance paid</span><span className="font-semibold text-emerald-700">{money(open.advance)}</span></div>
                <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-3.5 py-2.5 font-bold text-white shadow-md shadow-indigo-600/25"><span>Collect on delivery</span><span className="tabular-nums">{money(calcCollectDue(open))}</span></div>
              </div>
              {open.paymentProof && ((open.paymentProof.fields && open.paymentProof.fields.length > 0) || open.paymentProof.screenshotUrl) && (
                <div className="mt-3 space-y-2 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-3.5 text-xs">
                  <div className="font-semibold uppercase tracking-wide text-indigo-900">
                    Verification Proof{open.paymentProof.methodName ? ` (${open.paymentProof.methodName})` : ""}
                  </div>
                  {open.paymentProof.fields?.map((f, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-3 border-b border-indigo-100/80 pb-1.5 last:border-0 last:pb-0">
                      <span className="text-slate-500">{f.label}</span>
                      <span className="text-right font-semibold text-slate-800 break-all">{f.value || "—"}</span>
                    </div>
                  ))}
                  {open.paymentProof.screenshotUrl && (
                    <div className="pt-1">
                      <div className="mb-1.5 text-slate-500">Payment Screenshot (ImgBB)</div>
                      <a
                        href={open.paymentProof.screenshotUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2 transition hover:border-indigo-300"
                      >
                        <img
                          src={open.paymentProof.screenshotUrl}
                          alt="Payment screenshot"
                          className="h-14 w-14 rounded-lg object-cover border border-slate-100"
                        />
                        <span className="font-semibold text-indigo-700 underline">View full screenshot</span>
                      </a>
                    </div>
                  )}
                </div>
              )}
              {canEdit && open.payStatus !== "Paid" && open.status !== "Cancelled" && (
                <div className="mt-3 space-y-2.5">
                  {hasUpfrontPayment(open) && open.payStatus === "Unpaid" && (
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<ShieldCheck size={14} />}
                      onClick={() => {
                        if (isPartialAdvanceOrder(open)) {
                          orders.update(open.id, { payStatus: "Advance Paid", failed: false });
                          toast("Advance payment verified ✔");
                          log("Advance payment verified", open.id);
                        } else {
                          orders.update(open.id, { payStatus: "Paid", advance: open.grand, failed: false });
                          toast("Payment verified ✔");
                          log("Prepaid payment verified", open.id);
                        }
                      }}
                    >
                      Verify Payment
                    </Button>
                  )}

                  <details className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
                    <summary className="cursor-pointer select-none font-semibold text-slate-600">
                      More payment options (COD / Manual)
                    </summary>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={() => {
                          orders.update(open.id, { payStatus: "Paid", advance: open.grand, failed: false });
                          toast("Marked as paid ✔");
                          log("Payment marked paid manually", open.id);
                        }}
                      >
                        Mark as Paid
                      </Button>
                      <span className="text-[11px] text-slate-500">Use when full cash/COD balance is settled.</span>
                    </div>
                  </details>
                </div>
              )}
            </section>

            {hasFeature("cour") && (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Courier Tracking & Admin Note</h3>
              <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Courier Name">
                    <Input
                      list="courier-list"
                      disabled={!canEdit}
                      value={courierDraft.courierName}
                      onChange={(e) => setCourierDraft({ ...courierDraft, courierName: e.target.value })}
                      placeholder="e.g. Steadfast / Pathao / RedX"
                    />
                    <datalist id="courier-list">
                      {["Steadfast", "Pathao", "RedX", "Paperfly", "Sundarban", "SA Paribahan"].map((c) => <option key={c} value={c} />)}
                    </datalist>
                  </Field>
                  <Field label="Tracking Number / Consignment ID">
                    <Input
                      disabled={!canEdit}
                      value={courierDraft.trackingNumber}
                      onChange={(e) => setCourierDraft({ ...courierDraft, trackingNumber: e.target.value })}
                      placeholder="e.g. SF-9928172"
                    />
                  </Field>
                </div>
                <Field label="Tracking URL (optional)">
                  <Input
                    disabled={!canEdit}
                    value={courierDraft.trackingUrl}
                    onChange={(e) => setCourierDraft({ ...courierDraft, trackingUrl: e.target.value })}
                    placeholder="https://steadfast.com.bd/t/…"
                  />
                </Field>
                <Field label="Private Admin Note">
                  <Textarea
                    disabled={!canEdit}
                    rows={2}
                    value={courierDraft.note}
                    onChange={(e) => setCourierDraft({ ...courierDraft, note: e.target.value })}
                    placeholder="Internal note for staff / courier packing…"
                  />
                </Field>
                {canEdit && (
                  <Button size="sm" variant="soft" icon={<Save size={14} />} onClick={saveCourierAndNote}>
                    Save Courier & Note
                  </Button>
                )}
              </div>
            </section>
            )}
          </div>
        )}
      </Drawer>

      <Modal open={!!cancelFor} onClose={() => setCancelFor(null)} title="Cancel this order?" sub="Pick a reason — it helps you learn why orders fail (see Insights)."
        footer={<Button onClick={() => setCancelFor(null)}>Keep order</Button>}>
        <div className="grid gap-2">
          {["Customer changed mind", "Not reachable on phone", "Wrong address", "Found cheaper elsewhere", "Out of stock", "Duplicate order"].map((r) => (
            <button key={r} onClick={() => { if (cancelFor) setStatus(cancelFor, "Cancelled", { cancelReason: r }); setCancelFor(null); }} className="rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-medium hover:border-rose-300 hover:bg-rose-50">{r}</button>
          ))}
        </div>
      </Modal>

      <FraudCheckModal
        order={fraudModal?.order || null}
        initialMode={fraudModal?.mode || "check"}
        sitePreviousSuccessCount={fraudModal ? countSiteDelivered(fraudModal.order.customerPhone) : 0}
        canEdit={canEdit}
        onClose={() => setFraudModal(null)}
        onSaveResult={handleSaveFraudResult}
        onConfirmOrder={(o, ignoredRisk) => {
          if (ignoredRisk) log(`Confirmed despite fraud risk (Ignored)`, o.id);
          setStatus(o, NEXT[o.status] || "Confirmed");
        }}
        onCancelOrder={(o, reason) => {
          setStatus(o, "Cancelled", { cancelReason: reason });
        }}
      />

      {/* SteadFast Packzy API v1 Booking Modal (Auto-opens on Confirm or via Settings button) */}
      <SteadfastModal
        order={steadfastOrder}
        codAmount={steadfastOrder ? calcCollectDue(steadfastOrder) : 0}
        settingsOnly={steadfastSettingsOpen}
        onClose={() => { setSteadfastOrder(null); setSteadfastSettingsOpen(false); }}
        onBooked={(orderId, info) => {
          const patch: Partial<Order> = {
            courierName: info.courierName,
            trackingNumber: info.trackingNumber,
            trackingUrl: info.trackingUrl,
          };
          if (info.markProcessing) patch.status = "Processing";
          orders.update(orderId, patch);
          log(`SteadFast booked (${info.trackingNumber})`, orderId);
          toast(`SteadFast booking saved: ${info.trackingNumber} ✔`);
        }}
      />

      {/* Forward-Only Bulk Status Conflict Warning Modal */}
      <Modal
        open={!!bulkConflict}
        onClose={() => setBulkConflict(null)}
        title={`পিছিয়ে যাওয়ার সতর্কতা (${bulkConflict?.conflicts.length || 0}টি অর্ডার)`}
        sub={bulkConflict ? `সিলেক্ট করা অর্ডারের মধ্যে কিছু অর্ডার ইতিমধ্যে "${bulkConflict.target}" ধাপের সমান/পরবর্তী ধাপে (বা Cancelled) আছে।` : ""}
        footer={
          bulkConflict && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setBulkConflict(null)}>বাতিল</Button>
              <Button
                variant="primary"
                onClick={() => {
                  const conflictSet = new Set(bulkConflict.conflicts.map((x) => x.id));
                  setSel((prev) => prev.filter((id) => !conflictSet.has(id)));
                  toast(`${bulkConflict.conflicts.length}টি অর্ডার আনচেক করা হয়েছে ✔`);
                  setBulkConflict(null);
                }}
              >
                এগুলো আনচেক করুন (Auto-Uncheck)
              </Button>
              {bulkConflict.valid.length > 0 && (
                <Button
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => {
                    bulkConflict.valid.forEach((o) => setStatus(o, bulkConflict.target, undefined, true));
                    setSel([]);
                    toast(`${bulkConflict.valid.length}টি বৈধ অর্ডার "${bulkConflict.target}" হয়েছে`);
                    setBulkConflict(null);
                  }}
                >
                  শুধু বৈধ {bulkConflict.valid.length}টি আপডেট করুন
                </Button>
              )}
            </div>
          )
        }
      >
        <div className="max-h-60 space-y-1.5 overflow-y-auto">
          {bulkConflict?.conflicts.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs">
              <div>
                <span className="font-mono font-bold text-slate-900">{c.id}</span>
                <span className="ml-2 text-slate-600">{c.customerName}</span>
              </div>
              <StatusBadge s={c.status} />
            </div>
          ))}
        </div>
      </Modal>

      {/* 30-Day Old Order Auto & Manual Cleanup Modal */}
      <Modal
        open={cleanupOpen}
        onClose={() => setCleanupOpen(false)}
        title="৩০ দিনের পুরোনো অর্ডার ক্লিনআপ"
        sub="ডেটাবেস হালকা রাখতে ৩০ দিনের পুরোনো অর্ডার অটো বা ম্যানুয়ালি ডিলিট করুন।"
        footer={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setCleanupOpen(false)}>Close</Button>
            {old30dOrders.length > 0 && (
              <Button className="bg-rose-600 text-white hover:bg-rose-700" icon={<Trash2 size={14} />} onClick={deleteAll30dOrders}>
                Delete All {old30dOrders.length} Orders Now
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-semibold text-slate-500">৩০ দিনের চেয়ে পুরোনো অর্ডার</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{old30dOrders.length}টি</div>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
            <div>
              <div className="font-bold text-slate-800">Auto-delete 30d+ orders daily</div>
              <div className="text-xs text-slate-500">চালু থাকলে প্রতিদিন একবার ৩০ দিনের পুরোনো অর্ডার অটো ডিলিট হবে।</div>
            </div>
            <input
              type="checkbox"
              checked={autoDelete30d}
              onChange={(e) => toggleAutoDelete30d(e.target.checked)}
              className="h-5 w-5 rounded accent-rose-600"
            />
          </label>
        </div>
      </Modal>

      {/* Manual Bulk Delete Confirmation Modal */}
      <Modal
        open={bulkDelOpen}
        onClose={() => setBulkDelOpen(false)}
        title={`Delete ${sel.length} selected orders?`}
        sub="এগুলো ডেটাবেস (D1) থেকে স্থায়ীভাবে মুছে যাবে। এই কাজটি ফিরিয়ে আনা যাবে না।"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setBulkDelOpen(false)}>Cancel</Button>
            <Button className="bg-rose-600 text-white hover:bg-rose-700" icon={<Trash2 size={14} />} onClick={confirmBulkDelete}>
              Yes, Delete {sel.length} Orders
            </Button>
          </div>
        }
      >
        <p className="text-xs text-slate-600">Selected IDs: <span className="font-mono">{sel.slice(0, 8).join(", ")}{sel.length > 8 ? ` +${sel.length - 8} more` : ""}</span></p>
      </Modal>
    </div>
  );
}
