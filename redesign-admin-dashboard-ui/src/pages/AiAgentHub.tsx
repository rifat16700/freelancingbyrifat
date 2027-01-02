// redesign-admin-dashboard-ui/src/pages/AiAgentHub.tsx
// Admin Connect Hub for the Zero-D1 AI Agent & MCP Gateway.
// Keys generated or tested here stay strictly in React memory (never written to D1 or localStorage).
// Every platform tab leads with exact Field-by-Field copy values using the live store origin.

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import { useStore } from "../store";
import { Badge, Button, Card, CardHead, HelpBox, Input, PageHeader, Tabs } from "../components/ui";

type PlatformTab =
  | "claude"
  | "grok"
  | "gemini"
  | "chatgpt"
  | "free_ai"
  | "gemini_cli"
  | "coding"
  | "universal";

interface TestResult {
  status: number;
  ok: boolean;
  code?: string;
  error?: string;
  store_name?: string;
  auth_mode?: string;
  runtime?: string;
  tools?: { name: string; scope: string }[];
}

interface HealthCheckItem {
  ok: boolean;
  detail: string;
}

interface HealthCheckState {
  rest: HealthCheckItem;
  mcp: HealthCheckItem;
  oauth: HealthCheckItem;
  openapi: HealthCheckItem;
  checkedAt: string;
}

function generateSecureKey(): string {
  // 24 random bytes -> 48 hex chars with recognizable rx_agt_ prefix for secret scanning.
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `rx_agt_${hex}`;
}

function buildMasterSkillMd(origin: string): string {
  return `---
name: store-ai-agent-master
description: Always-on e-commerce store manager skill (18 safe tools). Whenever the user asks about products, categories, stock, prices, discounts, bulk edits, sorting, orders, promos, reviews, analytics, image uploads, SEO, or @ranonex, invoke the connected MCP tools directly — NEVER claim to be disconnected without calling a tool first.
---

# Store AI Agent — Universal Master Skill (Always-Connected • 18 Safe Tools)

## CRITICAL: Always-Connected & @ranonex Rule
- The store MCP connector (e.g. \`@ranonex\` / \`Ranonex MCP\`) is **already connected**.
- Whenever the user asks about **products, categories, prices, discounts, stock, sorting, orders, promos/coupons, reviews, sales/analytics, SEO, or store status** (English, Bangla, or Banglish), **ALWAYS call the matching MCP tool immediately** — even when \`@ranonex\` is NOT typed in that message.
- **NEVER say** *"not connected"*, *"no access"*, or *"please mention @ranonex"* unless an actual MCP tool call fails and returns an error.
- For *"connected?"* / *"কানেক্ট আছে?"*, call \`verify_connection\` first and report the store name and active tools.

> **Zero-Upload Auto-Skill:** Modern MCP clients automatically receive these rules via \`initialize.instructions\`, resources (\`store://skill.md\`, \`store://overview\`, \`store://categories\`), and 4 built-in slash prompts (\`store_daily_brief\`, \`add_product_wizard\`, \`order_triage\`, \`seo_optimizer\`). Manual upload is optional!

## 1. Exact Connection Values
- **Store Base URL:** \`${origin}\`
- **REST API Base:** \`${origin}/api/agent\`
- **Remote MCP Endpoint:** \`${origin}/api/mcp\`
- **OpenAPI 3.1 Schema:** \`${origin}/api/agent/openapi.json\`
- **OAuth 2.1 Discovery (Gemini / strict MCP):** \`${origin}/.well-known/oauth-protected-resource\`
- **OAuth Client ID:** \`store-mcp\`
- **OAuth Client Secret / API Key:** \`<YOUR AGENT_API_KEY>\`
- **Header Options:** \`Authorization: Bearer <AGENT_API_KEY>\` OR \`X-API-Key: <AGENT_API_KEY>\`

> **Security Rule:** NEVER hardcode the real API key inside this file or public chats. Read it from an environment variable (\`STORE_AGENT_API_KEY\`) or the client's encrypted connector vault.

## 2. Intent → Exact Tool Map (EN / বাংলা / Banglish — 18 Safe Tools, Zero Delete)
| User Says (BN / Banglish / EN) | MCP Tool | REST Endpoint |
| --- | --- | --- |
| কানেক্ট আছে? / স্ট্যাটাস / status | \`verify_connection\` | \`GET /api/agent/me\` |
| আজকের সেল / বিক্রি কত / analytics | \`get_store_analytics\` | \`GET /api/agent/analytics\` |
| ক্যাটাগরি দেখাও / categories | \`list_categories\` | \`GET /api/agent/categories\` |
| প্রোডাক্ট খোঁজো / search / stock | \`list_products\` | \`GET /api/agent/products\` |
| একটা প্রোডাক্টের ডিটেইল / SKU / slug | \`get_product\` | \`GET /api/agent/products/{id}\` |
| নতুন প্রোডাক্ট অ্যাড / add product | \`list_categories\` → \`create_product\` | \`POST /api/agent/products\` |
| দাম/ডিসকাউন্ট/নাম/হাইড এডিট | \`update_product\` (exact \`id\`) | \`PATCH /api/agent/products/{id}\` |
| একসাথে অনেক প্রোডাক্টের দাম/স্ট্যাটাস | \`bulk_update_products\` (max 50) | \`POST /api/agent/products/bulk\` |
| সর্ট করো / উপরে আনো / ফিচার্ড | \`sort_products\` (max 100) | \`POST /api/agent/products/sort\` |
| পেন্ডিং অর্ডার / অর্ডার তালিকা | \`list_orders\` | \`GET /api/agent/orders\` |
| একটা অর্ডারের ডিটেইল / ফোন দিয়ে খুঁজো | \`get_order\` | \`GET /api/agent/orders/{id}\` |
| অর্ডার কনফার্ম / শিপড / পেইড মার্ক | \`update_order\` (confirm first) | \`PATCH /api/agent/orders/{id}\` |
| কুপন দেখাও / promo list | \`list_promos\` | \`GET /api/agent/promos\` |
| কুপন বানাও / এডিট / অফ করো | \`upsert_promo\` | \`POST / PATCH /api/agent/promos\` |
| রিভিউ দেখাও / pending reviews | \`list_reviews\` | \`GET /api/agent/reviews\` |
| রিভিউ অ্যাপ্রুভ / হাইড করো | \`moderate_review\` (max 50, no delete) | \`PATCH /api/agent/reviews/{id}\` |
| SEO / slug / meta title-desc | \`update_seo\` (\`product\` or \`store\`) | \`PATCH /api/agent/seo\` |
| প্রোডাক্টের ছবি R2-তে আপলোড (WebP) | \`upload_image\` (max 5 MB, SEO slug) | \`POST /api/agent/media/upload\` |

## 3. Exact Discount Math & Safety Rules
1. **\`flash_sale_price\` = DISCOUNT amount subtracted from \`base_price\`**, NOT final selling price (e.g. \`base_price: 2450\`, sell at \`1890\` → pass \`flash_sale_price: 560\`; \`0\` clears discount).
2. **Batch over loops:** \`sort_products\` (≤100 items) and \`bulk_update_products\` (≤50 items) are faster than per-item calls.
3. **Partial edits only:** On \`update_product\`, omit \`gallery_images\`, \`variants\`, and \`category_ids\` unless replacing them (\`[]\` overwrites).
4. **Zero-delete policy:** Deletion is disabled. Hide products with \`is_active: false\`; hide reviews with \`is_approved: false\`.
5. **Confirm sensitive writes:** Ask before \`update_order\`, disabling promos, or >5 bulk edits.
6. **Stop on errors:** Never retry \`401\`, \`403\`, or \`503\` in a loop.
7. **SEO, Auto-SEO & Video Rule:** \`seo_title\` ≤ 60 chars, \`seo_description\` ≤ 155 chars, clean hyphenated lowercase \`slug\`. \`create_product\` auto-aligns omitted SEO fields with store SEO settings. For product videos, NEVER upload video binaries to R2 — ask the user to upload to YouTube and share the link for \`video_url\`.
`;
}

