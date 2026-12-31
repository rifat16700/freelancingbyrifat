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

## 2. Available Endpoints (Safe MVP — No Delete)
| Action | Method & Path | Notes |
| --- | --- | --- |
| Verify & Quota | \`GET /api/agent/me\` | Returns store name, auth mode, quota, tools |
| List Categories | \`GET /api/agent/categories\` | Always call first to get valid \`category_ids\` |
| List / Search Products | \`GET /api/agent/products?search=&category_id=&sort=&limit=20&offset=0\` | \`limit\` max 100 |
| Get Single Product | \`GET /api/agent/products/{id}\` | Accepts ID, slug, or SKU |
| Create Product | \`POST /api/agent/products\` | Requires \`name\` and \`base_price >= 0\`. Note: \`flash_sale_price\` is DISCOUNT amount |
| Partial Update Product | \`PATCH /api/agent/products/{id}\` | Only send fields you want to change |
| Batch Sort Products | \`POST /api/agent/products/sort\` | Update up to 100 items in 1 call |
| List Orders | \`GET /api/agent/orders?status=&payment_status=&phone=&search=&limit=20\` | Newest first |
| Update Order Status | \`PATCH /api/agent/orders/{id}\` | Pending, Confirmed, Processing, Shipped, Delivered, Cancelled |
| Update SEO | \`PATCH /api/agent/seo\` | \`target: "product"\` (needs \`id\`) or \`target: "store"\` |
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
  const [tab, setTab] = useState<PlatformTab>("claude");

  const activeSecretDisplay = generatedKey || testKey.trim() || "<আপনার AGENT_API_KEY>";
  const hasRealKeyInMemory = Boolean(generatedKey || testKey.trim());
  const masterSkill = useMemo(() => buildMasterSkillMd(safeOrigin), [safeOrigin]);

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

  const setupPs1Content = `# Store AI Agent — Secure Local Setup (Windows PowerShell)\n$ErrorActionPreference = "Stop"\n$DefaultStoreUrl = "${safeOrigin}"\n$inputUrl = Read-Host "Store URL [$DefaultStoreUrl]"\n$storeUrl = if ([string]::IsNullOrWhiteSpace($inputUrl)) { $DefaultStoreUrl } else { $inputUrl.Trim().TrimEnd("/") }\n$secureKey = Read-Host "Paste AGENT_API_KEY (input hidden)" -AsSecureString\n$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)\ntry { $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }\n$res = Invoke-RestMethod -Uri "$storeUrl/api/agent/me" -Method GET -Headers @{ Authorization = "Bearer $apiKey" }\nif (-not $res.ok) { throw "Verification failed" }\n[Environment]::SetEnvironmentVariable("STORE_URL", $storeUrl, "User")\n[Environment]::SetEnvironmentVariable("STORE_AGENT_API_KEY", $apiKey, "User")\nWrite-Host "SUCCESS: Saved securely for '$($res.store_name)'!" -ForegroundColor Green\n`;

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
            <strong>Zero-D1 Security:</strong> API keys are NEVER stored in D1. Add <code>AGENT_API_KEY</code> (Secret) and{" "}
            <code>AGENT_DAILY_LIMIT</code> (<code>1000</code>–<code>5000</code>) in Cloudflare Pages →{" "}
            <em>Settings → Environment Variables</em>, and Bypass Cache for <code>/api/agent/*</code>, <code>/api/mcp</code>, and <code>/api/oauth/*</code>.
          </>
        )}
      </HelpBox>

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
                <li>
                  <span className="text-indigo-600 dark:text-indigo-400">AGENT_DAILY_LIMIT</span> = <span>1000</span>{" "}
                  <span className="text-slate-400">(1–5000)</span>
                </li>
              </ul>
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
                ? "GET /api/agent/me কল করে কানেকশন, কোটা ও ১০টি টুল যাচাই করুন।"
                : "Calls GET /api/agent/me to verify auth, daily quota, and 10 live tools."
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
                  {testResult.quota && (
                    <Badge tone="indigo">
                      {testResult.quota.used} / {testResult.quota.limit} ({testResult.quota.store})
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
                  hint={isBn ? "এরপর Add ক্লিক করে ১০টি টুল Always allow দিন।" : "Then click Add and set the 10 tools to Always allow."}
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
              <CopyBlock label="gemini-extension.json" code={geminiExtensionJson} onCopied={copiedToast} />
            </div>
          )}

          {/* CODEX / CURSOR */}
          {tab === "coding" && (
            <div className="space-y-3">
              <FieldRow label="MCP HTTP Server URL" value={mcpUrl} accent="indigo" onCopied={copiedToast} />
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
              <CopyBlock label="Universal Master SKILL.md" code={masterSkill} onCopied={copiedToast} />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
