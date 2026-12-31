import { useEffect, useState } from "react";
import { AlertTriangle, Bell, ChevronDown, CreditCard, Eye, EyeOff, Globe, Image, MapPin, MessageCircle, Pencil, Plug, Plus, Save, Search, Settings as Cog, Store, Trash2, Undo2, X } from "lucide-react";
import { useStore } from "../store";
import { Badge, Button, Card, CardHead, ConfirmButton, Field, Input, MediaPicker, PageHeader, Select, Textarea, Toggle } from "../components/ui";
import { CustomPaymentModal } from "../components/CustomPaymentModal";
import { convertImageUrlToPngUpload, getAdminToken, proxyFetch, uploadImageFile } from "../lib/api";
import { hasFeature } from "../lib/features";
import {
  ADMIN_DEEP_MODEL,
  ADMIN_LIVE_MODEL,
  getMasterAiKeySource,
  testDualLiveHandshake,
  type HandshakeCheck,
} from "../lib/adminAi";
import { cn } from "../utils/cn";
import { downloadJSON, money } from "../lib/format";
import type { AdminAiTemplate, CryptoCoin, CustomPaymentMethod, MessagingApp } from "../types";

type Tab = "store" | "social" | "messaging" | "seo" | "payments" | "orders" | "notify" | "integrations";
const TABS: { id: Tab; label: string; icon: typeof Cog; bn: string }[] = [
  { id: "store", label: "Store", icon: Store, bn: "স্টোর" },
  { id: "social", label: "Contact & social", icon: Globe, bn: "যোগাযোগ" },
  { id: "messaging", label: "Messaging apps", icon: MessageCircle, bn: "মেসেজ অর্ডার" },
  { id: "seo", label: "Google & SEO", icon: Search, bn: "এসইও" },
  { id: "payments", label: "Payments & Crypto", icon: CreditCard, bn: "পেমেন্ট ও ক্রিপ্টো" },
  { id: "orders", label: "Pickup & stock", icon: MapPin, bn: "পিকআপ ও স্টক" },
  { id: "notify", label: "Telegram bots", icon: Bell, bn: "টেলিগ্রাম বট" },
  { id: "integrations", label: "AI & integrations", icon: Plug, bn: "এআই ও ইন্টিগ্রেশন" },
];