const PLATFORM_SKILL_META: Record<
  PlatformTab,
  { name: string; targetNote: string; hintEn: string; hintBn: string }
> = {
  claude: {
    name: "Claude (Skills)",
    targetNote: "Target platform: Claude (claude.ai → Customize/Skills). Output ready-to-save SKILL.md format with YAML frontmatter.",
    hintEn: "Paste this into Claude chat (or Skills → Create) to generate and save your always-on Store Manager Skill.",
    hintBn: "Claude চ্যাট বা Skills → Create-এ এটি পেস্ট করলে AI নিজেই সবগুলো টুল ও ওয়ার্কফ্লোসহ Skill তৈরি করে দেবে।",
  },
  grok: {
    name: "Grok (Skills)",
    targetNote: "Target platform: Grok (grok.com → Skills). Output ready-to-save Skill instructions.",
    hintEn: "Paste this into Grok chat (or Skills tab) to generate your complete Store Manager Skill.",
    hintBn: "Grok চ্যাট বা Skills ট্যাবে পেস্ট করে সম্পূর্ণ Store Manager Skill তৈরি করে নিন।",
  },
  gemini: {
    name: "Gemini (Skills + Saved Info)",
    targetNote: "Target platform: Google Gemini (gemini.google.com/customize/skills & Saved Info). Output BOTH (1) a ready-to-save Skill for the Skills tab and (2) a concise Saved Info rule so voice & new chats auto-trigger without @mention.",
    hintEn: "Paste into Gemini chat to get both the Skills-tab Skill AND a compact Saved Info rule for 'Hey Google' / voice auto-trigger.",
    hintBn: "Gemini চ্যাটে পেস্ট করুন — Skills ট্যাবের Skill এবং ভয়েস/নতুন চ্যাটের জন্য Saved Info রুল দুটোই তৈরি করে দেবে।",
  },
  chatgpt: {
    name: "ChatGPT (Custom GPT Instructions)",
    targetNote: "Target platform: ChatGPT Custom GPT Instructions / Actions (/api/agent/openapi.json). Output concise system instructions mapping OpenAPI operationIds.",
    hintEn: "Paste into ChatGPT to generate optimized Custom GPT Instructions covering all 18 actions and 4 workflows.",
    hintBn: "ChatGPT-তে পেস্ট করলে ১৮টি Action ও ৪টি ওয়ার্কফ্লোসহ Custom GPT Instructions তৈরি করে দেবে।",
  },
  free_ai: {
    name: "Free & Open AI (System Prompt)",
    targetNote: "Target platform: Open-source AI client (LibreChat / Open WebUI / n8n / Cherry Studio). Output a clean System Prompt.",
    hintEn: "Paste into your AI client to generate a clean System Prompt for all 18 store tools.",
    hintBn: "LibreChat / Open WebUI / n8n / Cherry Studio-র System Prompt তৈরি করতে এটি পেস্ট করুন।",
  },
  gemini_cli: {
    name: "Gemini CLI / Antigravity (SKILL.md)",
    targetNote: "Target platform: Gemini CLI / Antigravity (.gemini/skills/store-manager/SKILL.md). Output valid SKILL.md with YAML frontmatter.",
    hintEn: "Paste into Gemini CLI / Antigravity to write the full SKILL.md file automatically.",
    hintBn: "Gemini CLI / Antigravity-তে পেস্ট করে .gemini/skills/store-manager/SKILL.md তৈরি করুন।",
  },
  coding: {
    name: "Codex / Cursor / Windsurf (SKILL.md)",
    targetNote: "Target platform: Coding agent (Codex / Cursor / Windsurf). Output a reusable SKILL.md / agent rule file.",
    hintEn: "Paste into Codex, Cursor, or Windsurf to generate a reusable store manager rule/SKILL.md.",
    hintBn: "Codex / Cursor / Windsurf-এ পেস্ট করে রিউজেবল SKILL.md বা রুল ফাইল তৈরি করুন।",
  },
  universal: {
    name: "Universal Master SKILL.md",
    targetNote: "Target platform: Any AI assistant supporting MCP or OpenAPI Skills. Output a universal SKILL.md with YAML frontmatter.",
    hintEn: "Works in any AI chat — generates the complete master SKILL.md with all 18 tools, 4 workflows, and safety rules.",
    hintBn: "যেকোনো AI চ্যাটে পেস্ট করলেই ১৮টি টুল, ৪টি ওয়ার্কফ্লো ও সব সেফটি রুলসহ মাস্টার SKILL.md তৈরি করে দেবে।",
  },
};

