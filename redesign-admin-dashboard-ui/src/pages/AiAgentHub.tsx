// redesign-admin-dashboard-ui/src/pages/AiAgentHub.tsx
// Admin Connect Hub for the Zero-D1 AI Agent & MCP Gateway.
// Keys generated or tested here stay strictly in React memory (never written to D1 or localStorage).

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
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

type PlatformTab = "claude" | "chatgpt" | "free_ai" | "gemini_cli" | "coding" | "gemini_web" | "universal";

interface TestResult {
  status: number;
  ok: boolean;
  code?: string;
  error?: string;
  store_name?: string;
  auth_mode?: string;
  runtime?: string;
  quota?: { used: number; limit: number; remaining: number; reset_at: string; store: string };
  tools?: { name: string; scope: string }[];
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
description: Connect any AI agent, CLI, or MCP client to manage this e-commerce storefront safely using Zero-D1 API Key authentication.
---

# Store AI Agent — Universal Master Skill

## 1. Connection Settings
- **Store Base URL:** \`${origin}\`
- **REST API Base:** \`${origin}/api/agent\`
- **Remote MCP Endpoint:** \`${origin}/api/mcp\`
- **OpenAPI 3.1 Schema:** \`${origin}/api/agent/openapi.json\`
- **Authentication Header (REQUIRED on every call except openapi.json):**
  \`\`\`http
  Authorization: Bearer <STORE_AGENT_API_KEY>
  \`\`\`
  *(Alternative header: \`X-API-Key: <STORE_AGENT_API_KEY>\`)*

> **Security Rule:** NEVER hardcode the real API key inside this file or public chats. Read it from an environment variable (\`STORE_AGENT_API_KEY\`) or secure user-provided runtime config.

## 2. First Step — Always Verify Connection
Before making any changes, run:
\`\`\`http
GET ${origin}/api/agent/me
Authorization: Bearer <STORE_AGENT_API_KEY>
\`\`\`
- \`200 OK\`: You are connected. Check \`quota.remaining\` before running multi-step work.
- \`401 INVALID_TOKEN\`: Stop immediately and ask the owner for the correct key.
- \`429 DAILY_LIMIT_EXCEEDED\`: Stop immediately and wait until \`quota.reset_at\`.
- \`503 GATEWAY_DISABLED\`: Tell the owner to set \`AGENT_API_KEY\` in Cloudflare Pages Environment Variables.

## 3. Available Endpoints (Safe MVP — No Delete)
| Action | Method & Path | Notes |
| --- | --- | --- |
| Verify & Quota | \`GET /api/agent/me\` | Returns store name, auth mode, quota, tools |
| List Categories | \`GET /api/agent/categories\` | Always call first to get valid \`category_ids\` |
| List / Search Products | \`GET /api/agent/products?search=&category_id=&sort=&limit=20&offset=0\` | \`limit\` max 100 |
| Get Single Product | \`GET /api/agent/products/{id}\` | Accepts ID, slug, or SKU |
| Create Product | \`POST /api/agent/products\` | Requires \`name\` and \`base_price >= 0\` |
| Partial Update Product | \`PATCH /api/agent/products/{id}\` | Only send fields you want to change |
| **Batch Sort Products** | \`POST /api/agent/products/sort\` | Update up to 100 items in **1 call** |
| List Orders | \`GET /api/agent/orders?status=&payment_status=&phone=&search=&limit=20\` | Newest first |
| Update Order Status | \`PATCH /api/agent/orders/{id}\` | Status: Pending, Confirmed, Processing, Shipped, Delivered, Cancelled |
| Update SEO | \`PATCH /api/agent/seo\` | \`target: "product"\` (needs \`id\`) or \`target: "store"\` |

## 4. Quota-Saving & Safety Rules
1. **Batch whenever possible:** To reorder or feature multiple products, NEVER loop \`PATCH /products/{id}\`. Always use \`POST /api/agent/products/sort\` (up to 100 products per call).
2. **Partial updates only:** When editing a product, omit \`gallery_images\` and \`variants\` unless intentionally replacing them.
3. **Never retry 401/403/429 in a loop:** Report the error to the owner immediately.
4. **Confirm bulk/order actions:** Before changing order statuses or updating more than 5 products at once, show a short summary and ask the owner to confirm.
5. **Respect no-delete policy:** Deletion is intentionally disabled at the API layer. Set \`is_active: false\` to hide a product instead.
6. **Clean SEO:** Keep \`seo_title\` under 60 chars, \`seo_description\` under 155 chars, and use clean lowercase hyphenated \`slug\`.
`;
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
      <pre className="max-h-80 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-emerald-200 whitespace-pre-wrap break-words">
        {code}
      </pre>
    </div>
  );
}