const DEFAULT_MSG_APPS: { key: string; name: string; icon: string; placeholder: string }[] = [
  { key: "whatsapp", name: "WhatsApp", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/whatsapp.svg", placeholder: "8801XXXXXXXXX" },
  { key: "telegram", name: "Telegram", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/telegram.svg", placeholder: "username (no @)" },
  { key: "messenger", name: "Messenger", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/messenger.svg", placeholder: "Page username" },
  { key: "viber", name: "Viber", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/viber.svg", placeholder: "8801XXXXXXXXX" },
  { key: "signal", name: "Signal", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/signal.svg", placeholder: "+8801XXXXXXXXX" },
  { key: "imo", name: "IMO", icon: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='20' fill='%2300a0dc'/><text x='50' y='65' font-family='sans-serif' font-size='40' font-weight='bold' fill='%23fff' text-anchor='middle'>imo</text></svg>", placeholder: "8801XXXXXXXXX" },
  { key: "line", name: "LINE", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/line.svg", placeholder: "LINE ID" },
  { key: "wechat", name: "WeChat", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/wechat.svg", placeholder: "WeChat ID" },
  { key: "skype", name: "Skype", icon: "https://api.iconify.design/logos:skype.svg", placeholder: "Skype username" },
  { key: "discord", name: "Discord", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/discord.svg", placeholder: "User ID" },
  { key: "snapchat", name: "Snapchat", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/snapchat.svg", placeholder: "Username" },
  { key: "instagram", name: "Instagram", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/instagram.svg", placeholder: "Username" },
  { key: "twitter", name: "Twitter / X", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/x.svg", placeholder: "Username" },
  { key: "tiktok", name: "TikTok", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/tiktok.svg", placeholder: "@username" },
  { key: "kakaotalk", name: "KakaoTalk", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/kakaotalk.svg", placeholder: "Open Chat ID" },
  { key: "email", name: "Email", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/gmail.svg", placeholder: "you@email.com" },
  { key: "sms", name: "SMS", icon: "https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/imessage.svg", placeholder: "8801XXXXXXXXX" },
];

function Secret({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pr-10" />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </div>
  );
}
function Section({ title, sub, children, right }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Card className="mb-5">
      <CardHead title={title} sub={sub} right={right} className="rounded-t-2xl border-b border-slate-100 bg-slate-50/60" />
      <div className="space-y-3.5 px-5 py-4">{children}</div>
    </Card>
  );
}

export function Settings() {
  const s = useStore();
  const { settings, setSettings, toast, log, t, products, categories, hasPerm } = s;
  const [tab, setTab] = useState<Tab>("store");
  const [favConverting, setFavConverting] = useState(false);
  const [favConvertErr, setFavConvertErr] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [draft, setDraft] = useState(settings);
  const [newChatId, setNewChatId] = useState("");
  const [testing, setTesting] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [editCustomPay, setEditCustomPay] = useState<CustomPaymentMethod | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const customMethods: CustomPaymentMethod[] = draft.customPaymentMethods || [];
  const openNewCustomPay = () => {
    setEditCustomPay(null);
    setCustomModalOpen(true);
  };
  const openEditCustomPay = (m: CustomPaymentMethod) => {
    setEditCustomPay(m);
    setCustomModalOpen(true);
  };
  const saveCustomPay = (m: CustomPaymentMethod) => {
    const exists = customMethods.some((x) => x.id === m.id);
    const next = exists ? customMethods.map((x) => (x.id === m.id ? m : x)) : [...customMethods, m];
    d({ customPaymentMethods: next });
    setCustomModalOpen(false);
    toast("Custom method updated — click Save changes below to save to DB", "info");
  };
  const toggleCustomPay = (id: string, active: boolean) =>
    d({ customPaymentMethods: customMethods.map((x) => (x.id === id ? { ...x, active } : x)) });
  const removeCustomPay = (id: string) =>
    d({ customPaymentMethods: customMethods.filter((x) => x.id !== id) });

  useEffect(() => { setDraft(settings); }, [settings]);

  // Allow Admin AI to visually switch tabs inside /settings (e.g. SEO or Pickup & Stock) without exposing sensitive tabs to edits.
  useEffect(() => {
    const allowedTabs: Tab[] = ["store", "social", "messaging", "seo", "payments", "orders", "notify", "integrations"];
    const onSettingsUiAction = (ev: Event) => {
      const ce = ev as CustomEvent<{ actionId?: string; payload?: Record<string, any> }>;
      if (ce.detail?.actionId === "open_settings_tab") {
        const nextTab = String(ce.detail?.payload?.tab || "").trim().toLowerCase() as Tab;
        if (allowedTabs.includes(nextTab)) {
          ev.preventDefault();
          setTab(nextTab);
          setMobileMenuOpen(false);
        }
      }
    };
    window.addEventListener("rx-admin-ui-action", onSettingsUiAction);
    return () => window.removeEventListener("rx-admin-ui-action", onSettingsUiAction);
  }, []);

  const canEdit = hasPerm("settings", "edit");
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const d = (p: Partial<typeof settings>) => setDraft((x) => ({ ...x, ...p }));
  const save = async () => {
    if (!canEdit) return toast("Missing settings edit permission", "err");
    setSaving(true);
    setSaveErr(null);
    try {
      const res = await setSettings(draft);
      if (res && res.ok) {
        log("Settings saved", TABS.find((x) => x.id === tab)!.label);
        toast("Settings saved ✔");
      } else {
        const msg = res?.error || "Failed to save settings to database";
        setSaveErr(msg);
        toast("Save failed: " + msg, "err");
      }
    } catch (e: any) {
      const msg = e?.message || "Network error while saving settings";
      setSaveErr(msg);
      toast("Save failed: " + msg, "err");
    } finally {
      setSaving(false);
    }
  };

  const sitemap = () => {
    const base = (draft.canonical || (typeof window !== "undefined" && window.location.origin) || "https://yourstore.com").replace(/\/+$/, "");
    const urls = [base + "/", ...categories.items.filter((c) => c.active).map((c) => `${base}/shop?cat=${c.id}`), ...products.items.filter((p) => p.active).map((p) => `${base}/product?id=${p.id}`)];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
    a.download = "sitemap.xml";
    a.click();
    toast(`sitemap.xml with ${urls.length} URLs downloaded`);
  };

  // Messaging Apps Helpers
  const getMsgApp = (key: string, name: string): MessagingApp => {
    const found = (draft.messagingApps || []).find((a) => a.key === key);
    return found || { key, name, enabled: false, contact: "" };
  };
  const updateMsgApp = (key: string, name: string, patch: Partial<MessagingApp>) => {
    const list = [...(draft.messagingApps || [])];
    const idx = list.findIndex((a) => a.key === key);
    if (idx >= 0) list[idx] = { ...list[idx], ...patch };
    else list.push({ key, name, enabled: false, contact: "", ...patch });
    d({ messagingApps: list });
  };

  // Crypto Coins & Networks Helpers
  const coins: CryptoCoin[] = draft.cryptoCoins || [];
  const setCoins = (next: CryptoCoin[]) => d({ cryptoCoins: next });
  const addCoin = () => setCoins([...coins, { symbol: "USDT", name: "Tether", networks: [{ name: "TRC20", address: "", qr_url: "" }] }]);
  const updateCoin = (ci: number, patch: Partial<CryptoCoin>) => setCoins(coins.map((c, i) => (i === ci ? { ...c, ...patch } : c)));
  const removeCoin = (ci: number) => setCoins(coins.filter((_, i) => i !== ci));
  const addNetwork = (ci: number) => setCoins(coins.map((c, i) => (i === ci ? { ...c, networks: [...(c.networks || []), { name: "", address: "", qr_url: "" }] } : c)));
  const updateNetwork = (ci: number, ni: number, patch: { name?: string; address?: string; qr_url?: string }) =>
    setCoins(coins.map((c, i) => (i === ci ? { ...c, networks: (c.networks || []).map((n, j) => (j === ni ? { ...n, ...patch } : n)) } : c)));
  const removeNetwork = (ci: number, ni: number) =>
    setCoins(coins.map((c, i) => (i === ci ? { ...c, networks: (c.networks || []).filter((_, j) => j !== ni) } : c)));

  // Telegram Chats Helpers
  const chatList = draft.tgMainChats?.length
    ? draft.tgMainChats
    : (draft.tgMainChat || "").split(",").map((x) => x.trim()).filter(Boolean);
  const setChats = (list: string[]) => d({ tgMainChats: list, tgMainChat: list.join(", ") });

  const sendTestTelegram = async (botToken: string, chatId: string, label: string) => {
    const tok = botToken.trim();
    const target = chatId.trim();
    if (!tok || !target) return toast(`Add ${label} Bot Token and Chat ID first`, "err");
    setTesting(label);
    try {
      const r = await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: target,
          text: `✅ *${draft.storeName || "Store"}* — ${label} Telegram Bot Test OK!`,
          parse_mode: "Markdown",
        }),
      });
      const j = await r.json();
      if (j?.ok) toast(`${label} test message sent ✔`);
      else toast(j?.description || "Telegram test failed", "err");
    } catch (e: any) {
      toast(e?.message || "Telegram connection error", "err");
    } finally {
      setTesting("");
    }
  };

  // Live API Key Tests (ImgBB & Gemini AI)
  const testReviewImgbbKey = async () => {
    const key = draft.reviewImgbbKey.trim();
    if (!key) return toast("Enter a Review ImgBB API key first", "err");
    setTesting("imgbb");
    try {
      const fd = new FormData();
      fd.append("image", "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7");
      const r = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(key)}`, { method: "POST", body: fd });
      const j = await r.json();
      if (j?.success) toast("Review ImgBB API Key is valid ✔");
      else toast(j?.error?.message || "Invalid ImgBB API key", "err");
    } catch (e: any) {
      toast(e?.message || "ImgBB test failed", "err");
    } finally {
      setTesting("");
    }
  };

  const [aiProbe, setAiProbe] = useState<HandshakeCheck[] | null>(null);
  const [newRule, setNewRule] = useState("");
  const [tplDraft, setTplDraft] = useState<AdminAiTemplate | null>(null);

  const runDualAiTest = async () => {
    setTesting("dual-ai");
    try {
      const results = await testDualLiveHandshake();
      setAiProbe(results);
      if (results.every((x) => x.ok)) {
        toast("Gemini 3.8 Live ও Gemini 4 Live — দুইটাই কানেক্টেড ✔");
      } else {
        const failed = results.filter((x) => !x.ok).map((x) => `${x.model}: ${x.error}`).join(" | ");
        toast(failed || "AI handshake failed", "err");
      }
    } catch (e: any) {
      toast(e?.message || "Dual Live AI test failed", "err");
    } finally {
      setTesting("");
    }
  };

  const copilotCfg = draft.adminCopilot || { sop: "", learnedRules: [], templates: [], defaultLang: "bn" as const };
  const updateCopilot = (patch: Partial<typeof copilotCfg>) =>
    d({ adminCopilot: { ...copilotCfg, ...patch } });

  const addLearnedRule = () => {
    const clean = newRule.trim();
    if (!clean) return;
    updateCopilot({ learnedRules: [...copilotCfg.learnedRules, clean] });
    setNewRule("");
  };

  const saveTemplate = () => {
    if (!tplDraft || !tplDraft.name.trim() || !tplDraft.prompt.trim()) {
      return toast("Template name and prompt are required", "err");
    }
    const clean: AdminAiTemplate = {
      id: tplDraft.id || `tpl-${Date.now()}`,
      name: tplDraft.name.trim(),
      scope: tplDraft.scope || "all",
      prompt: tplDraft.prompt.trim(),
    };
    const exists = copilotCfg.templates.some((t) => t.id === clean.id);
    updateCopilot({
      templates: exists
        ? copilotCfg.templates.map((t) => (t.id === clean.id ? clean : t))
        : [...copilotCfg.templates, clean],
    });
    setTplDraft(null);
    toast("Template staged — Save Changes চাপুন");
  };

  const aiKeySource = getMasterAiKeySource();
  const aiKeySourceLabel =
    aiKeySource === "server_env"
      ? "Server ENV (Post-Login In-Memory)"
      : aiKeySource === "build_config"
        ? "Build Config (MASTER / GEMINI_LIVE_API_KEY)"
        : "Runtime Endpoint (/api/ai-live-token)";

  const gatewayProxyPreview =
    draft.gatewayVersion === "v2"
      ? "https://payment.freelancingbyrifat.top/proxyv2.php"
      : "https://mypay.freelancingbyrifat.top/api_proxy.php";

  const methods = [
    draft.cod && { n: "Cash on Delivery", c: "bg-emerald-100 text-emerald-700" },
    draft.bkashNumber && { n: "bKash", c: "bg-pink-100 text-pink-700" },
    draft.nagadNumber && { n: "Nagad", c: "bg-orange-100 text-orange-700" },
    draft.advanceMode === "auto" && { n: "Online Gateway", c: "bg-sky-100 text-sky-700" },
    (draft.crypto || coins.length > 0) && { n: "Binance / Crypto", c: "bg-yellow-100 text-yellow-700" },
    ...customMethods.filter((m) => m.active).map((m) => ({ n: m.name, c: "bg-indigo-100 text-indigo-700" })),
  ].filter(Boolean) as { n: string; c: string }[];

  const enabledAppsCount = (draft.messagingApps || []).filter((a) => a.enabled).length;

  const visibleTabs = TABS.filter((x) => {
    if (x.id === "messaging") return hasFeature("msg");
    if (x.id === "seo") return hasFeature("seo");
    if (x.id === "orders") return hasFeature("pkp") || hasFeature("low");
    if (x.id === "notify") return hasFeature("tg");
    if (x.id === "integrations") return hasFeature("aig") || hasFeature("aic") || hasFeature("aiv") || hasFeature("aio") || hasFeature("dev");
    return true;
  });

  return (
    <div className="pb-24">
      <PageHeader icon={<Cog size={22} />} title={t("Settings", "সেটিংস")} desc="Complete store configuration — branding, messaging apps, gateways, crypto wallets, Telegram bots & AI." />
      {saveErr && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-600" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Settings could not be saved to the server</div>
            <div className="mt-0.5 break-words font-mono text-xs text-rose-700">{saveErr}</div>
            <div className="mt-1 text-xs text-rose-600">Check Developer → API Debug Log for full request details.</div>
          </div>
          <button type="button" onClick={() => setSaveErr(null)} className="text-rose-400 hover:text-rose-700">
            <X size={16} />
          </button>
        </div>
      )}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[230px_1fr]">
        {/* Mobile Minimal Category Picker */}
        <div className="min-w-0 lg:hidden">
          {(() => {
            const activeTab = visibleTabs.find((x) => x.id === tab) || visibleTabs[0];
            const ActiveIcon = activeTab.icon;
            return (
              <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                      <ActiveIcon size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-400">{t("Settings section", "সেটিংস সেকশন")}</div>
                      <div className="truncate text-sm font-bold text-slate-900">{s.lang === "bn" ? activeTab.bn : activeTab.label}</div>
                    </div>
                  </div>
                  <ChevronDown size={18} className={cn("shrink-0 text-slate-400 transition-transform", mobileMenuOpen && "rotate-180")} />
                </button>
                {mobileMenuOpen && (
                  <div className="grid grid-cols-2 gap-1.5 border-t border-slate-100 p-2.5">
                    {visibleTabs.map((x) => {
                      const active = tab === x.id;
                      return (
                        <button
                          key={x.id}
                          type="button"
                          onClick={() => { setTab(x.id); setMobileMenuOpen(false); }}
                          className={cn(
                            "flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition",
                            active ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                          )}
                        >
                          <x.icon size={15} className="shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{s.lang === "bn" ? x.bn : x.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        <nav className="hidden gap-1 lg:flex lg:flex-col">
          {visibleTabs.map((x) => (
            <button key={x.id} onClick={() => setTab(x.id)} className={cn("flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition", tab === x.id ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20" : "text-slate-600 hover:bg-white")}>
              <x.icon size={17} />
              <span className="flex-1">{s.lang === "bn" ? x.bn : x.label}</span>
              {x.id === "messaging" && enabledAppsCount > 0 && (
                <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold", tab === x.id ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-700")}>{enabledAppsCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {tab === "store" && (
            <Section title="Store information" sub="Shown in the header, footer and invoices.">
              <Field label="Store name"><Input value={draft.storeName} onChange={(e) => d({ storeName: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Store Logo (Upload or URL)" hint="Uploaded directly in original format (no WebP conversion).">
                  <MediaPicker
                    value={draft.logo}
                    onChange={(v) => d({ logo: v })}
                    onUploadFile={(f) => uploadImageFile(f, { format: "original" })}
                    placeholder="Upload store logo or paste URL…"
                  />
                </Field>
                <Field label="Favicon (Upload or URL)" hint="Google Search requires PNG/ICO (1:1 square, ≥48px). Uploads auto-save as 192×192 PNG.">
                  <MediaPicker
                    value={draft.favicon}
                    onChange={(v) => { setFavConvertErr(""); d({ favicon: v }); }}
                    onUploadFile={(f) => uploadImageFile(f, { format: "png", squareSize: 192 })}
                    placeholder="Upload favicon or paste PNG/ICO URL…"
                  />
                </Field>
              </div>
              {(() => {
                const activeFav = (draft.favicon || draft.logo || "").trim();
                const isWebpFav = /\.webp(\?|$)/i.test(activeFav) || /^data:image\/webp/i.test(activeFav);
                if (!activeFav || !isWebpFav) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-semibold">Your current favicon/logo is WebP</p>
                        <p className="text-amber-800/90">Google Search does not officially support WebP favicons. Convert it to a 192×192 PNG so Google shows your store logo quickly.</p>
                        {favConvertErr && <p className="mt-1 font-medium text-rose-700">{favConvertErr}</p>}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={favConverting}
                      onClick={async () => {
                        setFavConverting(true);
                        setFavConvertErr("");
                        try {
                          const pngUrl = await convertImageUrlToPngUpload(activeFav, 192);
                          if (pngUrl) {
                            d({ favicon: pngUrl });
                            toast("Converted to 192×192 PNG — click Save changes to publish");
                          }
                        } catch (err) {
                          setFavConvertErr(err instanceof Error ? err.message : "Conversion failed");
                        } finally {
                          setFavConverting(false);
                        }
                      }}
                    >
                      {favConverting ? "Converting…" : "Convert to PNG (192×192) for Google"}
                    </Button>
                  </div>
                );
              })()}
              <Field label="Footer text"><Input value={draft.footer} onChange={(e) => d({ footer: e.target.value })} placeholder="© 2026 Your Store. All rights reserved." /></Field>
            </Section>
          )}

          {tab === "social" && (
            <>
              <Section title="Contact & social links" sub="Used for footer social icons and quick customer contact.">
                <Field label="WhatsApp number" hint="With country code, e.g. 8801XXXXXXXXX"><Input value={draft.whatsapp} onChange={(e) => d({ whatsapp: e.target.value.replace(/\D/g, "") })} /></Field>
                <Field label="Contact Email" hint="Shown in footer contact & About page"><Input type="email" value={draft.contactEmail || ""} onChange={(e) => d({ contactEmail: e.target.value })} placeholder="support@yourstore.com" /></Field>
                <Field label="Facebook page"><Input value={draft.facebook} onChange={(e) => d({ facebook: e.target.value })} placeholder="https://facebook.com/yourpage" /></Field>
                <Field label="Instagram"><Input value={draft.instagram} onChange={(e) => d({ instagram: e.target.value })} placeholder="https://instagram.com/yourpage" /></Field>
                <Field label="YouTube"><Input value={draft.youtube} onChange={(e) => d({ youtube: e.target.value })} placeholder="https://youtube.com/@yourchannel" /></Field>
                <Field label="TikTok" hint="Profile URL or @username"><Input value={draft.tiktok || ""} onChange={(e) => d({ tiktok: e.target.value })} placeholder="https://tiktok.com/@yourpage" /></Field>
              </Section>

              <Section
                title="Floating Support Dock"
                sub="Controls the animated expandable support button shown on every storefront page. Only enabled & filled channels appear."
              >
                {(() => {
                  const dock = draft.supportDock || {
                    whatsappEnabled: true,
                    whatsapp: draft.whatsapp || "",
                    telegramEnabled: false,
                    telegram: "",
                    callEnabled: false,
                    call: "",
                    imoEnabled: false,
                    imo: "",
                    aiEnabled: true,
                  };
                  const setDock = (patch: Partial<typeof dock>) => d({ supportDock: { ...dock, ...patch } });
                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3">
                        <span className="w-28 shrink-0 text-sm font-semibold text-slate-800">WhatsApp</span>
                        <div className="min-w-[180px] flex-1">
                          <Input
                            value={dock.whatsapp}
                            onChange={(e) => setDock({ whatsapp: e.target.value.replace(/[^\d+]/g, "") })}
                            placeholder={draft.whatsapp || "8801XXXXXXXXX"}
                            className="h-9 text-xs"
                          />
                        </div>
                        <Toggle checked={dock.whatsappEnabled} onChange={(v) => setDock({ whatsappEnabled: v })} />
                      </div>

                      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3">
                        <span className="w-28 shrink-0 text-sm font-semibold text-slate-800">Telegram</span>
                        <div className="min-w-[180px] flex-1">
                          <Input
                            value={dock.telegram}
                            onChange={(e) => setDock({ telegram: e.target.value })}
                            placeholder="username (no @) or +8801XXXXXXXXX"
                            className="h-9 text-xs"
                          />
                        </div>
                        <Toggle checked={dock.telegramEnabled} onChange={(v) => setDock({ telegramEnabled: v })} />
                      </div>

                      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3">
                        <span className="w-28 shrink-0 text-sm font-semibold text-slate-800">Direct Call</span>
                        <div className="min-w-[180px] flex-1">
                          <Input
                            value={dock.call}
                            onChange={(e) => setDock({ call: e.target.value.replace(/[^\d+]/g, "") })}
                            placeholder="01XXXXXXXXX or +8801XXXXXXXXX"
                            className="h-9 text-xs"
                          />
                        </div>
                        <Toggle checked={dock.callEnabled} onChange={(v) => setDock({ callEnabled: v })} />
                      </div>

                      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3">
                        <span className="w-28 shrink-0 text-sm font-semibold text-slate-800">IMO</span>
                        <div className="min-w-[180px] flex-1">
                          <Input
                            value={dock.imo}
                            onChange={(e) => setDock({ imo: e.target.value.replace(/[^\d+]/g, "") })}
                            placeholder="8801XXXXXXXXX"
                            className="h-9 text-xs"
                          />
                        </div>
                        <Toggle checked={dock.imoEnabled} onChange={(v) => setDock({ imoEnabled: v })} />
                      </div>

                      {(hasFeature("aic") || hasFeature("aiv")) && (
                        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                          <Toggle
                            checked={dock.aiEnabled}
                            onChange={(v) => setDock({ aiEnabled: v })}
                            label="Live AI Copilot"
                            hint="Opens direct Gemini Live WebSocket assistant on demand using secret Cloudflare ENV (GEMINI_LIVE_API_KEY)."
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                            <div>
                              <div className="text-xs font-semibold text-slate-800">AI Max Bargaining Discount (৳)</div>
                              <div className="text-[11px] text-slate-500">Private product-only discount cap AI can negotiate (default ৳50, never applies to delivery).</div>
                            </div>
                            <Input
                              type="number"
                              min={0}
                              max={5000}
                              value={draft.maxAiDiscount ?? 50}
                              onChange={(e) => d({ maxAiDiscount: Math.max(0, Math.min(5000, Number(e.target.value) || 0)) })}
                              className="h-9 w-24 text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </Section>
            </>
          )}

          {tab === "messaging" && (
            <Section
              title="Messaging Apps (Order via Message)"
              sub="Turn on any apps below and enter your phone/username. Enabled apps appear on product pages when “Order via message” is active."
              right={<Badge tone="indigo">{enabledAppsCount} active</Badge>}
            >
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 px-4 py-1">
                <Toggle
                  checked={draft.msgOrder}
                  onChange={(v) => d({ msgOrder: v })}
                  label="Enable “Order via Message” buttons on Product Pages"
                  hint="Shows all enabled messaging apps below on product pages."
                />
              </div>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {DEFAULT_MSG_APPS.map((app) => {
                  const cur = getMsgApp(app.key, app.name);
                  return (
                    <div key={app.key} className={cn("flex flex-wrap items-center gap-3 px-4 py-3 transition", cur.enabled && "bg-indigo-50/30")}>
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white p-1.5">
                        <img src={app.icon} alt={app.name} className="h-5 w-5 object-contain" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                      </div>
                      <span className="w-28 shrink-0 text-sm font-semibold text-slate-800">{app.name}</span>
                      <div className="min-w-[180px] flex-1">
                        <Input
                          value={cur.contact}
                          onChange={(e) => updateMsgApp(app.key, app.name, { contact: e.target.value })}
                          placeholder={app.placeholder}
                          className="h-9 text-xs"
                        />
                      </div>
                      <Toggle checked={cur.enabled} onChange={(v) => updateMsgApp(app.key, app.name, { enabled: v })} />
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {tab === "seo" && (
            <>
              <Section title="Google search appearance" sub="How your homepage looks on Google and Facebook share cards.">
                <Field label="Title"><Input data-ai-field="seo_title" value={draft.seoTitle} onChange={(e) => d({ seoTitle: e.target.value })} /></Field>
                <Field label="Description" hint={`${draft.seoDesc.length} characters — aim for 120–160`}><Textarea data-ai-field="seo_desc" value={draft.seoDesc} onChange={(e) => d({ seoDesc: e.target.value })} rows={3} /></Field>
                <Field label="Keywords" hint="Comma separated"><Input data-ai-field="seo_keywords" value={draft.seoKeywords} onChange={(e) => d({ seoKeywords: e.target.value })} /></Field>
                <Field label="Social Share Image (OG Image)">
                  <MediaPicker value={draft.seoOgImage} onChange={(v) => d({ seoOgImage: v })} placeholder="Upload default 1200×630 share image or paste URL…" />
                </Field>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">Google Preview</div>
                  <div className="mt-1 truncate text-lg text-blue-700">{draft.seoTitle || draft.storeName}</div>
                  <div className="text-xs text-emerald-700">{draft.canonical || "https://yourstore.com"}/</div>
                  <div className="mt-0.5 line-clamp-2 text-sm text-slate-600">{draft.seoDesc}</div>
                </div>
              </Section>
              <Section title="Advanced SEO">
                <Field label="Main web address (Canonical Site URL)" hint="Leave empty to use the current domain automatically."><Input data-ai-field="seo_canonical" value={draft.canonical} onChange={(e) => d({ canonical: e.target.value })} placeholder="https://mystore.com" /></Field>
                <Field label="Google Search Console Verification Code" hint="Leave empty if you verified using DNS."><Input data-ai-field="seo_gsc" value={draft.gsc} onChange={(e) => d({ gsc: e.target.value })} /></Field>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
                  <div><div className="font-medium">XML sitemap</div><div className="text-sm text-slate-500">All active products and categories in one file for Google Search Console.</div></div>
                  <Button onClick={sitemap}>Download sitemap.xml</Button>
                </div>
              </Section>
            </>
          )}

          {tab === "payments" && (
            <>
              <Card className="mb-5 border-indigo-100 bg-indigo-50/50 p-5">
                <div className="mb-2 text-sm font-semibold text-indigo-900">Active checkout payment methods</div>
                <div className="flex flex-wrap gap-2">{methods.length ? methods.map((m) => <span key={m.n} className={cn("rounded-xl px-3.5 py-2 text-sm font-semibold", m.c)}>{m.n}</span>) : <span className="text-xs text-slate-500">Configure a method below</span>}</div>
              </Card>

              <Section title="Cash on delivery & advance" sub="Advance payments protect you from fake orders.">
                {hasFeature("cod") && <Toggle checked={draft.cod} onChange={(v) => d({ cod: v })} label="Allow Cash on Delivery (COD)" hint="Off = customers must pay online / bKash / Nagad first." />}
                {hasFeature("fun") && <Toggle checked={draft.funPromise} onChange={(v) => d({ funPromise: v })} label="Fun promise checkboxes" hint="Light-hearted “I promise to receive the parcel” tick boxes for COD." />}
                {hasFeature("wa") && <Toggle checked={draft.allowWhatsappOrder} onChange={(v) => d({ allowWhatsappOrder: v })} label="WhatsApp direct order button" hint="Quick WhatsApp button on product pages." />}
                {hasFeature("adv") && (
                  <>
                    <Field label="Advance amount (৳)" hint={draft.advanceAmount === 0 ? "No advance — pure COD" : draft.advanceAmount === -1 ? "Advance equals the delivery charge" : `Customers pay ${money(draft.advanceAmount)} in advance`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input type="number" value={draft.advanceAmount} onChange={(e) => d({ advanceAmount: Number(e.target.value) })} className="!w-32" />
                        {[["None (0)", 0], ["= Delivery charge (-1)", -1], ["৳100", 100], ["৳200", 200]].map(([l, v]) => <Button key={l as string} size="sm" variant={draft.advanceAmount === v ? "soft" : "secondary"} onClick={() => d({ advanceAmount: v as number })}>{l}</Button>)}
                      </div>
                    </Field>
                    <Field label="Advance payment method">
                      <Select value={draft.advanceMode} onChange={(e) => d({ advanceMode: e.target.value as "manual" | "auto" })}>
                        <option value="manual">Manual — bKash / Nagad (Customer enters TrxID)</option>
                        {hasFeature("ogw") && <option value="auto">Auto — Online Payment Gateway redirect</option>}
                      </Select>
                    </Field>
                  </>
                )}
              </Section>

              {(hasFeature("mfs") || hasFeature("bnm")) && (
              <Section title="Manual Payment Numbers (bKash, Nagad & Manual Binance UID)" sub="Customers send money to these accounts and submit TrxID / Order ID.">
                <div className="grid gap-4 sm:grid-cols-3">
                  {hasFeature("mfs") && <Field label="bKash Number"><Input value={draft.bkashNumber} onChange={(e) => d({ bkashNumber: e.target.value })} placeholder="01XXXXXXXXX" maxLength={11} /></Field>}
                  {hasFeature("mfs") && <Field label="Nagad Number"><Input value={draft.nagadNumber} onChange={(e) => d({ nagadNumber: e.target.value })} placeholder="01XXXXXXXXX" maxLength={11} /></Field>}
                  {hasFeature("bnm") && <Field label="Manual Binance Pay UID"><Input value={draft.binanceManualUid} onChange={(e) => d({ binanceManualUid: e.target.value })} placeholder="e.g. 123456789" /></Field>}
                </div>
              </Section>
              )}

              {hasFeature("cpm") && (
              <Section
                title="Custom Payment Methods"
                sub="Add banks, mobile wallets, or any custom manual method with flexible details, verification fields, and ImgBB screenshot proof."
                right={
                  <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={openNewCustomPay}>
                    Add payment method
                  </Button>
                }
              >
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                  <div className="grid gap-2.5 sm:grid-cols-12 sm:items-end">
                    <div className="sm:col-span-9">
                      <Field label="ImgBB API Key (Gateway photos & customer screenshots)" hint="ImgBB URL is saved directly in D1 so customer payment screenshots stay lightweight.">
                        <Secret value={draft.reviewImgbbKey || draft.imgbbApiKey} onChange={(v) => d({ reviewImgbbKey: v, imgbbApiKey: v })} placeholder="Your ImgBB API Key" />
                      </Field>
                    </div>
                    <div className="sm:col-span-3 flex justify-end">
                      <Button size="sm" onClick={testReviewImgbbKey} disabled={testing === "imgbb"} className="w-full sm:w-auto">
                        {testing === "imgbb" ? "Testing…" : "Test ImgBB"}
                      </Button>
                    </div>
                  </div>
                </div>

                {customMethods.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    No custom payment methods added yet. Click <b>Add payment method</b> to create Bank Transfer, Rocket, Upay, etc.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {customMethods.map((cm) => (
                      <div key={cm.id} className={cn("flex flex-wrap items-center gap-3 rounded-2xl border p-3.5 transition", cm.active ? "border-slate-200 bg-white" : "border-slate-200/70 bg-slate-50/70 opacity-75")}>
                        <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                          {cm.photoUrl ? (
                            <img src={cm.photoUrl} alt={cm.name} className="h-full w-full object-cover" />
                          ) : (
                            <Image size={18} className="text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">{cm.name}</span>
                            <Badge tone={cm.active ? "green" : "slate"}>{cm.active ? "Active" : "Off"}</Badge>
                            <Badge tone="indigo">{cm.details.length} details</Badge>
                            <Badge tone="slate">{cm.verifyFields.length} verify fields</Badge>
                            <Badge tone={cm.screenshotEnabled ? (cm.screenshotRequired ? "amber" : "blue") : "slate"}>
                              {cm.screenshotEnabled ? (cm.screenshotRequired ? "Screenshot: Required" : "Screenshot: Optional") : "No Screenshot"}
                            </Badge>
                          </div>
                          {cm.subtitle && <div className="mt-0.5 truncate text-xs text-slate-500">{cm.subtitle}</div>}
                        </div>
                        <div className="flex items-center gap-2">
                          <Toggle checked={cm.active} onChange={(v) => toggleCustomPay(cm.id, v)} />
                          <Button size="sm" icon={<Pencil size={13} />} onClick={() => openEditCustomPay(cm)}>Edit</Button>
                          <ConfirmButton onConfirm={() => removeCustomPay(cm.id)}><Trash2 size={15} /></ConfirmButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
              )}

              {hasFeature("ogw") && (
              <Section title="⚡ Online Payment Gateway (v1 / v2)" sub="Automatic bKash/Nagad/Card checkout gateway.">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Gateway Version">
                    <Select value={draft.gatewayVersion || "v1"} onChange={(e) => d({ gatewayVersion: e.target.value })}>
                      <option value="v1">🔄 v1 — Old Gateway (api_proxy.php)</option>
                      <option value="v2">🚀 v2 — New Gateway (proxyv2.php)</option>
                    </Select>
                  </Field>
                  <Field label="Gateway Proxy URL (Auto)">
                    <Input value={gatewayProxyPreview} readOnly className="bg-slate-50 text-slate-500 font-mono text-xs" />
                  </Field>
                  <Field label="Gateway API Key (v1)"><Secret value={draft.gatewayKey} onChange={(v) => d({ gatewayKey: v })} placeholder="Your secret API key for v1" /></Field>
                  <Field label="Gateway API Key (v2)"><Secret value={draft.gatewayKeyV2} onChange={(v) => d({ gatewayKeyV2: v })} placeholder="Your secret API key for v2" /></Field>
                </div>
              </Section>
              )}

              {(hasFeature("cry") || hasFeature("web3")) && (
              <Section title="🪙 Crypto & Binance Pay (Auto Verification + Multi-Network Wallets)" sub="Accept Binance Pay & On-chain Crypto with custom networks & QR codes.">
                <Toggle checked={draft.crypto} onChange={(v) => d({ crypto: v })} label="Enable Crypto / Binance Pay at Checkout" />
                <div className="grid gap-4 sm:grid-cols-2">
                  {hasFeature("cry") && <Field label="Auto Binance Pay UID"><Input value={draft.binanceUid} onChange={(e) => d({ binanceUid: e.target.value })} placeholder="e.g. 123456789" /></Field>}
                  <Field label="1 USD = ? BDT" hint="Conversion rate for USDT / Crypto checkout"><Input type="number" step="0.01" value={draft.usdRate} onChange={(e) => d({ usdRate: Number(e.target.value) })} /></Field>
                  {hasFeature("web3") && <Field label="Web3 Merchant Wallet Address (BSC BEP-20 USDT)" hint="Direct WalletConnect / MetaMask / Trust Wallet / Binance Web3 receiving address (0x...)" className="sm:col-span-2"><Input value={draft.web3WalletAddress} onChange={(e) => d({ web3WalletAddress: e.target.value.trim() })} placeholder="0xYourBscUsdtReceivingWalletAddress" className="font-mono text-xs" /></Field>}
                  {hasFeature("cry") && <Field label="Binance API Key"><Secret value={draft.binanceApiKey} onChange={(v) => d({ binanceApiKey: v })} placeholder="Your Binance API Key" /></Field>}
                  {hasFeature("cry") && <Field label="Binance API Secret"><Secret value={draft.binanceApiSecret} onChange={(v) => d({ binanceApiSecret: v })} placeholder="Your Binance API Secret" /></Field>}
                  <Field label="Verification System (verify_mode)" className="sm:col-span-2">
                    <Select value={draft.gateway || "cloudflare"} onChange={(e) => d({ gateway: e.target.value })}>
                      <option value="cloudflare">☁️ Cloudflare Proxy (Default & Recommended) — Edge verify</option>
                      <option value="auto">🔄 Auto — PHP proxy with Supabase backup</option>
                      <option value="php_only">🔵 PHP Proxy Only — cPanel / AlwaysData PHP proxy</option>
                      <option value="supabase_only">🟠 Supabase Edge Function Only</option>
                      <option value="hugging_face">🤗 Hugging Face API — External Backend</option>
                    </Select>
                  </Field>
                  <Field label="Binance PHP Proxy URL (optional)"><Input value={draft.binanceProxyUrl} onChange={(e) => d({ binanceProxyUrl: e.target.value })} placeholder="https://mypay.../binance_proxy.php" /></Field>
                  <Field label="Supabase Edge Verify URL (optional)"><Input value={draft.supabaseEdgeUrl} onChange={(e) => d({ supabaseEdgeUrl: e.target.value })} placeholder="https://...supabase.co/functions/v1/verify-payment" /></Field>
                  <Field label="Hugging Face Verify URL (optional)" className="sm:col-span-2"><Input value={draft.hfApiUrl} onChange={(e) => d({ hfApiUrl: e.target.value })} placeholder="https://[SPACE].hf.space/api/verify-payment" /></Field>
                </div>

                {/* Structured Crypto Coins & Networks */}
                <div className="border-t border-slate-100 pt-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">On-Chain Crypto Coins, Networks & QR Codes</div>
                      <div className="text-xs text-slate-500">Add coins (e.g. USDT, BTC, TON) and their networks (TRC20, BEP20, ERC20) with wallet address & QR upload.</div>
                    </div>
                    <Button size="sm" variant="soft" icon={<Plus size={14} />} onClick={addCoin}>Add Coin</Button>
                  </div>
                  <div className="space-y-3">
                    {coins.length === 0 && <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">No crypto coins configured yet. Click “Add Coin” to add USDT, BTC, etc.</div>}
                    {coins.map((coin, cIdx) => (
                      <div key={cIdx} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                        <div className="flex flex-wrap items-end gap-2.5">
                          <Field label="Symbol" className="w-28"><Input value={coin.symbol} onChange={(e) => updateCoin(cIdx, { symbol: e.target.value.toUpperCase() })} placeholder="USDT" className="h-9 font-mono text-xs" /></Field>
                          <Field label="Coin Name" className="flex-1 min-w-[140px]"><Input value={coin.name} onChange={(e) => updateCoin(cIdx, { name: e.target.value })} placeholder="Tether" className="h-9 text-xs" /></Field>
                          <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" icon={<Trash2 size={14} />} onClick={() => removeCoin(cIdx)}>Remove</Button>
                        </div>
                        <div className="space-y-2 border-l-2 border-indigo-400 pl-3">
                          {(coin.networks || []).map((net, nIdx) => (
                            <div key={nIdx} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                              <div className="grid gap-2 sm:grid-cols-[130px_1fr_auto]">
                                <Input value={net.name} onChange={(e) => updateNetwork(cIdx, nIdx, { name: e.target.value })} placeholder="Network (TRC20)" className="h-8 text-xs font-semibold" />
                                <Input value={net.address} onChange={(e) => updateNetwork(cIdx, nIdx, { address: e.target.value })} placeholder="Wallet Address" className="h-8 font-mono text-xs" />
                                <button type="button" onClick={() => removeNetwork(cIdx, nIdx)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><X size={14} /></button>
                              </div>
                              <MediaPicker value={net.qr_url || ""} onChange={(v) => updateNetwork(cIdx, nIdx, { qr_url: v })} placeholder="QR Code image URL or click Upload…" />
                            </div>
                          ))}
                          <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => addNetwork(cIdx)}>Add Network</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Section>
              )}
            </>
          )}

          {tab === "orders" && (
            <>
              {hasFeature("pkp") && (
              <Section title="🚶 Store pickup" sub="Let nearby customers collect from your shop.">
                <Toggle checked={draft.pickup} onChange={(v) => d({ pickup: v })} label="Allow pickup from store" hint="Shows a “Pickup from store” button on product pages." />
                <Field label="Shop address"><Input data-ai-field="pickup_address" value={draft.pickupAddress} onChange={(e) => d({ pickupAddress: e.target.value })} placeholder="Shop #5, Mirpur 10, Dhaka" /></Field>
                <Field label="Google Maps link"><Input data-ai-field="pickup_map" value={draft.pickupMap} onChange={(e) => d({ pickupMap: e.target.value })} placeholder="https://maps.google.com/…" /></Field>
              </Section>
              )}
              {hasFeature("low") && (
              <Section title="Stock alerts">
                <Field label="Warn me when a variant has this many left or fewer">
                  <Input data-ai-field="low_stock_limit" type="number" min={0} value={draft.lowStockLimit} onChange={(e) => d({ lowStockLimit: Number(e.target.value) })} className="!w-32" />
                </Field>
              </Section>
              )}
            </>
          )}

          {tab === "notify" && (
            <>
              <Section title="Telegram bots (Order, Pickup & Draft notifications)" sub="Instant order alerts on your phone. Add multiple Chat IDs for team members.">
                <Field label="Main Order Bot Token">
                  <Secret value={draft.tgMainToken} onChange={(v) => d({ tgMainToken: v })} placeholder="123456:ABC-DEF…" />
                </Field>
                <Field label="Main Order Chat IDs" hint="Add one or more Telegram Chat IDs to receive order notifications">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {chatList.map((cid) => (
                      <span key={cid} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 font-mono text-xs font-semibold text-indigo-700">
                        {cid}
                        <button type="button" onClick={() => setChats(chatList.filter((x) => x !== cid))}><X size={12} /></button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={newChatId}
                      onChange={(e) => setNewChatId(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && newChatId.trim()) {
                          e.preventDefault();
                          setChats([...new Set([...chatList, newChatId.trim()])]);
                          setNewChatId("");
                        }
                      }}
                      placeholder="Enter Chat ID (e.g. 5513474694) and click Add"
                    />
                    <Button icon={<Plus size={14} />} onClick={() => { if (newChatId.trim()) { setChats([...new Set([...chatList, newChatId.trim()])]); setNewChatId(""); } }}>Add Chat ID</Button>
                  </div>
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Draft / Abandoned Order Bot Token"><Secret value={draft.tgDraftToken} onChange={(v) => d({ tgDraftToken: v })} placeholder="Optional separate draft bot" /></Field>
                  <Field label="Draft / Abandoned Chat ID"><Input value={draft.tgDraftChat} onChange={(e) => d({ tgDraftChat: e.target.value })} placeholder="Chat ID for draft orders" /></Field>
                  <Field label="Store Pickup Bot Token"><Secret value={draft.tgPickupToken} onChange={(v) => d({ tgPickupToken: v })} /></Field>
                  <Field label="Store Pickup Chat ID"><Input value={draft.tgPickupChat} onChange={(e) => d({ tgPickupChat: e.target.value })} /></Field>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={testing === "Main Order"} onClick={() => sendTestTelegram(draft.tgMainToken, chatList[0] || draft.tgMainChat, "Main Order")}>Test Main Bot</Button>
                  {draft.tgDraftToken && <Button disabled={testing === "Draft"} onClick={() => sendTestTelegram(draft.tgDraftToken, draft.tgDraftChat, "Draft")}>Test Draft Bot</Button>}
                  {draft.tgPickupToken && <Button disabled={testing === "Pickup"} onClick={() => sendTestTelegram(draft.tgPickupToken, draft.tgPickupChat, "Pickup")}>Test Pickup Bot</Button>}
                </div>
              </Section>
              <Section title="What should I be told about?">
                <div className="divide-y divide-slate-100">
                  <Toggle checked={draft.notifyNew} onChange={(v) => d({ notifyNew: v })} label="New order" />
                  <Toggle checked={draft.notifyCancel} onChange={(v) => d({ notifyCancel: v })} label="Order cancelled" />
                  <Toggle checked={draft.notifyReview} onChange={(v) => d({ notifyReview: v })} label="New review" />
                  <Toggle checked={draft.notifyLowStock} onChange={(v) => d({ notifyLowStock: v })} label="Low stock" />
                </div>
              </Section>
            </>
          )}

          {tab === "integrations" && (
            <>
              <Section title="Photo uploads (Cloudflare R2 & ImgBB)" sub="Where product, category, banner and customer review photos are stored.">
                <Field label="Admin Primary Image Provider">
                  <Select value={draft.imageProvider} onChange={(e) => d({ imageProvider: e.target.value })}>
                    <option value="R2">Cloudflare R2 (Recommended — your own bucket)</option>
                    <option value="ImgBB">ImgBB API</option>
                  </Select>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Admin ImgBB API Key (fallback)"><Secret value={draft.imgbbApiKey} onChange={(v) => d({ imgbbApiKey: v })} placeholder="imgbb.com API Key" /></Field>
                  <Field label="Customer Review ImgBB API Key">
                    <div className="flex gap-2">
                      <div className="flex-1"><Secret value={draft.reviewImgbbKey} onChange={(v) => d({ reviewImgbbKey: v })} placeholder="Separate ImgBB key for customer reviews" /></div>
                      <Button size="sm" disabled={testing === "imgbb"} onClick={testReviewImgbbKey}>🔍 Test</Button>
                    </div>
                  </Field>
                </div>
              </Section>

              {(hasFeature("aig") || hasFeature("aic") || hasFeature("aiv") || hasFeature("aio")) && (
              <Section title="🤖 Master AI Engine (Dual-Live)" sub="Single Master API Key from server ENV powers Admin & Storefront — zero manual API key boxes needed.">
                <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">Unified Master AI Key</div>
                      <div className="text-xs text-slate-600">Source: <code className="rounded bg-white px-1.5 py-0.5 font-mono text-indigo-700">{aiKeySourceLabel}</code></div>
                    </div>
                    <Button size="sm" variant="primary" disabled={testing === "dual-ai"} onClick={runDualAiTest}>
                      {testing === "dual-ai" ? "Testing…" : "🔍 Test 3.8 Live & 4 Live"}
                    </Button>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-200 bg-white p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">Global Live Call & Multitask</span>
                        <Badge tone="green">Live WS</Badge>
                      </div>
                      <code className="mt-1 inline-block rounded bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700">{ADMIN_LIVE_MODEL}</code>
                      <div className="mt-1 text-[11px] text-slate-500">Customer & Admin real-time voice/tool copilot</div>
                    </div>
                    <div className="rounded-xl border border-violet-200 bg-white p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">Page-Specific Deep Studios</span>
                        <Badge tone="violet">Fresh WS</Badge>
                      </div>
                      <code className="mt-1 inline-block rounded bg-violet-50 px-2 py-0.5 font-mono text-xs font-semibold text-violet-700">{ADMIN_DEEP_MODEL}</code>
                      <div className="mt-1 text-[11px] text-slate-500">Products, Insights Lab, Orders Triage & Copywriting</div>
                    </div>
                  </div>

                  {aiProbe && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {aiProbe.map((p) => (
                        <div key={p.model} className={cn("flex items-center justify-between rounded-xl border px-3 py-2 text-xs", p.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700")}>
                          <span className="font-mono font-semibold">{p.model}</span>
                          <span>{p.ok ? `OK • ${p.ms}ms` : p.error || "Failed"}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Set <code className="rounded bg-white px-1 font-mono">MASTER_AI_API_KEY</code> (or <code className="rounded bg-white px-1 font-mono">GEMINI_LIVE_API_KEY</code>) in Cloudflare Pages & AlwaysData ENV. Strict policy: no other models are ever called.
                  </div>
                </div>

                {/* Teachable Admin AI Brain & Reusable Templates */}
                <div className="rounded-2xl border border-slate-200 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">AI Brain, Rules & Teachable Templates</div>
                      <div className="text-xs text-slate-500">এখানে যা শেখাবেন, Live Call ও সব পেজের Gemini 4 Live স্টুডিও সেটাই মেনে চলবে।</div>
                    </div>
                    <Select
                      className="!w-auto"
                      value={copilotCfg.defaultLang}
                      onChange={(e) => updateCopilot({ defaultLang: e.target.value === "en" ? "en" : "bn" })}
                    >
                      <option value="bn">Default: বাংলা</option>
                      <option value="en">Default: English</option>
                    </Select>
                  </div>

                  <Field label="Global SOP / Custom Instructions">
                    <Textarea
                      rows={3}
                      value={copilotCfg.sop}
                      onChange={(e) => updateCopilot({ sop: e.target.value })}
                      placeholder="আপনার স্টোরের নিয়ম, টোন, প্রাইসিং মার্জিন বা ডেলিভারি নীতি লিখুন…"
                    />
                  </Field>

                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Learned Rules ({copilotCfg.learnedRules.length})</div>
                    <div className="flex gap-2">
                      <Input
                        value={newRule}
                        onChange={(e) => setNewRule(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLearnedRule(); } }}
                        placeholder="যেমন: পাঞ্জাবির ডেলিভারি চার্জ ঢাকা ৮০৳ / বাইরে ১৩০৳ লিখবে"
                      />
                      <Button size="sm" icon={<Plus size={14} />} onClick={addLearnedRule}>Add</Button>
                    </div>
                    <div className="space-y-1.5">
                      {copilotCfg.learnedRules.map((rule, idx) => (
                        <div key={idx} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <span className="flex-1">{rule}</span>
                          <button
                            type="button"
                            onClick={() => updateCopilot({ learnedRules: copilotCfg.learnedRules.filter((_, i) => i !== idx) })}
                            className="text-slate-400 hover:text-rose-600"
                            title="Remove rule"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Reusable Templates ({copilotCfg.templates.length})</div>
                      <Button size="sm" variant="soft" icon={<Plus size={14} />} onClick={() => setTplDraft({ id: "", name: "", scope: "product", prompt: "" })}>
                        New Template
                      </Button>
                    </div>

                    {tplDraft && (
                      <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <Input
                            className="sm:col-span-2"
                            value={tplDraft.name}
                            onChange={(e) => setTplDraft({ ...tplDraft, name: e.target.value })}
                            placeholder="Template name (e.g. Flash Deal Panjabi)"
                          />
                          <Select
                            value={tplDraft.scope}
                            onChange={(e) => setTplDraft({ ...tplDraft, scope: e.target.value as AdminAiTemplate["scope"] })}
                          >
                            <option value="all">All Pages</option>
                            <option value="product">Products</option>
                            <option value="order">Orders</option>
                            <option value="insights">Insights</option>
                            <option value="marketing">Marketing</option>
                          </Select>
                        </div>
                        <Textarea
                          rows={2}
                          value={tplDraft.prompt}
                          onChange={(e) => setTplDraft({ ...tplDraft, prompt: e.target.value })}
                          placeholder="এই টেম্পলেটে AI ঠিক কী ফরম্যাটে আউটপুট দেবে লিখুন…"
                        />
                        <div className="flex justify-end gap-2">
                          <Button size="sm" onClick={() => setTplDraft(null)}>Cancel</Button>
                          <Button size="sm" variant="primary" onClick={saveTemplate}>Save Template</Button>
                        </div>
                      </div>
                    )}

                    <div className="grid gap-2 sm:grid-cols-2">
                      {copilotCfg.templates.map((tpl) => (
                        <div key={tpl.id} className="rounded-xl border border-slate-200 bg-white p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-slate-900">{tpl.name}</div>
                              <Badge tone="blue" className="mt-1">{tpl.scope}</Badge>
                            </div>
                            <div className="flex shrink-0 gap-1">
                              <button type="button" onClick={() => setTplDraft({ ...tpl })} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"><Pencil size={13} /></button>
                              <button type="button" onClick={() => updateCopilot({ templates: copilotCfg.templates.filter((x) => x.id !== tpl.id) })} className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={13} /></button>
                            </div>
                          </div>
                          <p className="mt-2 line-clamp-2 text-[11px] text-slate-500">{tpl.prompt}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {hasFeature("aic") && <Toggle checked={draft.aiChat} onChange={(v) => d({ aiChat: v })} label="💬 Product page AI chat" />}
                  {hasFeature("aiv") && <Toggle checked={draft.aiVoice} onChange={(v) => d({ aiVoice: v })} label="📞 Live voice call mode" />}
                  {hasFeature("aio") && <Toggle checked={draft.aiCompare} onChange={(v) => d({ aiCompare: v })} label="⚖️ Hold-to-compare AI" />}
                </div>
              </Section>
              )}

              <Section title="Cache & Backup Tools">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
                  <div><div className="font-medium">Clear website cache</div><div className="text-sm text-slate-500">Purge Cloudflare edge cache so customers see changes immediately.</div></div>
                  <Button
                    variant="danger"
                    onClick={async () => {
                      const tok = getAdminToken();
                      let cfOk = false;
                      try {
                        const r = await fetch("/api/clear-cache", {
                          method: "POST",
                          headers: tok ? { Authorization: "Bearer " + tok } : {},
                        });
                        const j = await r.json().catch(() => null);
                        cfOk = Boolean(r.ok && j?.success);
                      } catch {}
                      await proxyFetch("/clear-cache", {}).catch(() => {});
                      toast(cfOk ? "Cloudflare & proxy cache purged ✔" : "Proxy cache purged (Cloudflare credentials/purge failed)");
                    }}
                  >
                    Purge Cache
                  </Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
                  <div><div className="font-medium">Backup settings</div><div className="text-sm text-slate-500">Download your settings as a JSON file (API secrets stripped).</div></div>
                  <Button onClick={() => downloadJSON("settings.json", { ...settings, gatewayKey: "", gatewayKeyV2: "", tgMainToken: "", tgPickupToken: "", tgDraftToken: "", aiAdminKey: "", aiUserKey: "", binanceApiKey: "", binanceApiSecret: "" })}>Download JSON</Button>
                </div>
              </Section>
            </>
          )}
        </div>
      </div>
      {dirty && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:pl-[264px]">
          <div className="flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-2xl animate-[pop_.2s_ease]">
            <Badge tone="amber">Unsaved changes</Badge>
            <Button size="sm" className="border-0 bg-white/10 text-white hover:bg-white/20" icon={<Undo2 size={14} />} onClick={() => setDraft(settings)} disabled={saving}>Discard</Button>
            <Button size="sm" variant="primary" icon={<Save size={14} />} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          </div>
        </div>
      )}
      <CustomPaymentModal
        open={customModalOpen}
        initial={editCustomPay}
        imgbbKey={draft.reviewImgbbKey || draft.imgbbApiKey || ""}
        onClose={() => setCustomModalOpen(false)}
        onSave={saveCustomPay}
      />
    </div>
  );
}