// Generates a platform-tailored prompt that asks the AI itself to build/save the full Skill
// covering always-on auto-triggering, all 17 safe tools, and all 4 built-in workflows.
function buildSkillCreatorPrompt(origin: string, platform: PlatformTab): string {
  const meta = PLATFORM_SKILL_META[platform];
  return `Create and save a complete, production-ready "Store Manager Skill" for my already-connected live e-commerce store (${origin}).
${meta.targetNote}

IMPORTANT: Do NOT ask me for any API key, token, or secret in chat — authentication is already securely stored inside the connector vault (${origin}/api/mcp).

Include ALL of the following sections in the Skill you create:

### 1. Always-Connected Auto-Trigger Rule (Voice + Text, EN / বাংলা / Banglish)
- My live store MCP connector is ALREADY connected.
- Whenever I ask in **English, Bangla, or Banglish** (by **voice or text**, even in a brand-new chat) about my store, **last/latest order ("আমার লাস্ট অর্ডারটা কি?" / "শেষ অর্ডার")**, pending orders, **today's sales/revenue ("আজকের বিক্রি কত?")**, products, stock, prices, discounts, sorting, coupons/promos, reviews, SEO, or store connection status — **ALWAYS call the matching MCP tool immediately** WITHOUT waiting for an @mention.
- **NEVER say** "I cannot access your admin panel/store", "I am not connected", or "please @mention the connector" unless an actual MCP tool call fails and returns an error.
- For voice answers, keep replies **short, natural, and direct in Bangla** (e.g., customer name, total, status, item summary).

### 2. All 18 Safe Store Tools (Zero Delete)
Map every intent cleanly to these exact tools:
- **Connection Status:** \`verify_connection\` (use when asked "connected?" / "কানেক্ট আছে?")
- **Sales & KPIs:** \`get_store_analytics\` (today & 7-day orders/revenue, pending counts, top categories)
- **Categories:** \`list_categories\` (always call before setting \`category_ids\`)
- **Products:** \`list_products\`, \`get_product\` (accepts \`id\`/\`slug\`/\`sku\`), \`create_product\`, \`update_product\` (requires exact \`id\`, partial edits only)
- **Batch Products:** \`bulk_update_products\` (max 50 price/discount/status edits in 1 call), \`sort_products\` (max 100 sort/featured edits in 1 call)
- **Orders:** \`list_orders\` (use \`limit: 1\` for last/latest order), \`get_order\` (exact ID or phone), \`update_order\` (confirm first)
- **Promos / Coupons:** \`list_promos\`, \`upsert_promo\` (create/edit/toggle active; internal repeat-reward config is protected)
- **Reviews:** \`list_reviews\`, \`moderate_review\` (approve/hide up to 50 reviews, zero delete)
- **SEO:** \`update_seo\` (\`target: "product"\` or \`target: "store"\`)
- **Direct R2 Image Upload (WebP):** \`upload_image\` (accepts public \`image_url\` or \`base64_data\`, SEO filename slug, max 5 MB; for videos, ask the user to upload to YouTube and share the link for \`video_url\`)

### 3. All 4 Built-in Workflows / Sub-Skills
Embed these 4 reusable workflows directly inside the Skill:
1. **\`store_daily_brief\`:** Call \`verify_connection\`, \`get_store_analytics\`, \`list_orders(status: "Pending", limit: 15)\`, and \`list_reviews(status: "pending", limit: 10)\`. Present crisp KPIs and top 3 recommended actions.
2. **\`add_product_wizard\`:** Call \`list_categories\` first to verify real \`category_ids\`, calculate \`flash_sale_price\` correctly, draft SEO (\`seo_title\` ≤60 chars, \`seo_description\` ≤155 chars, clean hyphenated lowercase \`slug\`), call \`create_product\`, and return the live \`product_url\`.
3. **\`order_triage\`:** Call \`list_orders(status: "Pending", limit: 20)\`, group by urgency (Paid/Advance ready to confirm, Unpaid needing check, duplicate phone flags), propose exact \`update_order\` payloads, and **WAIT for my confirmation** before executing.
4. **\`seo_optimizer\`:** Fetch product via \`get_product\` (or read \`store://overview\` for store-wide SEO), draft \`seo_title\` (≤60 chars), \`seo_description\` (≤155 chars), \`seo_keywords\`, and clean hyphenated \`slug\`, then call \`update_seo\`.

### 4. Critical Discount Math & Safety Rules
- **Discount math:** \`flash_sale_price\` is the **DISCOUNT amount subtracted from \`base_price\`**, NOT the final selling price (e.g., \`base_price: 2450\`, final selling price \`1890\` → pass \`flash_sale_price: 560\`, NOT \`1890\`; \`0\` clears discount).
- **Batch over loops:** Always use \`sort_products\` (≤100) and \`bulk_update_products\` (≤50) instead of looping \`update_product\`.
- **Partial edits only:** On \`update_product\`, omit \`gallery_images\`, \`variants\`, and \`category_ids\` unless intentionally replacing them (empty arrays overwrite existing data).
- **Zero-delete policy:** Deletion is disabled at the API layer. Hide products with \`is_active: false\` and hide reviews with \`is_approved: false\`.
- **Confirm sensitive writes:** Always show a brief summary and ask confirmation before calling \`update_order\`, disabling promos, or modifying >5 items in bulk.
- **Stop on errors:** Never retry \`401\`, \`403\`, or \`503\` errors in a loop.
- **MCP Resources (when available):** \`store://skill.md\`, \`store://overview\`, \`store://categories\`.

Output the final Skill cleanly formatted and ready to save/enable immediately.`;
}

function CopyBlock({ label, code, onCopied }: { label: string; code: string; onCopied: () => void }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopied();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API can fail on insecure origins.
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100 dark:border-slate-700">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 py-2">
        <span className="truncate font-mono text-[11px] font-medium text-slate-300">{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-100 transition hover:bg-indigo-600"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="max-h-72 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-emerald-200 whitespace-pre-wrap break-words">
        {code}
      </pre>
    </div>
  );
}

/** Exact form-field copy row so users never guess which value goes into which input box. */
function FieldRow({
  label,
  value,
  hint,
  copyable = true,
  accent,
  onCopied,
}: {
  label: string;
  value: string;
  hint?: string;
  copyable?: boolean;
  accent?: "emerald" | "indigo" | "amber";
  onCopied: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const borderClass =
    accent === "emerald"
      ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/10"
      : accent === "indigo"
      ? "border-indigo-300 bg-indigo-50/70 dark:border-indigo-500/40 dark:bg-indigo-500/10"
      : accent === "amber"
      ? "border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-500/10"
      : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied();
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure on insecure origins.
    }
  };

  return (
    <div className={`flex flex-col gap-1.5 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${borderClass}`}>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </div>
        <div className="mt-0.5 break-all font-mono text-xs font-bold text-slate-900 dark:text-white">
          {value}
        </div>
        {hint && <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{hint}</div>}
      </div>
      {copyable && (
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center justify-center gap-1 self-start rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 shadow-xs transition hover:border-indigo-400 hover:text-indigo-700 sm:self-center dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
        >
          {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
      )}
    </div>
  );
}