export function AiAgentHub() {
  const { lang, toast } = useStore();
  const isBn = lang === "bn";
  const origin = useMemo(() => (typeof window !== "undefined" ? window.location.origin : "https://your-store.com"), []);
  const mcpUrl = `${origin}/api/mcp`;
  const restUrl = `${origin}/api/agent`;
  const openapiUrl = `${origin}/api/agent/openapi.json`;

  // Ephemeral in-memory state only — API keys are never persisted to D1 or localStorage.
  const [generatedKey, setGeneratedKey] = useState("");
  const [showGenerated, setShowGenerated] = useState(true);
  const [testKey, setTestKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [tab, setTab] = useState<PlatformTab>("claude");

  const masterSkill = useMemo(() => buildMasterSkillMd(origin), [origin]);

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
      toast(isBn ? "কপি হয়েছে" : "Copied to clipboard", "ok");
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
          url: `${origin}/api/mcp`,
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
      description: `Zero-chat-secret MCP plugin for ${origin}`,
      mcpServers: {
        "store-ai-manager": {
          httpUrl: `${origin}/api/mcp`,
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

  const setupPs1Content = `# Store AI Agent — Secure Local Setup (Windows PowerShell)\n# Stores STORE_URL and STORE_AGENT_API_KEY in Windows User Environment (never in chat).\n$ErrorActionPreference = "Stop"\n$DefaultStoreUrl = "${origin}"\n$inputUrl = Read-Host "Store URL [$DefaultStoreUrl]"\n$storeUrl = if ([string]::IsNullOrWhiteSpace($inputUrl)) { $DefaultStoreUrl } else { $inputUrl.Trim().TrimEnd("/") }\n$secureKey = Read-Host "Paste AGENT_API_KEY (input hidden)" -AsSecureString\n$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)\ntry { $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }\n$res = Invoke-RestMethod -Uri "$storeUrl/api/agent/me" -Method GET -Headers @{ Authorization = "Bearer $apiKey" }\nif (-not $res.ok) { throw "Verification failed" }\n[Environment]::SetEnvironmentVariable("STORE_URL", $storeUrl, "User")\n[Environment]::SetEnvironmentVariable("STORE_AGENT_API_KEY", $apiKey, "User")\nWrite-Host "SUCCESS: Saved securely for '$($res.store_name)'!" -ForegroundColor Green\n`;

  const setupShContent = `#!/usr/bin/env bash\n# Store AI Agent — Secure Local Setup (macOS / Linux)\nset -euo pipefail\nDEFAULT_STORE_URL="${origin}"\nread -r -p "Store URL [$DEFAULT_STORE_URL]: " INPUT_URL\nSTORE_URL="\${INPUT_URL:-$DEFAULT_STORE_URL}"\nSTORE_URL="\${STORE_URL%/}"\nread -r -s -p "Paste AGENT_API_KEY (hidden): " API_KEY\necho ""\nHTTP_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -H "Authorization: Bearer \${API_KEY}" "\${STORE_URL}/api/agent/me")\n[[ "$HTTP_CODE" == "200" ]] || { echo "Verification failed (HTTP $HTTP_CODE)"; exit 1; }\numask 077\ncat > "$HOME/.store-agent.env" <<EOF\nexport STORE_URL="\${STORE_URL}"\nexport STORE_AGENT_API_KEY="\${API_KEY}"\nEOF\nchmod 600 "$HOME/.store-agent.env"\necho "Saved to ~/.store-agent.env (chmod 600). Add: source ~/.store-agent.env"\n`;

  const chatgptInstructionsMd = `# Store Manager Custom GPT Instructions (${origin})\n\nUse the imported OpenAPI Actions (${openapiUrl}).\n\n## Zero-Chat-Key Rule\n- NEVER ask the user to paste an API key or Bearer token into chat.\n- Auth is stored inside this GPT's encrypted Actions -> Authentication -> Bearer vault.\n\n## Workflow\n1. Call verifyConnection first to confirm auth and check quota.remaining.\n2. Call listCategories before creating or updating category_ids.\n3. Use sortProducts (batch up to 100 items) instead of looping updateProduct.\n4. Omit gallery_images and variants during partial updates unless replacing them.\n5. Ask confirmation before updateOrder or bulk edits (>5 products).\n6. Deletion is disabled; use is_active: false to hide products.\n7. Never retry 401/403/429 errors in a loop.\n`;

  const librechatYaml = `version: 1.2.1\ncache: true\n\nmcpServers:\n  store-ai-manager:\n    type: streamable-http\n    url: "${origin}/api/mcp"\n    headers:\n      Authorization: "Bearer \${STORE_AGENT_API_KEY}"\n    timeout: 30000\n    startup: false`;

  const cherryStudioJson = JSON.stringify(
    {
      mcpServers: {
        "store-ai-manager": {
          name: "Store AI Manager",
          type: "streamableHttp",
          baseUrl: `${origin}/api/mcp`,
          headers: { Authorization: "Bearer YOUR_AGENT_API_KEY" },
          isActive: true,
        },
      },
    },
    null,
    2
  );

  const openWebUiGuide = `Open WebUI (Admin Panel -> Settings -> External Tools -> + Add Connection):\n- Type: OpenAPI\n- URL: ${origin}/api/agent\n- OpenAPI Spec Path: openapi.json\n- Auth: Bearer\n- Token: <paste your AGENT_API_KEY in Open WebUI settings, never in chat>`;

  const n8nGuide = `n8n Free Mobile Setup (Telegram Trigger -> AI Agent [Gemini Free Key] -> MCP Client Tool):\n- MCP Server URL: ${origin}/api/mcp\n- Authentication: Header Auth\n- Header Name: Authorization\n- Header Value: Bearer <AGENT_API_KEY>\n- Security: Restrict Telegram Trigger to your own numeric chat_id only!`;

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

  const claudeMcpConfig = JSON.stringify(
    {
      mcpServers: {
        store_agent: {
          url: mcpUrl,
          headers: {
            Authorization: "Bearer YOUR_AGENT_API_KEY",
          },
        },
      },
    },
    null,
    2
  );

  const claudePrompt = isBn
    ? `তুমি আমার ই-কমার্স স্টোর (${origin}) ম্যানেজ করার AI অ্যাসিস্ট্যান্ট।
MCP সার্ভার (${mcpUrl}) ব্যবহার করে কাজ করো।
১. শুরুতে verify_connection কল করে কানেকশন ও বাকি দৈনিক কোটা দেখে নাও।
২. প্রোডাক্ট অ্যাড/এডিটের আগে list_categories দেখে সঠিক category_ids ব্যবহার করো।
৩. একাধিক প্রোডাক্ট সর্ট করতে লুপ না চালিয়ে sort_products ব্যাচ টুল (১ কলে সর্বোচ্চ ১০০টি) ব্যবহার করো।
৪. অর্ডার স্ট্যাটাস বদলানোর বা ৫টির বেশি প্রোডাক্ট পরিবর্তনের আগে আমাকে শর্ট সামারি দেখিয়ে অনুমতি নাও।
৫. ডিলিট করা সম্পূর্ণ নিষিদ্ধ — প্রোডাক্ট লুকাতে is_active: false করো।`
    : `You are the AI Store Manager for ${origin}.
Use the connected MCP server (${mcpUrl}).
1. Start by calling verify_connection to confirm auth and check remaining daily quota.
2. Always call list_categories before creating or assigning product categories.
3. Use sort_products (batch up to 100 items per call) instead of looping update_product.
4. Show a short summary and ask confirmation before changing order statuses or editing >5 products.
5. Deletion is disabled — use is_active: false to hide products.`;

  const chatgptPrompt = `You are the Store Manager GPT for ${origin}.
Use the imported OpenAPI Actions (${openapiUrl}) with Bearer authentication.

Rules:
- Start every session by calling verifyConnection to confirm access and remaining daily quota.
- Call listCategories before creating or updating a product's category_ids.
- For reordering multiple products, ALWAYS use sortProducts (1 batch call, max 100 items).
- Use partial updates on updateProduct: omit gallery_images and variants unless intentionally changing them.
- Never retry 401/403/429 errors in a loop; explain the issue clearly to the owner.
- Ask for confirmation before updating order statuses or making bulk edits.
- Never attempt to delete products or orders (disabled by policy).`;

  const geminiCliConfig = JSON.stringify(
    {
      mcpServers: {
        "store-agent": {
          httpUrl: mcpUrl,
          headers: {
            Authorization: "Bearer YOUR_AGENT_API_KEY",
          },
        },
      },
    },
    null,
    2
  );

  const geminiCliQuickstart = `# Test connection directly (replaces YOUR_AGENT_API_KEY)
curl -H "Authorization: Bearer YOUR_AGENT_API_KEY" "${restUrl}/me"

# List latest 10 pending orders
curl -H "Authorization: Bearer YOUR_AGENT_API_KEY" "${restUrl}/orders?status=Pending&limit=10"

# Batch sort products (1 call saves quota)
curl -X POST -H "Authorization: Bearer YOUR_AGENT_API_KEY" -H "Content-Type: application/json" \\
  -d '{"items":[{"id":"prod_1","sort_order":1,"is_featured":true},{"id":"prod_2","sort_order":2}]}' \\
  "${restUrl}/products/sort"`;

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

  const codingAgentsSnippet = `# AGENTS.md snippet (Codex / Cursor / Windsurf / Antigravity)
Store API Base: ${restUrl}
Remote MCP: ${mcpUrl}
Auth Header: Authorization: Bearer $STORE_AGENT_API_KEY

- Run verify_connection first to check quota.
- Batch product sorting via POST ${restUrl}/products/sort (max 100 items/call).
- Do not retry 401 or 429 responses. Never hardcode the API key in files.`;

  const geminiWebDraftPrompt = isBn
    ? `আমি একটি ই-কমার্স স্টোর (${origin}) চালাই। নিচের পণ্যের তথ্য থেকে JSON তৈরি করে দাও, যেটা আমি আমার অ্যাডমিন বা REST API (${restUrl}/products)-তে ব্যবহার করতে পারব:

আউটপুট ফরম্যাট (শুধু বৈধ JSON):
{
  "name": "আকর্ষণীয় পণ্যের নাম",
  "base_price": 0,
  "flash_sale_price": 0,
  "description": "পরিষ্কার ও বিক্রয়যোগ্য বাংলা/ইংরেজি বিবরণ",
  "tags": "comma,separated,tags",
  "slug": "clean-english-slug",
  "seo_title": "সর্বোচ্চ ৬০ অক্ষরের SEO টাইটেল",
  "seo_description": "সর্বোচ্চ ১৫৫ অক্ষরের SEO মেটা বিবরণ",
  "seo_keywords": "keyword1, keyword2, keyword3"
}

পণ্যের তথ্য: [এখানে তোমার পণ্যের নাম, দাম, সাইজ ও বিবরণ লেখো]`
    : `I run an e-commerce store (${origin}). Turn the product details below into clean, ready-to-import JSON matching my store API (${restUrl}/products):

Output format (valid JSON only):
{
  "name": "Compelling product title",
  "base_price": 0,
  "flash_sale_price": 0,
  "description": "Clear, conversion-ready product description",
  "tags": "comma,separated,tags",
  "slug": "clean-english-slug",
  "seo_title": "Max 60 chars SEO title",
  "seo_description": "Max 155 chars meta description",
  "seo_keywords": "keyword1, keyword2, keyword3"
}

Product details: [Paste name, price, variants, and notes here]`;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Bot size={20} />}
        title={isBn ? "AI Agent ও MCP কানেক্ট হাব" : "AI Agent & MCP Connect Hub"}
        desc={
          isBn
            ? "Claude, ChatGPT, Gemini CLI, Antigravity, Codex বা যেকোনো AI এজেন্টকে Zero-D1 API Key দিয়ে নিরাপদে কানেক্ট করুন।"
            : "Connect Claude, ChatGPT, Gemini CLI, Antigravity, Codex, or any AI agent safely using Zero-D1 API Key auth."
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
            <em>Settings → Environment Variables</em>-এ <code>AGENT_API_KEY</code> (Secret) হিসেবে বসান। ভুল কী এলে D1 না ছুঁয়েই সরাসরি{" "}
            <code>401 INVALID_TOKEN</code> রিটার্ন করবে। দৈনিক লিমিট সেট করতে <code>AGENT_DAILY_LIMIT</code> (ডিফল্ট <code>1000</code>, সর্বোচ্চ <code>5000</code>) ব্যবহার করুন।
          </>
        ) : (
          <>
            <strong>Zero-D1 Security:</strong> API keys are NEVER stored in D1. Paste your generated key into Cloudflare Pages →{" "}
            <em>Settings → Environment Variables</em> as <code>AGENT_API_KEY</code> (Secret). Invalid keys are rejected with{" "}
            <code>401 INVALID_TOKEN</code> before D1 is touched. Set <code>AGENT_DAILY_LIMIT</code> (default <code>1000</code>, max <code>5000</code>) to cap daily usage.
          </>
        )}
      </HelpBox>

      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <div className="space-y-1">
          <div className="font-bold">
            {isBn ? "চ্যাটে কখনো API Key দেবেন না (Zero-Chat-Key Vault)" : "Never Paste Your API Key Into Chat (Zero-Chat-Key Vault)"}
          </div>
          <p className="text-[11.5px] leading-relaxed opacity-90">
            {isBn
              ? "Claude, ChatGPT, Gemini CLI বা Antigravity চ্যাটে API Key পেস্ট করা ঝুঁকিপূর্ণ। এর বদলে একবারই প্লাগইন/কনফিগ ভল্টে সেট করুন: ChatGPT → Actions Bearer Vault; Claude / Gemini CLI / Antigravity → নিচের .mcp.json / gemini-extension.json অথবা setup-env.ps1 / setup-env.sh (মাস্কড পাসওয়ার্ড ইনপুট)।"
              : "Never type your API key inside an AI chat window. Store it once in the platform vault or OS env: ChatGPT → encrypted Actions Bearer Vault; Claude / Gemini CLI / Antigravity → .mcp.json / gemini-extension.json or the masked setup-env.ps1 / setup-env.sh scripts below."}
          </p>
        </div>
      </div>

      {/* Section 0: 5-Step Admin Setup Guide */}
      <Card>
        <CardHead
          title={
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 size={16} className="text-indigo-600" />
              {isBn ? "সম্পূর্ণ ৫-ধাপের সেটআপ গাইড (5-Step Setup Guide)" : "Complete 5-Step Admin Setup Guide"}
            </span>
          }
          sub={
            isBn
              ? "Cloudflare ও যেকোনো মোবাইল/পিসি AI কানেক্ট করার পূর্ণাঙ্গ নির্দেশিকা।"
              : "Everything needed to activate the gateway on Cloudflare and connect mobile or desktop AI clients."
          }
        />
        <div className="grid gap-2.5 px-4 pb-5 sm:grid-cols-2 sm:px-5 lg:grid-cols-5">
          {[
            {
              step: "1",
              title: isBn ? "API Key তৈরি" : "Generate Key",
              desc: isBn ? "উপরে 'Generate API Key' চেপে rx_agt_... কী কপি করুন।" : "Click 'Generate API Key' above and copy your rx_agt_... key.",
            },
            {
              step: "2",
              title: isBn ? "Cloudflare Secret" : "Add CF Secret",
              desc: isBn ? "Pages → Settings → Env Vars: AGENT_API_KEY (Secret) ও AGENT_DAILY_LIMIT=1000 দিন।" : "Pages → Settings → Env Vars: AGENT_API_KEY (Secret) & AGENT_DAILY_LIMIT=1000.",
            },
            {
              step: "3",
              title: isBn ? "Cache Bypass" : "Bypass Cache",
              desc: isBn ? "Caching → Cache Rules → Bypass রুলে /api/agent/* ও /api/mcp যোগ করুন।" : "Add /api/agent/* and /api/mcp to your Cloudflare Bypass Cache rule.",
            },
            {
              step: "4",
              title: isBn ? "Redeploy ও Test" : "Redeploy & Test",
              desc: isBn ? "Pages রিডিপ্লয় করে নিচের Test Connection বাটনে 'Connected' নিশ্চিত করুন।" : "Retry the latest Pages deploy, then click Test Connection below.",
            },
            {
              step: "5",
              title: isBn ? "Vault-এ কানেক্ট" : "Connect via Vault",
              desc: isBn ? "নিচের ট্যাব থেকে প্লাগইন/কনফিগ নিয়ে ভল্টে কী সেভ করুন (চ্যাটে নয়)।" : "Pick a tab below and store the key in the client vault/env (never chat).",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/50"
            >
              <div className="flex items-center gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                  {item.step}
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{item.desc}</p>
            </div>
          ))}
        </div>
      </Card>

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
                  ? 'নতুন নিরাপদ টোকেন তৈরি করতে "Generate API Key" বাটনে ক্লিক করুন।'
                  : 'Click "Generate API Key" to create a cryptographically random rx_agt_ key.'}
              </div>
            )}

            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-800/60 dark:text-slate-300 dark:ring-slate-700">
              <div className="font-semibold text-slate-800 dark:text-white">
                {isBn ? "Cloudflare Environment Variables (Required):" : "Cloudflare Environment Variables:"}
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px]">
                <li>
                  <span className="text-indigo-600 dark:text-indigo-400">AGENT_API_KEY</span> ={" "}
                  <span>{isBn ? "(উপরের জেনারেটেড কী — Secret)" : "(generated key above — Secret)"}</span>
                </li>
                <li>
                  <span className="text-indigo-600 dark:text-indigo-400">AGENT_DAILY_LIMIT</span> ={" "}
                  <span>1000</span> <span className="text-slate-400">(1–5000)</span>
                </li>
              </ul>
              <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                <span>
                  {isBn
                    ? "Cloudflare Cache Rule-এ /api/agent/* এবং /api/mcp অবশ্যই Bypass Cache রাখুন।"
                    : "Ensure /api/agent/* and /api/mcp are set to Bypass Cache in Cloudflare Cache Rules."}
                </span>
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
                ? "GET /api/agent/me কল করে কানেকশন, কোটা ও টুল লিস্ট যাচাই করুন।"
                : "Calls GET /api/agent/me to verify auth, daily quota, and available tools."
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

            <div className="grid gap-1.5 text-[11px] text-slate-500">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono dark:bg-slate-800/60">
                <span className="truncate">REST: {restUrl}</span>
                <button type="button" onClick={() => handleCopyKey(restUrl)} className="shrink-0 text-indigo-600 hover:underline">
                  {isBn ? "কপি" : "Copy"}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono dark:bg-slate-800/60">
                <span className="truncate">MCP: {mcpUrl}</span>
                <button type="button" onClick={() => handleCopyKey(mcpUrl)} className="shrink-0 text-indigo-600 hover:underline">
                  {isBn ? "কপি" : "Copy"}
                </button>
              </div>
            </div>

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
                        ? `সংযুক্ত: ${testResult.store_name || origin}`
                        : `Connected: ${testResult.store_name || origin}`
                      : `HTTP ${testResult.status || "ERR"} · ${testResult.code || "ERROR"}`}
                  </span>
                  {testResult.quota && (
                    <Badge tone="indigo">
                      {testResult.quota.used} / {testResult.quota.limit} ({testResult.quota.store})
                    </Badge>
                  )}
                </div>
                {testResult.ok ? (
                  <p className="mt-1.5 text-[11px] opacity-90">
                    {isBn ? "উপলব্ধ টুল:" : "Available tools:"}{" "}
                    {(testResult.tools || []).map((t) => t.name).join(", ")}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] opacity-90">{testResult.error}</p>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Section B: Platform-Specific Connect Hub */}
      <Card>
        <CardHead
          title={
            <span className="inline-flex items-center gap-2">
              <Terminal size={16} className="text-slate-700 dark:text-slate-200" />
              {isBn ? "৩. যেকোনো AI প্ল্যাটফর্মে কানেক্ট করুন" : "3. Connect Any AI Platform"}
            </span>
          }
          sub={
            isBn
              ? "প্রতিটি প্ল্যাটফর্মের জন্য রেডিমেড MCP কনফিগ, OpenAPI লিংক, স্কিল ও আলাদা প্রম্পট।"
              : "Ready-to-copy MCP configs, OpenAPI links, prompts, and Universal SKILL.md for every major AI."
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
              { id: "chatgpt", label: "ChatGPT" },
              { id: "claude", label: "Claude" },
              { id: "free_ai", label: isBn ? "ফ্রি ও ওপেন AI" : "Free & Open AI" },
              { id: "gemini_cli", label: "Gemini CLI / Antigravity" },
              { id: "coding", label: "Codex / Cursor / Windsurf" },
              { id: "gemini_web", label: "Gemini Web" },
              { id: "universal", label: isBn ? "Universal / অন্যান্য" : "Universal / Other" },
            ]}
          />

          {tab === "claude" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isBn
                    ? "Claude Code প্লাগইন (ai-plugins/claude-plugin/), Claude Desktop (local-mcp-bridge) অথবা claude.ai Connector Auth ব্যবহার করুন — চ্যাটে কখনো কী দেবেন না:"
                    : "Use ai-plugins/claude-plugin/ (Claude Code), ai-plugins/local-mcp-bridge/ (Claude Desktop), or claude.ai Connector Auth — never paste keys in chat:"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" icon={<Download size={13} />} onClick={() => downloadTextFile(".mcp.json", claudePluginMcpJson, "application/json")}>
                    .mcp.json
                  </Button>
                  <Button size="sm" variant="secondary" icon={<Download size={13} />} onClick={handleDownloadSkill}>
                    SKILL.md
                  </Button>
                </div>
              </div>
              <CopyBlock
                label="Claude Plugin Config (.mcp.json — Env Secret)"
                code={claudePluginMcpJson}
                onCopied={() => toast(isBn ? "কনফিগ কপি হয়েছে" : "Config copied", "ok")}
              />
              <CopyBlock
                label="Claude System Prompt"
                code={claudePrompt}
                onCopied={() => toast(isBn ? "প্রম্পট কপি হয়েছে" : "Prompt copied", "ok")}
              />
            </div>
          )}

          {tab === "chatgpt" && (
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl bg-indigo-50 p-3 text-xs text-indigo-900 ring-1 ring-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-200 dark:ring-indigo-500/30">
                  <div className="flex items-center justify-between gap-2">
                    <strong>{isBn ? "Method A: Custom GPT Actions (সেরা)" : "Method A: Custom GPT Actions (Best)"}</strong>
                    <Badge tone="indigo">Mobile + Web</Badge>
                  </div>
                  <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[11.5px]">
                    <li>{isBn ? "ChatGPT → Explore GPTs → Create → Actions → Import from URL" : "ChatGPT → Explore GPTs → Create → Actions → Import from URL"}</li>
                    <li><code className="font-mono text-[11px]">{openapiUrl}</code></li>
                    <li>{isBn ? "Auth: API Key → Bearer ভল্টে AGENT_API_KEY সেভ করুন।" : "Auth: API Key → Bearer vault (never paste in chat)."}</li>
                  </ol>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-800 ring-1 ring-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:ring-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <strong>{isBn ? "Method B: Custom MCP Connector" : "Method B: Custom MCP Connector"}</strong>
                    <Badge tone="slate">Plus / Pro / Biz</Badge>
                  </div>
                  <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[11.5px]">
                    <li>{isBn ? "Settings → Apps & Connectors / Developer Mode অন করুন।" : "Enable Settings → Apps & Connectors / Developer Mode."}</li>
                    <li>{isBn ? "Server URL:" : "Server URL:"} <code className="font-mono text-[11px]">{mcpUrl}</code></li>
                    <li>{isBn ? "কিছু Plus প্ল্যানে Custom MCP শুধু Read দেয় — Full Write-এর জন্য Method A সেরা।" : "If your plan limits MCP to Read-only, use Method A for full Read/Write."}</li>
                  </ol>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <span>
                  {isBn
                    ? "নোট: ChatGPT Free অ্যাকাউন্টে Custom GPT বা Custom MCP লকড থাকে। ১০০% ফ্রি মোবাইল ব্রাউজার অপশনের জন্য 'ফ্রি ও ওপেন AI' ট্যাব দেখুন।"
                    : "Note: Free ChatGPT accounts cannot attach custom APIs/MCP servers. Check the 'Free & Open AI' tab for 100% free mobile-browser clients."}
                </span>
                <Button size="sm" variant="primary" icon={<Download size={13} />} onClick={() => downloadTextFile("chatgpt-instructions.md", chatgptInstructionsMd, "text/markdown;charset=utf-8")}>
                  chatgpt-instructions.md
                </Button>
              </div>
              <CopyBlock
                label="OpenAPI 3.1 Schema URL (Method A)"
                code={openapiUrl}
                onCopied={() => toast(isBn ? "URL কপি হয়েছে" : "URL copied", "ok")}
              />
              <CopyBlock
                label="ChatGPT Custom GPT Instructions"
                code={chatgptPrompt}
                onCopied={() => toast(isBn ? "প্রম্পট কপি হয়েছে" : "Prompt copied", "ok")}
              />
            </div>
          )}

          {tab === "free_ai" && (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">{isBn ? "AI ক্লায়েন্ট" : "AI Client"}</th>
                      <th className="px-3 py-2">{isBn ? "প্ল্যাটফর্ম" : "Platform"}</th>
                      <th className="px-3 py-2">{isBn ? "প্রোটোকল" : "Protocol"}</th>
                      <th className="px-3 py-2">{isBn ? "খরচ" : "Cost"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[11.5px] dark:divide-slate-700">
                    <tr>
                      <td className="px-3 py-2 font-semibold">LibreChat</td>
                      <td className="px-3 py-2">{isBn ? "মোবাইল ও পিসি ব্রাউজার" : "Mobile & PC Browser"}</td>
                      <td className="px-3 py-2 font-mono">MCP (/api/mcp)</td>
                      <td className="px-3 py-2"><Badge tone="green">Free / Open Source</Badge></td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold">Open WebUI</td>
                      <td className="px-3 py-2">{isBn ? "মোবাইল ব্রাউজার / PWA" : "Mobile Browser / PWA"}</td>
                      <td className="px-3 py-2 font-mono">OpenAPI (/openapi.json)</td>
                      <td className="px-3 py-2"><Badge tone="green">Free / Open Source</Badge></td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold">n8n + Telegram Bot</td>
                      <td className="px-3 py-2">{isBn ? "মোবাইল Telegram অ্যাপ" : "Mobile Telegram App"}</td>
                      <td className="px-3 py-2 font-mono">MCP (/api/mcp)</td>
                      <td className="px-3 py-2"><Badge tone="green">Free + Gemini Free Key</Badge></td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold">Cherry Studio</td>
                      <td className="px-3 py-2">{isBn ? "ডেস্কটপ (Win/Mac/Linux)" : "Desktop (Win/Mac/Linux)"}</td>
                      <td className="px-3 py-2 font-mono">MCP (/api/mcp)</td>
                      <td className="px-3 py-2"><Badge tone="green">Free / Open Source</Badge></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" icon={<Download size={13} />} onClick={() => downloadTextFile("librechat.yaml", librechatYaml, "text/yaml;charset=utf-8")}>
                  librechat.yaml
                </Button>
                <Button size="sm" variant="secondary" icon={<Download size={13} />} onClick={() => downloadTextFile("cherry-mcp.json", cherryStudioJson, "application/json")}>
                  cherry-mcp.json
                </Button>
                <Button size="sm" variant="secondary" icon={<Download size={13} />} onClick={handleDownloadSkill}>
                  SKILL.md
                </Button>
              </div>

              <CopyBlock
                label="LibreChat — librechat.yaml (Free Mobile Web MCP)"
                code={librechatYaml}
                onCopied={() => toast(isBn ? "কপি হয়েছে" : "Copied", "ok")}
              />
              <CopyBlock
                label="Open WebUI — Native OpenAPI Tool Setup (Mobile PWA)"
                code={openWebUiGuide}
                onCopied={() => toast(isBn ? "কপি হয়েছে" : "Copied", "ok")}
              />
              <CopyBlock
                label="n8n + Telegram Bot — Free Mobile Store Manager"
                code={n8nGuide}
                onCopied={() => toast(isBn ? "কপি হয়েছে" : "Copied", "ok")}
              />
              <CopyBlock
                label="Cherry Studio — mcp-config.json (Free Desktop MCP)"
                code={cherryStudioJson}
                onCopied={() => toast(isBn ? "কপি হয়েছে" : "Copied", "ok")}
              />
            </div>
          )}

          {tab === "gemini_cli" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isBn
                    ? "Gemini CLI এক্সটেনশন (ai-plugins/gemini-plugin/gemini-extension.json) বা Antigravity MCP কনফিগ ডাউনলোড করুন (sensitive env setting সহ):"
                    : "Use ai-plugins/gemini-plugin/gemini-extension.json (sensitive: true secret setting) or Antigravity MCP config:"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" icon={<Download size={13} />} onClick={() => downloadTextFile("gemini-extension.json", geminiExtensionJson, "application/json")}>
                    gemini-extension.json
                  </Button>
                  <Button size="sm" variant="secondary" icon={<Download size={13} />} onClick={handleDownloadSkill}>
                    SKILL.md
                  </Button>
                </div>
              </div>
              <CopyBlock
                label="gemini-extension.json (Zero-Chat-Secret)"
                code={geminiExtensionJson}
                onCopied={() => toast(isBn ? "কনফিগ কপি হয়েছে" : "Config copied", "ok")}
              />
              <CopyBlock
                label="Quick CLI / curl Commands"
                code={geminiCliQuickstart}
                onCopied={() => toast(isBn ? "কমান্ড কপি হয়েছে" : "Commands copied", "ok")}
              />
            </div>
          )}

          {tab === "coding" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isBn
                  ? "Codex, Cursor, Windsurf বা ডেস্কটপ ক্লায়েন্টে STORE_AGENT_API_KEY env সেট করুন (অথবা ai-plugins/local-mcp-bridge/index.mjs stdio ব্রিজ ব্যবহার করুন):"
                  : "Set STORE_AGENT_API_KEY in your OS env (or use ai-plugins/local-mcp-bridge/index.mjs for stdio desktop clients), then paste into Codex/Cursor/Windsurf:"}
              </p>
              <CopyBlock
                label="MCP HTTP Config (Env-based Secret)"
                code={codingAgentsConfig}
                onCopied={() => toast(isBn ? "কনফিগ কপি হয়েছে" : "Config copied", "ok")}
              />
              <CopyBlock
                label="AGENTS.md Quick Rules"
                code={codingAgentsSnippet}
                onCopied={() => toast(isBn ? "রুলেস কপি হয়েছে" : "Rules copied", "ok")}
              />
            </div>
          )}

          {tab === "gemini_web" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <strong>{isBn ? "গুরুত্বপূর্ণ নোট:" : "Important Platform Limit:"}</strong>{" "}
                {isBn
                  ? "সাধারণ gemini.google.com ওয়েব চ্যাট নিজে থেকে কাস্টম Authorization হেডারসহ POST রিকোয়েস্ট বা MCP কল করতে পারে না। ফুল অটোমেশনের জন্য Gemini CLI / Antigravity ব্যবহার করুন; আর gemini.google.com ওয়েবের জন্য নিচের স্মার্ট ড্রাফট প্রম্পট দিয়ে স্ট্রাকচার্ড প্রোডাক্ট/SEO JSON বানিয়ে নিন।"
                  : "Consumer gemini.google.com web chat cannot send custom Authorization headers or POST requests to private MCP endpoints. Use Gemini CLI or Antigravity for live automation, or use the Smart Draft Prompt below on gemini.google.com to generate clean product/SEO JSON."}
              </div>
              <CopyBlock
                label="Gemini Web (gemini.google.com) — Smart Product & SEO Draft Prompt"
                code={geminiWebDraftPrompt}
                onCopied={() => toast(isBn ? "প্রম্পট কপি হয়েছে" : "Prompt copied", "ok")}
              />
            </div>
          )}

          {tab === "universal" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  {isBn
                    ? "মাস্কড সেটআপ স্ক্রিপ্ট ডাউনলোড করে একবার চালান — API Key নিরাপদে OS Environment-এ সেভ হবে (চ্যাটে নয়)।"
                    : "Download and run the masked setup script once to store your API key safely in your OS environment (never in chat)."}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" icon={<Download size={13} />} onClick={handleDownloadSkill}>
                    SKILL.md
                  </Button>
                  <Button size="sm" variant="secondary" icon={<Download size={13} />} onClick={() => downloadTextFile("setup-env.ps1", setupPs1Content)}>
                    setup-env.ps1
                  </Button>
                  <Button size="sm" variant="secondary" icon={<Download size={13} />} onClick={() => downloadTextFile("setup-env.sh", setupShContent)}>
                    setup-env.sh
                  </Button>
                </div>
              </div>
              <CopyBlock
                label="Universal Master SKILL.md"
                code={masterSkill}
                onCopied={() => toast(isBn ? "SKILL.md কপি হয়েছে" : "SKILL.md copied", "ok")}
              />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