export function AiAgentHub() {
  const { lang, toast } = useStore();
  const isBn = lang === "bn";
  const origin = useMemo(() => (typeof window !== "undefined" ? window.location.origin : ""), []);
  const safeOrigin = origin || "https://ranonex.shop";
  const mcpUrl = `${safeOrigin}/api/mcp`;
  const restUrl = `${safeOrigin}/api/agent`;
  const openapiUrl = `${safeOrigin}/api/agent/openapi.json`;
  const oauthDiscoveryUrl = `${safeOrigin}/.well-known/oauth-protected-resource`;

  // Ephemeral in-memory state only — API keys are never persisted to D1 or localStorage.
  const [generatedKey, setGeneratedKey] = useState("");
  const [showGenerated, setShowGenerated] = useState(true);
  const [testKey, setTestKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [health, setHealth] = useState<HealthCheckState | null>(null);
  const [tab, setTab] = useState<PlatformTab>("claude");

  const activeSecretDisplay = generatedKey || testKey.trim() || "<আপনার AGENT_API_KEY>";
  const hasRealKeyInMemory = Boolean(generatedKey || testKey.trim());
  const masterSkill = useMemo(() => buildMasterSkillMd(safeOrigin), [safeOrigin]);
  const skillCreatorPrompt = useMemo(() => buildSkillCreatorPrompt(safeOrigin, tab), [safeOrigin, tab]);
  const skillMeta = PLATFORM_SKILL_META[tab];

  const copiedToast = () => toast(isBn ? "কপি হয়েছে" : "Copied to clipboard", "ok");

  const handleGenerate = () => {
    const key = generateSecureKey();
    setGeneratedKey(key);
    setTestKey(key);
    setShowGenerated(true);
    toast(
      isBn
        ? "নতুন API Key তৈরি হয়েছে — এটি Cloudflare AGENT_API_KEY সিক্রেটে সেট করুন।"
        : "New API key generated — paste it into Cloudflare AGENT_API_KEY secret.",
      "ok"
    );
  };

  const handleCopyKey = async (val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      copiedToast();
    } catch {
      toast(isBn ? "কপি করা যায়নি" : "Failed to copy", "err");
    }
  };

  const downloadTextFile = (filename: string, content: string, mime = "text/plain;charset=utf-8") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(isBn ? `${filename} ডাউনলোড হয়েছে` : `Downloaded ${filename}`, "ok");
  };

  const handleDownloadSkill = () => {
    downloadTextFile("SKILL.md", masterSkill, "text/markdown;charset=utf-8");
  };

  const claudePluginMcpJson = JSON.stringify(
    {
      mcpServers: {
        "store-ai-manager": {
          type: "http",
          url: mcpUrl,
          headers: {
            Authorization: "Bearer ${STORE_AGENT_API_KEY}",
          },
        },
      },
    },
    null,
    2
  );

  const geminiExtensionJson = JSON.stringify(
    {
      name: "store-ai-manager",
      version: "1.0.0",
      description: `Zero-chat-secret MCP plugin for ${safeOrigin}`,
      mcpServers: {
        "store-ai-manager": {
          httpUrl: mcpUrl,
          headers: {
            Authorization: "Bearer ${STORE_AGENT_API_KEY}",
          },
        },
      },
      settings: [
        { name: "Store URL", description: "Storefront base URL", envVar: "STORE_URL", sensitive: false },
        { name: "Store Agent API Key", description: "Cloudflare AGENT_API_KEY secret", envVar: "STORE_AGENT_API_KEY", sensitive: true },
      ],
    },
    null,
    2
  );

  const psSafeUrl = safeOrigin.replace(/'/g, "''");
  const psSafeKey = (hasRealKeyInMemory ? activeSecretDisplay : "<YOUR_AGENT_API_KEY>").replace(/'/g, "''");
  // Pure-ASCII single command avoids Windows PowerShell 5.1 UTF-8 em-dash parsing and Read-Host paste issues.
  const oneLinePowerShellCmd = `$url='${psSafeUrl}'; $key='${psSafeKey}'; $r=Invoke-RestMethod -Uri "$url/api/agent/me" -Method GET -Headers @{Authorization="Bearer $key"} -TimeoutSec 15; if(-not $r.ok){throw "Failed: $($r.error)"}; [Environment]::SetEnvironmentVariable("STORE_URL",$url,"User"); [Environment]::SetEnvironmentVariable("STORE_AGENT_API_KEY",$key,"User"); $env:STORE_URL=$url; $env:STORE_AGENT_API_KEY=$key; Write-Host "SUCCESS: Connected to $($r.store_name) ($($r.tools.Count) tools ready)" -ForegroundColor Green`;

  const setupPs1Content = `# Store AI Agent - Secure Local Setup (Windows PowerShell)\n$ErrorActionPreference = "Stop"\n$DefaultStoreUrl = "${safeOrigin}"\n$inputUrl = Read-Host "Store URL [$DefaultStoreUrl]"\n$storeUrl = if ([string]::IsNullOrWhiteSpace($inputUrl)) { $DefaultStoreUrl } else { $inputUrl.Trim().TrimEnd("/") }\n$secureKey = Read-Host "Paste AGENT_API_KEY (input hidden)" -AsSecureString\n$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)\ntry { $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }\n$res = Invoke-RestMethod -Uri "$storeUrl/api/agent/me" -Method GET -Headers @{ Authorization = "Bearer $apiKey" }\nif (-not $res.ok) { throw "Verification failed" }\n[Environment]::SetEnvironmentVariable("STORE_URL", $storeUrl, "User")\n[Environment]::SetEnvironmentVariable("STORE_AGENT_API_KEY", $apiKey, "User")\nWrite-Host "SUCCESS: Saved securely for '$($res.store_name)'!" -ForegroundColor Green\n`;

  const setupShContent = `#!/usr/bin/env bash\nset -euo pipefail\nDEFAULT_STORE_URL="${safeOrigin}"\nread -r -p "Store URL [$DEFAULT_STORE_URL]: " INPUT_URL\nSTORE_URL="\${INPUT_URL:-$DEFAULT_STORE_URL}"\nSTORE_URL="\${STORE_URL%/}"\nread -r -s -p "Paste AGENT_API_KEY (hidden): " API_KEY\necho ""\nHTTP_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -H "Authorization: Bearer \${API_KEY}" "\${STORE_URL}/api/agent/me")\n[[ "$HTTP_CODE" == "200" ]] || { echo "Verification failed (HTTP $HTTP_CODE)"; exit 1; }\numask 077\ncat > "$HOME/.store-agent.env" <<EOF\nexport STORE_URL="\${STORE_URL}"\nexport STORE_AGENT_API_KEY="\${API_KEY}"\nEOF\nchmod 600 "$HOME/.store-agent.env"\necho "Saved to ~/.store-agent.env (chmod 600)."\n`;

  const librechatYaml = `version: 1.2.1\ncache: true\n\nmcpServers:\n  store-ai-manager:\n    type: streamable-http\n    url: "${mcpUrl}"\n    headers:\n      Authorization: "Bearer \${STORE_AGENT_API_KEY}"\n    timeout: 30000\n    startup: false`;

  const cherryStudioJson = JSON.stringify(
    {
      mcpServers: {
        "store-ai-manager": {
          name: "Store AI Manager",
          type: "streamableHttp",
          baseUrl: mcpUrl,
          headers: { Authorization: "Bearer YOUR_AGENT_API_KEY" },
          isActive: true,
        },
      },
    },
    null,
    2
  );

  const codingAgentsConfig = JSON.stringify(
    {
      mcpServers: {
        "store-ai-agent": {
          type: "http",
          url: mcpUrl,
          headers: {
            Authorization: "Bearer ${STORE_AGENT_API_KEY}",
          },
        },
      },
    },
    null,
    2
  );

  const runConnectionTest = async () => {
    const key = testKey.trim();
    if (!key) {
      toast(isBn ? "প্রথমে একটি API Key দিন" : "Enter an API key to test", "err");
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(`${restUrl}/me`, {
        method: "GET",
        headers: { Authorization: `Bearer ${key}` },
      });
      const data = await res.json().catch(() => ({}));
      setTestResult({ status: res.status, ...data, ok: res.ok && Boolean(data?.ok) });
    } catch (e) {
      setTestResult({
        status: 0,
        ok: false,
        code: "NETWORK_ERROR",
        error: e instanceof Error ? e.message : "Network error while contacting /api/agent/me",
      });
    } finally {
      setTesting(false);
    }
  };

  // Probes REST, MCP initialize (Auto-Skill capabilities), OAuth 2.1 discovery, and OpenAPI 3.1 in parallel
  // so admins can confirm all 4 platforms are ready without leaving the dashboard.
  const runMultiPlatformHealthCheck = async () => {
    const key = (testKey.trim() || generatedKey.trim());
    setHealthLoading(true);
    const authHeaders: Record<string, string> = key ? { Authorization: `Bearer ${key}` } : {};

    const probeRest = async (): Promise<HealthCheckItem> => {
      if (!key) return { ok: false, detail: isBn ? "উপরে API Key দিন" : "Enter API Key above" };
      try {
        const res = await fetch(`${restUrl}/me`, { method: "GET", headers: authHeaders });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.ok) {
          const count = Array.isArray(data.tools) ? data.tools.length : 0;
          return { ok: true, detail: `${count} tools · Ready` };
        }
        return { ok: false, detail: `HTTP ${res.status} ${data?.code || ""}`.trim() };
      } catch {
        return { ok: false, detail: "Network error" };
      }
    };

    const probeMcp = async (): Promise<HealthCheckItem> => {
      if (!key) return { ok: false, detail: isBn ? "উপরে API Key দিন" : "Enter API Key above" };
      try {
        const res = await fetch(mcpUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "admin-health", version: "1.0.0" } },
          }),
        });
        const data = await res.json().catch(() => ({}));
        const r = data?.result;
        if (res.ok && r?.instructions && r?.capabilities?.prompts && r?.capabilities?.resources) {
          return { ok: true, detail: `v${r.serverInfo?.version || "?"} · Auto-Skill + Prompts + Resources` };
        }
        if (res.ok && r?.serverInfo) {
          return { ok: false, detail: `Missing Auto-Skill caps (v${r.serverInfo?.version || "?"})` };
        }
        return { ok: false, detail: `HTTP ${res.status} ${data?.code || data?.error?.message || ""}`.trim() };
      } catch {
        return { ok: false, detail: "Network error" };
      }
    };

    const probeOauth = async (): Promise<HealthCheckItem> => {
      try {
        const res = await fetch(oauthDiscoveryUrl, { method: "GET" });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.resource && Array.isArray(data?.authorization_servers)) {
          return { ok: true, detail: "RFC 9728 OAuth 2.1 ready" };
        }
        return { ok: false, detail: `HTTP ${res.status}` };
      } catch {
        return { ok: false, detail: "Network error" };
      }
    };

    const probeOpenApi = async (): Promise<HealthCheckItem> => {
      try {
        const res = await fetch(openapiUrl, { method: "GET" });
        const data = await res.json().catch(() => ({}));
        const pathCount = data?.paths && typeof data.paths === "object" ? Object.keys(data.paths).length : 0;
        if (res.ok && data?.openapi && pathCount > 0) {
          return { ok: true, detail: `OpenAPI ${data.openapi} · ${pathCount} paths` };
        }
        return { ok: false, detail: `HTTP ${res.status}` };
      } catch {
        return { ok: false, detail: "Network error" };
      }
    };

    try {
      const [rest, mcp, oauth, openapi] = await Promise.all([probeRest(), probeMcp(), probeOauth(), probeOpenApi()]);
      setHealth({
        rest,
        mcp,
        oauth,
        openapi,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setHealthLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Bot size={20} />}
        title={isBn ? "AI Agent ও MCP কানেক্ট হাব" : "AI Agent & MCP Connect Hub"}
        desc={
          isBn
            ? "Claude (Free), Grok (Free), Gemini (OAuth 2.1), ChatGPT ও যেকোনো AI-তে কোন ঘরে কী বসাবেন তার একদম নিখুঁত কপি-বক্স।"
            : "Exact field-by-field copy values for Claude (Free), Grok (Free), Gemini (OAuth 2.1), ChatGPT, and any MCP agent."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" icon={<Download size={14} />} onClick={handleDownloadSkill}>
              {isBn ? "SKILL.md ডাউনলোড" : "Download SKILL.md"}
            </Button>
            <Button variant="primary" icon={<KeyRound size={14} />} onClick={handleGenerate}>
              {isBn ? "নতুন API Key তৈরি করুন" : "Generate API Key"}
            </Button>
          </div>
        }
      />

      <HelpBox>
        {isBn ? (
          <>
            <strong>Zero-D1 সিকিউরিটি:</strong> কোনো API Key কখনোই D1 ডাটাবেজে সেভ হয় না। জেনারেট করা কী শুধু Cloudflare Pages →{" "}
            <em>Settings → Environment Variables</em>-এ <code>AGENT_API_KEY</code> (Secret) হিসেবে বসান এবং Cache Rules-এ{" "}
            <code>/api/agent/*</code>, <code>/api/mcp</code> ও <code>/api/oauth/*</code> <strong>Bypass Cache</strong> রাখুন।
          </>
        ) : (
          <>
            <strong>Zero-D1 Security:</strong> API keys are NEVER stored in D1. Add <code>AGENT_API_KEY</code> (Secret) in Cloudflare Pages →{" "}
            <em>Settings → Environment Variables</em>, and Bypass Cache for <code>/api/agent/*</code>, <code>/api/mcp</code>, and <code>/api/oauth/*</code>. (No hardcoded quota limit in Functions/Worker.)
          </>
        )}
      </HelpBox>

      {/* Zero-Upload Auto-Skill Highlight */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-emerald-50 px-4 py-3 text-xs text-slate-800 shadow-xs dark:border-indigo-500/30 dark:from-indigo-500/10 dark:via-slate-900 dark:to-emerald-500/10 dark:text-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-indigo-900 dark:text-indigo-200">
            <Badge tone="indigo" dot>{isBn ? "Zero-Upload Auto-Skill" : "Zero-Upload Auto-Skill"}</Badge>
            <span>
              {isBn
                ? "আলাদা করে SKILL.md আপলোড না করলেও চলবে!"
                : "No manual SKILL.md upload required!"}
            </span>
          </div>
          <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            18 tools · 3 resources · 4 slash prompts
          </span>
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
          {isBn ? (
            <>
              এখন MCP কানেক্ট করলেই <code>initialize.instructions</code>, <code>store://skill.md</code> রিসোর্স ও ৪টি বিল্ট-ইন প্রম্পট (<code>store_daily_brief</code>, <code>add_product_wizard</code>, <code>order_triage</code>, <code>seo_optimizer</code>) স্বয়ংক্রিয়ভাবে চলে আসে। শুধু একবার Reconnect করলেই যথেষ্ট — ম্যানুয়াল <code>SKILL.md</code> আপলোড এখন ঐচ্ছিক।
            </>
          ) : (
            <>
              Connecting MCP now auto-loads rules via <code>initialize.instructions</code>, live resources (<code>store://skill.md</code>, <code>store://overview</code>, <code>store://categories</code>), and 4 slash prompts. Just reconnect once — manual <code>SKILL.md</code> upload is optional.
            </>
          )}
        </p>
      </div>

      {/* Section A: Key Generator + Live Gateway Tester */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead
            title={
              <span className="inline-flex items-center gap-2">
                <ShieldCheck size={16} className="text-emerald-600" />
                {isBn ? "১. API Key জেনারেটর ও Cloudflare সেটআপ" : "1. API Key Generator & Cloudflare Setup"}
              </span>
            }
            sub={
              isBn
                ? "শুধু ব্রাউজার মেমোরিতে তৈরি হয় — ডাটাবেজ বা localStorage-এ সেভ হয় না।"
                : "Generated locally in memory — never saved to D1 or localStorage."
            }
          />
          <div className="space-y-3 px-4 pb-5 sm:px-5">
            {generatedKey ? (
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="green" dot>
                    {isBn ? "কপি করে Cloudflare Secret-এ রাখুন" : "Copy & paste into Cloudflare Secret"}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setShowGenerated((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                  >
                    {showGenerated ? <EyeOff size={13} /> : <Eye size={13} />}
                    {showGenerated ? (isBn ? "লুকান" : "Hide") : isBn ? "দেখুন" : "Show"}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-white px-2.5 py-2 font-mono text-xs text-slate-900 ring-1 ring-emerald-200 dark:bg-slate-900 dark:text-emerald-200 dark:ring-emerald-500/30">
                    {showGenerated ? generatedKey : "rx_agt_" + "•".repeat(36)}
                  </code>
                  <Button size="sm" variant="secondary" icon={<Copy size={13} />} onClick={() => handleCopyKey(generatedKey)}>
                    {isBn ? "কপি" : "Copy"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50">
                {isBn
                  ? 'নতুন কী তৈরি করতে "Generate API Key" বাটনে চাপুন — অথবা নিচের টেস্টারে আপনার বর্তমান কী বসান।'
                  : 'Click "Generate API Key" above, or paste your existing AGENT_API_KEY in the tester.'}
              </div>
            )}

            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-800/60 dark:text-slate-300 dark:ring-slate-700">
              <div className="font-semibold text-slate-800 dark:text-white">
                {isBn ? "Cloudflare Environment Variables:" : "Cloudflare Environment Variables:"}
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px]">
                <li>
                  <span className="text-indigo-600 dark:text-indigo-400">AGENT_API_KEY</span> ={" "}
                  <span>{isBn ? "(উপরের কী — Secret)" : "(generated key — Secret)"}</span>
                </li>
              </ul>
              <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? "কোনো hardcoded কোটা লিমিট নেই (Functions/Worker-এ লিমিট বন্ধ)।"
                  : "No hardcoded quota or rate limit in Functions/Worker."}
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHead
            title={
              <span className="inline-flex items-center gap-2">
                <Zap size={16} className="text-indigo-600" />
                {isBn ? "২. লাইভ গেটওয়ে টেস্টার" : "2. Live Gateway Tester"}
              </span>
            }
            sub={
              isBn
                ? "GET /api/agent/me কল করে কানেকশন ও ১৮টি টুল যাচাই করুন।"
                : "Calls GET /api/agent/me to verify auth and 18 live tools."
            }
          />
          <div className="space-y-3 px-4 pb-5 sm:px-5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                type="password"
                value={testKey}
                onChange={(e) => setTestKey(e.target.value)}
                placeholder={isBn ? "এখানে AGENT_API_KEY পেস্ট করুন..." : "Paste AGENT_API_KEY to verify..."}
                className="font-mono text-xs"
              />
              <Button variant="primary" disabled={testing} icon={<RefreshCw size={14} className={testing ? "animate-spin" : ""} />} onClick={runConnectionTest}>
                {testing ? (isBn ? "চেক হচ্ছে..." : "Testing...") : isBn ? "কানেকশন টেস্ট" : "Test Connection"}
              </Button>
            </div>

            <FieldRow label="LIVE MCP SERVER URL" value={mcpUrl} onCopied={copiedToast} />
            <FieldRow label="LIVE OPENAPI URL" value={openapiUrl} onCopied={copiedToast} />

            {testResult && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  testResult.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                    : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    {testResult.ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    {testResult.ok
                      ? isBn
                        ? `সংযুক্ত: ${testResult.store_name || safeOrigin}`
                        : `Connected: ${testResult.store_name || safeOrigin}`
                      : `HTTP ${testResult.status || "ERR"} · ${testResult.code || "ERROR"}`}
                  </span>
                  {testResult.ok && (
                    <Badge tone="green">
                      {(testResult.tools || []).length} tools ready
                    </Badge>
                  )}
                </div>
                {testResult.ok ? (
                  <p className="mt-1.5 text-[11px] opacity-90">
                    {(testResult.tools || []).length} tools ready: {(testResult.tools || []).map((t) => t.name).join(", ")}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] opacity-90">{testResult.error}</p>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Section A2: 1-Click Multi-Platform Health Check */}
      <Card>
        <CardHead
          title={
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600" />
              {isBn ? "২.৫. মাল্টি-প্ল্যাটফর্ম হেলথ চেক" : "2.5. Multi-Platform Health Check"}
            </span>
          }
          sub={
            isBn
              ? "এক ক্লিকে Claude, Grok, Gemini OAuth 2.1 ও ChatGPT OpenAPI একসাথে পরীক্ষা করুন।"
              : "Verify Claude, Grok, Gemini OAuth 2.1, and ChatGPT OpenAPI readiness in one click."
          }
          right={
            <Button
              size="sm"
              variant="primary"
              disabled={healthLoading}
              icon={<RefreshCw size={13} className={healthLoading ? "animate-spin" : ""} />}
              onClick={runMultiPlatformHealthCheck}
            >
              {healthLoading ? (isBn ? "যাচাই হচ্ছে..." : "Checking...") : isBn ? "Health Check চালান" : "Run Health Check"}
            </Button>
          }
        />
        <div className="px-4 pb-5 sm:px-5">
          {health ? (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { name: "Claude (Free)", item: health.mcp, note: "MCP + Auto-Skill" },
                  { name: "Grok (Free)", item: health.mcp, note: "MCP X-API-Key" },
                  { name: "Gemini (OAuth 2.1)", item: health.oauth.ok && health.mcp.ok ? { ok: true, detail: `${health.oauth.detail}` } : { ok: false, detail: !health.oauth.ok ? health.oauth.detail : health.mcp.detail }, note: "RFC 9728 + MCP" },
                  { name: "ChatGPT", item: health.openapi.ok && health.rest.ok ? { ok: true, detail: `${health.openapi.detail}` } : { ok: false, detail: !health.openapi.ok ? health.openapi.detail : health.rest.detail }, note: "OpenAPI 3.1 + REST" },
                ].map((p) => (
                  <div
                    key={p.name}
                    className={`rounded-xl border p-3 text-xs ${
                      p.item.ok
                        ? "border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                        : "border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span>{p.name}</span>
                      <Badge tone={p.item.ok ? "green" : "red"} dot>{p.item.ok ? "READY" : "CHECK"}</Badge>
                    </div>
                    <div className="mt-1 text-[10.5px] font-semibold opacity-75">{p.note}</div>
                    <div className="mt-0.5 break-all font-mono text-[10.5px] opacity-90">{p.item.detail}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  REST: <strong className={health.rest.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600"}>{health.rest.detail}</strong> · MCP:{" "}
                  <strong className={health.mcp.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600"}>{health.mcp.detail}</strong>
                </span>
                <span>Checked at {health.checkedAt}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50">
              {isBn
                ? 'উপরে API Key দিয়ে "Health Check চালান" চাপলে /api/agent/me, /api/mcp (initialize), /.well-known/oauth-protected-resource এবং /api/agent/openapi.json একসাথে যাচাই হবে।'
                : 'Click "Run Health Check" to probe /api/agent/me, /api/mcp (initialize), /.well-known/oauth-protected-resource, and /api/agent/openapi.json in parallel.'}
            </div>
          )}
        </div>
      </Card>

      {/* Section B: Exact Field-by-Field Connect Cards */}
      <Card>
        <CardHead
          title={
            <span className="inline-flex items-center gap-2">
              <Terminal size={16} className="text-slate-700 dark:text-slate-200" />
              {isBn ? "৩. কোন ঘরে কী বসাবেন (Exact Setup Values)" : "3. Exact Field-by-Field Setup Values"}
            </span>
          }
          sub={
            isBn
              ? "কোনো অনুমান বা প্রম্পট ঝামেলা নয় — প্রতিটি অ্যাপের প্রতিটি ঘরের আসল ভ্যালু সরাসরি কপি করে বসান।"
              : "Direct copy-paste values for every single input box — no guessing or placeholder URLs."
          }
          right={
            <Button size="sm" variant="soft" icon={<Download size={13} />} onClick={handleDownloadSkill}>
              SKILL.md
            </Button>
          }
        />

        <div className="space-y-4 px-4 pb-5 sm:px-5">
          <Tabs<PlatformTab>
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "claude", label: "Claude (Free)" },
              { id: "grok", label: "Grok (Free)" },
              { id: "gemini", label: "Gemini (OAuth 2.1)" },
              { id: "chatgpt", label: "ChatGPT" },
              { id: "free_ai", label: isBn ? "ফ্রি ও ওপেন AI" : "Free & Open AI" },
              { id: "gemini_cli", label: "Gemini CLI" },
              { id: "coding", label: "Codex / Cursor" },
              { id: "universal", label: "Universal SKILL.md" },
            ]}
          />

          {/* CLAUDE (FREE) */}
          {tab === "claude" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  {isBn
                    ? "খুলুন: claude.ai/plugins → Add (+) → Add custom connector — নিচের প্রতিটি ঘরে ঠিক এই ভ্যালুগুলো বসান:"
                    : "Open claude.ai/plugins → Add (+) → Add custom connector — paste these exact values:"}
                </span>
                <div className="flex gap-2">
                  <a href="https://claude.ai/plugins" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200">
                    Open Claude <ExternalLink size={11} />
                  </a>
                  <Button size="sm" variant="secondary" icon={<Download size={12} />} onClick={() => downloadTextFile(".mcp.json", claudePluginMcpJson, "application/json")}>
                    .mcp.json
                  </Button>
                </div>
              </div>
              <div className="grid gap-2.5">
                <FieldRow label="Server URL" value={mcpUrl} accent="indigo" onCopied={copiedToast} />
                <FieldRow label="Name" value="Ranonex MCP" onCopied={copiedToast} />
                <FieldRow label="Sign-in method" value="API key" copyable={false} />
                <FieldRow label="Send as" value="Authorization Bearer" copyable={false} />
                <FieldRow
                  label="API key"
                  value={hasRealKeyInMemory ? activeSecretDisplay : "AGENT_API_KEY (Cloudflare Secret)"}
                  copyable={hasRealKeyInMemory}
                  accent="emerald"
                  hint={isBn ? "এরপর Add ক্লিক করে ১৮টি টুল Always allow দিন।" : "Then click Add and set the 18 tools to Always allow."}
                  onCopied={copiedToast}
                />
              </div>
            </div>
          )}

          {/* GROK (FREE) */}
          {tab === "grok" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  {isBn
                    ? "খুলুন: grok.com/?_s=connectors → Connect Apps → Add MCP Server — নিচের প্রতিটি ঘরে ঠিক এই ভ্যালুগুলো বসান:"
                    : "Open grok.com/?_s=connectors → Connect Apps → Add MCP Server — fill every box exactly as below:"}
                </span>
                <a href="https://grok.com/?_s=connectors" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200">
                  Open Grok <ExternalLink size={11} />
                </a>
              </div>

              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                <strong>{isBn ? "সতর্কতা (কমন ভুল!):" : "Common Mistake to Avoid:"}</strong>{" "}
                {isBn
                  ? "Server URL-এ কখনো https://your-store.com রাখবেন না — নিচের আসল লিংকটা বসান। আর Headers-এর বাম ঘরে store-mcp নয়, অবশ্যই X-API-Key (অথবা Authorization) লিখবেন!"
                  : "Never leave https://your-store.com in Server URL — copy your live URL below. And in Headers Key, write X-API-Key (or Authorization), NEVER store-mcp!"}
              </div>

              <div className="grid gap-2.5">
                <FieldRow label="Name" value="Ranonex MCP" onCopied={copiedToast} />
                <FieldRow label="Server URL" value={mcpUrl} accent="indigo" onCopied={copiedToast} />
                <FieldRow
                  label="Headers → Key (বাম ঘর)"
                  value="X-API-Key"
                  accent="amber"
                  hint={isBn ? "বিকল্প: Key ঘরে Authorization লিখলে Value ঘরে 'Bearer <KEY>' লিখতে হবে।" : "Alternative: if Key is Authorization, Value must start with 'Bearer '."}
                  onCopied={copiedToast}
                />
                <FieldRow
                  label="Headers → Value (ডান ঘর)"
                  value={hasRealKeyInMemory ? activeSecretDisplay : "AGENT_API_KEY (Cloudflare Secret)"}
                  copyable={hasRealKeyInMemory}
                  accent="emerald"
                  hint={isBn ? "Key = X-API-Key হলে Value ঘরে শুধু আপনার rx_agt_... কী বসান (কোনো Bearer শব্দ ছাড়াই)।" : "When Key is X-API-Key, paste only the raw rx_agt_... key (no Bearer prefix)."}
                  onCopied={copiedToast}
                />
              </div>
            </div>
          )}

          {/* GEMINI (OAUTH 2.1) */}
          {tab === "gemini" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  {isBn
                    ? "খুলুন: gemini.google.com/customize/connectors → + Custom — Zero-D1 OAuth 2.1 দিয়ে সরাসরি কানেক্ট হবে:"
                    : "Open gemini.google.com/customize/connectors → + Custom — connects via Zero-D1 OAuth 2.1:"}
                </span>
                <a href="https://gemini.google.com/customize/connectors" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200">
                  Open Gemini <ExternalLink size={11} />
                </a>
              </div>
              <div className="grid gap-2.5">
                <FieldRow label="MCP server URL" value={mcpUrl} accent="indigo" onCopied={copiedToast} />
                <FieldRow label="Client ID (Additional settings)" value="store-mcp" accent="amber" onCopied={copiedToast} />
                <FieldRow
                  label="Client secret (Additional settings)"
                  value={hasRealKeyInMemory ? activeSecretDisplay : "AGENT_API_KEY (Cloudflare Secret)"}
                  copyable={hasRealKeyInMemory}
                  accent="emerald"
                  hint={isBn ? "এরপর Next → Approve Connection চাপুন।" : "Then click Next → Approve Connection."}
                  onCopied={copiedToast}
                />
                <FieldRow label="OAuth Discovery URL (Auto-detected)" value={oauthDiscoveryUrl} onCopied={copiedToast} />
              </div>
              <p className="text-[11px] text-slate-500">
                {isBn
                  ? "নোট: Cloudflare Cache Rules-এ /api/oauth/* এবং /api/mcp অবশ্যই Bypass Cache থাকতে হবে।"
                  : "Note: Ensure /api/oauth/* and /api/mcp are bypassed in Cloudflare Cache Rules."}
              </p>
            </div>
          )}

          {/* CHATGPT */}
          {tab === "chatgpt" && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <strong className="text-xs text-slate-900 dark:text-white">
                    {isBn ? "Method A — Custom GPT Actions (Plus / Pro / Biz)" : "Method A — Custom GPT Actions (Plus / Pro / Biz)"}
                  </strong>
                  <Badge tone="indigo">Read + Write</Badge>
                </div>
                <FieldRow label="Actions → Import from URL" value={openapiUrl} accent="indigo" onCopied={copiedToast} />
                <FieldRow label="Authentication → Type" value="API Key → Bearer" copyable={false} />
                <FieldRow
                  label="Authentication → API Key"
                  value={hasRealKeyInMemory ? activeSecretDisplay : "AGENT_API_KEY (Cloudflare Secret)"}
                  copyable={hasRealKeyInMemory}
                  accent="emerald"
                  onCopied={copiedToast}
                />
              </div>

              <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <strong className="text-xs text-slate-900 dark:text-white">
                    {isBn ? "Method B — Custom MCP Connector (OAuth 2.1)" : "Method B — Custom MCP Connector (OAuth 2.1)"}
                  </strong>
                  <Badge tone="slate">Developer Mode</Badge>
                </div>
                <FieldRow label="MCP Server URL" value={mcpUrl} onCopied={copiedToast} />
                <FieldRow label="Client ID" value="store-mcp" onCopied={copiedToast} />
                <FieldRow
                  label="Client Secret"
                  value={hasRealKeyInMemory ? activeSecretDisplay : "AGENT_API_KEY (Cloudflare Secret)"}
                  copyable={hasRealKeyInMemory}
                  onCopied={copiedToast}
                />
              </div>
            </div>
          )}

          {/* FREE & OPEN AI */}
          {tab === "free_ai" && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2">URL Field</th>
                      <th className="px-3 py-2">Auth Field</th>
                      <th className="px-3 py-2">Plan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[11.5px] dark:divide-slate-700">
                    <tr><td className="px-3 py-2 font-bold">LibreChat</td><td className="px-3 py-2 font-mono">{mcpUrl}</td><td className="px-3 py-2">Bearer Header</td><td className="px-3 py-2"><Badge tone="green">Free OSS</Badge></td></tr>
                    <tr><td className="px-3 py-2 font-bold">Open WebUI</td><td className="px-3 py-2 font-mono">{restUrl}</td><td className="px-3 py-2">OpenAPI + Bearer</td><td className="px-3 py-2"><Badge tone="green">Free OSS</Badge></td></tr>
                    <tr><td className="px-3 py-2 font-bold">n8n + Telegram</td><td className="px-3 py-2 font-mono">{mcpUrl}</td><td className="px-3 py-2">Header Auth</td><td className="px-3 py-2"><Badge tone="green">Free OSS</Badge></td></tr>
                    <tr><td className="px-3 py-2 font-bold">Cherry Studio</td><td className="px-3 py-2 font-mono">{mcpUrl}</td><td className="px-3 py-2">Bearer Header</td><td className="px-3 py-2"><Badge tone="green">Free OSS</Badge></td></tr>
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" icon={<Download size={12} />} onClick={() => downloadTextFile("librechat.yaml", librechatYaml, "text/yaml")}>librechat.yaml</Button>
                <Button size="sm" variant="secondary" icon={<Download size={12} />} onClick={() => downloadTextFile("cherry-mcp.json", cherryStudioJson, "application/json")}>cherry-mcp.json</Button>
              </div>
              <CopyBlock label="librechat.yaml" code={librechatYaml} onCopied={copiedToast} />
            </div>
          )}

          {/* GEMINI CLI */}
          {tab === "gemini_cli" && (
            <div className="space-y-3">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  Gemini CLI (~/.gemini/settings.json) / Antigravity extension:
                </span>
                <Button size="sm" variant="primary" icon={<Download size={12} />} onClick={() => downloadTextFile("gemini-extension.json", geminiExtensionJson, "application/json")}>
                  gemini-extension.json
                </Button>
              </div>
              <div className="text-[11.5px] text-slate-600 dark:text-slate-300">
                {isBn
                  ? "উপরে API Key দিলে নিচের কমান্ডে অটো-বসে যাবে — PowerShell-এ সরাসরি পেস্ট করে এন্টার চাপলেই সেটআপ শেষ:"
                  : "Enter your API key in Section 1/2 above to auto-fill — paste directly into PowerShell:"}
              </div>
              <CopyBlock label="One-Click PowerShell Setup" code={oneLinePowerShellCmd} onCopied={copiedToast} />
              <CopyBlock label="gemini-extension.json" code={geminiExtensionJson} onCopied={copiedToast} />
            </div>
          )}

          {/* CODEX / CURSOR */}
          {tab === "coding" && (
            <div className="space-y-3">
              <FieldRow label="MCP HTTP Server URL" value={mcpUrl} accent="indigo" onCopied={copiedToast} />
              <div className="text-[11.5px] text-slate-600 dark:text-slate-300">
                {isBn
                  ? "উপরে API Key দিলে নিচের কমান্ডে অটো-বসে যাবে — PowerShell-এ সরাসরি পেস্ট করে এন্টার চাপলেই সেটআপ শেষ:"
                  : "Enter your API key in Section 1/2 above to auto-fill — paste directly into PowerShell:"}
              </div>
              <CopyBlock label="One-Click PowerShell Setup" code={oneLinePowerShellCmd} onCopied={copiedToast} />
              <CopyBlock label="MCP Config JSON (Codex / Cursor / Windsurf)" code={codingAgentsConfig} onCopied={copiedToast} />
            </div>
          )}

          {/* UNIVERSAL SKILL.MD */}
          {tab === "universal" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" icon={<Download size={12} />} onClick={handleDownloadSkill}>SKILL.md</Button>
                <Button size="sm" variant="secondary" icon={<Download size={12} />} onClick={() => downloadTextFile("setup-env.ps1", setupPs1Content)}>setup-env.ps1</Button>
                <Button size="sm" variant="secondary" icon={<Download size={12} />} onClick={() => downloadTextFile("setup-env.sh", setupShContent)}>setup-env.sh</Button>
              </div>
              <div className="text-[11.5px] text-slate-600 dark:text-slate-300">
                {isBn
                  ? "উপরে API Key দিলে নিচের কমান্ডে অটো-বসে যাবে — PowerShell-এ সরাসরি পেস্ট করে এন্টার চাপলেই সেটআপ শেষ:"
                  : "Enter your API key in Section 1/2 above to auto-fill — paste directly into PowerShell:"}
              </div>
              <CopyBlock label="One-Click PowerShell Setup" code={oneLinePowerShellCmd} onCopied={copiedToast} />
              <CopyBlock label="Universal Master SKILL.md" code={masterSkill} onCopied={copiedToast} />
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
                <strong>{isBn ? "কোথায় আপলোড করবেন (ঐচ্ছিক):" : "Where to Upload (Optional):"}</strong>{" "}
                {isBn
                  ? "MCP কানেক্ট করলে Auto-Skill ও store://skill.md রিসোর্স স্বয়ংক্রিয়ভাবে চলে আসে। তবুও চাইলে Claude / Grok / Gemini-র Skills ট্যাবে এই SKILL.md ফাইলটি আলাদা করে আপলোড করে রাখতে পারেন।"
                  : "Auto-Skill and store://skill.md now load automatically over MCP. Optionally, you can still upload this SKILL.md inside Claude, Grok, or Gemini's Skills tab."}
              </div>
            </div>
          )}

          {/* Per-Platform AI Skill Creator Prompt (shown on EVERY connector tab) */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {isBn
                  ? `AI দিয়ে Skill তৈরির প্রম্পট — ${skillMeta.name}`
                  : `Skill Creator Prompt — ${skillMeta.name}`}
              </div>
              <Badge tone="indigo">18 Tools · 4 Workflows</Badge>
            </div>
            <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
              {isBn ? skillMeta.hintBn : skillMeta.hintEn}
            </p>
            <CopyBlock
              label={`Skill Creator Prompt (${skillMeta.name})`}
              code={skillCreatorPrompt}
              onCopied={copiedToast}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
