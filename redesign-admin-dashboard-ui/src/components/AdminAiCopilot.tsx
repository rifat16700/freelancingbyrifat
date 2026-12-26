import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, Check, Mic, MicOff, Phone, PhoneOff, Send, ShieldCheck, Sparkles, Square, Wrench, X,
} from "lucide-react";
import { useStore } from "../store";
import { ALL_NAV } from "../nav";
import { hasFeature } from "../lib/features";
import {
  ADMIN_DEEP_MODEL,
  ADMIN_LIVE_MODEL,
  buildAdminBrainPrompt,
  GeminiLiveSession,
  runGemini4LiveTask,
} from "../lib/adminAi";
import {
  ADMIN_AI_TOOL_DECLARATIONS,
  ADMIN_SAFETY_PROMPT,
  createAdminToolExecutor,
  executeApprovedProposal,
  type PendingAiProposal,
} from "../lib/adminAiTools";
import { cn } from "../utils/cn";

export interface OpenCopilotPayload {
  mode?: "deep" | "live";
  prompt?: string;
  autoRun?: boolean;
}

export function openAdminAiCopilot(payload?: OpenCopilotPayload): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("rx-open-admin-ai", { detail: payload || {} }));
}

interface ChatMsg {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  model?: string;
  tools?: string[];
}

const PAGE_PROMPTS: Record<string, string[]> = {
  "/dashboard": [
    "আজকের স্টোরের পূর্ণাঙ্গ ব্রিফিং দাও",
    "কোন কাজগুলো এখন সবচেয়ে জরুরি?",
    "গত ৩০ দিনের বিক্রির ট্রেন্ড বিশ্লেষণ করো",
  ],
  "/orders": [
    "পেন্ডিং ও ২৪ ঘণ্টা+ পুরোনো অর্ডারগুলো ট্রায়াজ করো",
    "হাই-রিস্ক ফ্রড অর্ডারগুলোর তালিকা দাও",
    "কোন জেলায় সবচেয়ে বেশি অর্ডার ক্যান্সেল হচ্ছে?",
  ],
  "/products": [
    "লো-স্টক প্রোডাক্টগুলোর তালিকা দাও",
    "কোন প্রোডাক্টে মার্জিন সবচেয়ে কম?",
    "ফ্ল্যাশ ডিলে থাকা প্রোডাক্টগুলো দেখাও",
  ],
  "/insights": [
    "গত ৩০ দিনে কোন ক্যাটাগরিতে লাভ সবচেয়ে বেশি?",
    "পেমেন্ট মেথড অনুযায়ী অর্ডার ও ক্যান্সেল রেট দেখাও",
    "সবচেয়ে বেশি বিক্রি হওয়া ১০টি প্রোডাক্ট দাও",
  ],
  "/customers": [
    "At risk কাস্টমার কারা? উইন-ব্যাক প্ল্যান দাও",
    "টপ ১০ VIP কাস্টমার দেখাও",
    "নতুন কাস্টমারের জন্য একটি WhatsApp মেসেজ ড্রাফট করো",
  ],
};

export function AdminAiCopilot({ path }: { path: string }) {
  const store = useStore();
  const { settings, lang } = store;
  const isDark = store.themeMode === "dark";
  const aiEnabled = hasFeature("aig") || hasFeature("aic") || hasFeature("aiv");

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"deep" | "live">("deep");
  const [input, setInput] = useState("");
  const [tplId, setTplId] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [streamText, setStreamText] = useState("");
  const [liveTools, setLiveTools] = useState<string[]>([]);
  const [proposals, setProposals] = useState<PendingAiProposal[]>([]);

  // Live Call state (gemini-3.8-live)
  const liveRef = useRef<GeminiLiveSession | null>(null);
  const [callState, setCallState] = useState<"idle" | "connecting" | "ready" | "listening" | "speaking" | "error">("idle");
  const [callDetail, setCallDetail] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const currentNav = useMemo(() => ALL_NAV.find((n) => path.startsWith(n.path)), [path]);
  const templates = settings.adminCopilot?.templates || [];
  const activeTpl = templates.find((t) => t.id === tplId) || null;
  const quickChips = PAGE_PROMPTS[currentNav?.path || "/dashboard"] || PAGE_PROMPTS["/dashboard"];

  const appendProposal = useCallback((p: PendingAiProposal) => {
    setProposals((prev) => [p, ...prev]);
  }, []);

  const toolExecutor = useMemo(
    () => createAdminToolExecutor(store, appendProposal),
    [store, appendProposal]
  );

  const systemPrompt = useMemo(() => {
    return `${buildAdminBrainPrompt(settings, {
      pagePath: path,
      pageTitle: currentNav?.en || "Admin Panel",
      template: activeTpl,
    })}\n\n${ADMIN_SAFETY_PROMPT}`;
  }, [settings, path, currentNav, activeTpl]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamText, liveTranscript, proposals.length]);

  // Clean up Live WS on unmount only so navigating across admin pages keeps calls alive.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      liveRef.current?.close();
      liveRef.current = null;
    };
  }, []);

  const runDeepPrompt = useCallback(async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || busy) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: clean }]);
    setInput("");
    setStreamText("");
    setLiveTools([]);
    setBusy(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const toolsUsed: string[] = [];

    try {
      const result = await runGemini4LiveTask({
        prompt: clean,
        systemInstruction: systemPrompt,
        tools: ADMIN_AI_TOOL_DECLARATIONS,
        onToolCall: async (name, args) => {
          if (!toolsUsed.includes(name)) {
            toolsUsed.push(name);
            setLiveTools([...toolsUsed]);
          }
          return await toolExecutor(name, args);
        },
        onDelta: (chunk) => setStreamText((prev) => prev + chunk),
        signal: ctrl.signal,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: result.text || "(কোনো টেক্সট পাওয়া যায়নি)",
          model: `${ADMIN_DEEP_MODEL} · ${(result.elapsedMs / 1000).toFixed(1)}s`,
          tools: toolsUsed,
        },
      ]);
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "system",
          text: e?.message || "Gemini 4 Live চালাতে সমস্যা হয়েছে।",
        },
      ]);
    } finally {
      abortRef.current = null;
      setStreamText("");
      setLiveTools([]);
      setBusy(false);
    }
  }, [busy, systemPrompt, toolExecutor]);

  const startLiveCall = useCallback(async () => {
    if (liveRef.current) return;
    const session = new GeminiLiveSession();
    liveRef.current = session;
    setCallState("connecting");
    setCallDetail("Connecting to gemini-3.8-live…");
    setLiveTranscript("");

    let draftModelText = "";
    try {
      await session.connect(
        { systemInstruction: systemPrompt, tools: ADMIN_AI_TOOL_DECLARATIONS },
        {
          onStatus: (state, detail) => {
            if (state === "closed") {
              setCallState("idle");
              setMicOn(false);
              setCallDetail("");
              liveRef.current = null;
            } else {
              setCallState(state);
              setCallDetail(detail || "");
            }
          },
          onUserTranscript: (text) => {
            setMessages((prev) => [...prev, { id: `vu-${Date.now()}-${Math.random()}`, role: "user", text }]);
          },
          onModelText: (chunk) => {
            draftModelText += chunk;
            setLiveTranscript(draftModelText);
          },
          onTurnComplete: () => {
            if (draftModelText.trim()) {
              const final = draftModelText.trim();
              setMessages((prev) => [...prev, { id: `va-${Date.now()}`, role: "assistant", text: final, model: ADMIN_LIVE_MODEL }]);
            }
            draftModelText = "";
            setLiveTranscript("");
          },
          onInterrupted: () => {
            draftModelText = "";
            setLiveTranscript("");
          },
          onToolCall: toolExecutor,
          onToolExecuted: (name) => {
            setMessages((prev) => [...prev, { id: `vt-${Date.now()}`, role: "system", text: `Tool: ${name}` }]);
          },
        }
      );

      await session.startMic((st, detail) => {
        if (st === "listening") {
          setMicOn(true);
          setCallState("listening");
        } else {
          setCallDetail(detail || "Mic error");
        }
      });
    } catch (e: any) {
      session.close();
      liveRef.current = null;
      setMicOn(false);
      setCallState("error");
      setCallDetail(e?.message || "Live call failed");
      setMessages((prev) => [...prev, { id: `ve-${Date.now()}`, role: "system", text: e?.message || "Live call failed" }]);
    }
  }, [systemPrompt, toolExecutor]);

  const stopLiveCall = useCallback(() => {
    liveRef.current?.close();
    liveRef.current = null;
    setMicOn(false);
    setCallState("idle");
    setCallDetail("");
    setLiveTranscript("");
  }, []);

  const toggleMic = useCallback(async () => {
    const s = liveRef.current;
    if (!s) return;
    if (micOn) {
      s.stopMic();
      setMicOn(false);
      setCallState("ready");
    } else {
      try {
        await s.startMic();
        setMicOn(true);
        setCallState("listening");
      } catch (e: any) {
        setCallDetail(e?.message || "Mic unavailable");
      }
    }
  }, [micOn]);

  // Listen to global open triggers from Dashboard, Orders, Customers, Layout header, etc.
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = ((ev as CustomEvent<OpenCopilotPayload>).detail || {}) as OpenCopilotPayload;
      setOpen(true);
      if (detail.mode) setMode(detail.mode);
      if (detail.prompt) {
        if (detail.autoRun && detail.mode !== "live") {
          setTimeout(() => runDeepPrompt(detail.prompt!), 60);
        } else {
          setInput(detail.prompt);
        }
      }
    };
    window.addEventListener("rx-open-admin-ai", handler);
    return () => window.removeEventListener("rx-open-admin-ai", handler);
  }, [runDeepPrompt]);

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;
    if (mode === "live" && liveRef.current) {
      liveRef.current.sendText(text);
      setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text }]);
      setInput("");
      return;
    }
    runDeepPrompt(text);
  };

  const handleApproveProposal = async (prop: PendingAiProposal) => {
    await executeApprovedProposal(store, prop);
    setProposals((prev) => prev.map((x) => (x.id === prop.id ? { ...x, status: "approved" } : x)));
  };

  const handleCancelProposal = (id: string) => {
    setProposals((prev) => prev.map((x) => (x.id === id ? { ...x, status: "cancelled" } : x)));
  };

  if (!aiEnabled) return null;

  const inLiveCall = callState === "connecting" || callState === "ready" || callState === "listening" || callState === "speaking";

  return (
    <>
      {/* Floating quick trigger (keeps active call status visible even when panel is closed) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={lang === "bn" ? "Admin AI Copilot খুলুন" : "Open Admin AI Copilot"}
          className={cn(
            "fixed bottom-[calc(4.9rem+env(safe-area-inset-bottom,0px))] right-4 z-40 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold text-white shadow-xl transition hover:scale-105 lg:bottom-5 lg:right-5",
            inLiveCall
              ? "bg-gradient-to-r from-emerald-600 to-teal-600 ring-4 ring-emerald-400/30"
              : "bg-gradient-to-r from-indigo-600 to-violet-600"
          )}
        >
          <Sparkles size={15} />
          <span>{inLiveCall ? "Live Call Active" : "Admin AI"}</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-y-0 right-0 z-[70] flex w-full flex-col border-l shadow-2xl sm:max-w-[420px]"
          style={{
            backgroundColor: isDark ? "#0f172a" : "#ffffff",
            borderColor: isDark ? "#1e293b" : "#e2e8f0",
            color: isDark ? "#f1f5f9" : "#0f172a",
          }}
        >
          {/* Header */}
          <div className={cn("flex items-center justify-between gap-2 border-b px-4 py-3", isDark ? "border-slate-800" : "border-slate-200")}>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
                <Sparkles size={17} />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">Admin AI Copilot</div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <ShieldCheck size={12} className="text-emerald-600" />
                  <span className="truncate">No-Delete · Settings Locked</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Minimize"
            >
              <X size={18} />
            </button>
          </div>

          {/* Dual-Model Mode Switch */}
          <div className={cn("grid grid-cols-2 gap-1.5 border-b p-2.5", isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-100 bg-slate-50")}>
            <button
              type="button"
              onClick={() => setMode("deep")}
              className={cn(
                "flex flex-col items-center rounded-xl px-2 py-2 text-xs font-bold transition",
                mode === "deep"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : isDark ? "text-slate-400 hover:bg-slate-800" : "text-slate-600 hover:bg-white"
              )}
            >
              <span className="inline-flex items-center gap-1"><Sparkles size={13} /> Deep Studio</span>
              <span className={cn("mt-0.5 font-mono text-[10px]", mode === "deep" ? "text-indigo-100" : "text-slate-400")}>{ADMIN_DEEP_MODEL}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("live")}
              className={cn(
                "flex flex-col items-center rounded-xl px-2 py-2 text-xs font-bold transition",
                mode === "live"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : isDark ? "text-slate-400 hover:bg-slate-800" : "text-slate-600 hover:bg-white"
              )}
            >
              <span className="inline-flex items-center gap-1"><Phone size={13} /> Live Call</span>
              <span className={cn("mt-0.5 font-mono text-[10px]", mode === "live" ? "text-emerald-100" : "text-slate-400")}>{ADMIN_LIVE_MODEL}</span>
            </button>
          </div>

          {/* Template & Context Bar */}
          {templates.length > 0 && (
            <div className={cn("flex items-center gap-2 border-b px-3 py-2 text-xs", isDark ? "border-slate-800" : "border-slate-100")}>
              <span className="shrink-0 font-semibold text-slate-500">Template:</span>
              <select
                value={tplId}
                onChange={(e) => setTplId(e.target.value)}
                className={cn(
                  "min-w-0 flex-1 rounded-lg border px-2 py-1 text-xs outline-none",
                  isDark ? "border-slate-700 bg-slate-900 text-slate-200" : "border-slate-200 bg-white text-slate-700"
                )}
              >
                <option value="">Default AI Brain</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.scope})</option>
                ))}
              </select>
            </div>
          )}

          {/* Live Call Controls */}
          {mode === "live" && (
            <div className={cn("flex items-center justify-between gap-2 border-b px-3.5 py-2.5", isDark ? "border-slate-800 bg-emerald-950/30" : "border-emerald-100 bg-emerald-50/70")}>
              <div className="min-w-0">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {callState === "idle" && "Ready to start voice call"}
                  {callState === "connecting" && "Connecting…"}
                  {callState === "listening" && "Listening (Server VAD)…"}
                  {callState === "speaking" && "AI is speaking…"}
                  {callState === "ready" && "Call connected (mic muted)"}
                  {callState === "error" && "Call error"}
                </div>
                {callDetail && <div className="truncate text-[10.5px] text-slate-500">{callDetail}</div>}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {inLiveCall ? (
                  <>
                    <button
                      type="button"
                      onClick={toggleMic}
                      className={cn("rounded-lg p-2 text-white", micOn ? "bg-emerald-600" : "bg-amber-500")}
                      title={micOn ? "Mute mic" : "Unmute mic"}
                    >
                      {micOn ? <Mic size={15} /> : <MicOff size={15} />}
                    </button>
                    <button
                      type="button"
                      onClick={stopLiveCall}
                      className="rounded-lg bg-rose-600 p-2 text-white hover:bg-rose-700"
                      title="End Call"
                    >
                      <PhoneOff size={15} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={startLiveCall}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Phone size={14} /> Start Call
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Chat & Proposals Body */}
          <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3 text-sm">
            {messages.length === 0 && !streamText && !liveTranscript && (
              <div className="space-y-2.5 pt-2">
                <div className={cn("rounded-2xl border p-3.5 text-xs leading-relaxed", isDark ? "border-slate-800 bg-slate-900 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600")}>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {currentNav ? `${lang === "bn" ? currentNav.bn : currentNav.en} — AI Ready` : "Admin AI Ready"}
                  </div>
                  <p className="mt-1">
                    ব্রাউজারের লাইভ ডেটা থেকে তাৎক্ষণিক অ্যানালাইসিস, অর্ডার ট্রায়াজ, Custom Lab রিপোর্ট ও ড্রাফট তৈরি করতে পারি (কোনো ডিলিট বা সেটিংস পরিবর্তনের অনুমতি নেই)।
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => runDeepPrompt(chip)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-left text-[11.5px] font-medium transition",
                        isDark
                          ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-500"
                          : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
                      )}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={cn("flex flex-col gap-1", m.role === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[92%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                    m.role === "user"
                      ? "bg-indigo-600 text-white"
                      : m.role === "system"
                        ? "border border-amber-200 bg-amber-50 text-[11.5px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"
                        : isDark ? "border border-slate-800 bg-slate-900 text-slate-100" : "border border-slate-200 bg-slate-50 text-slate-800"
                  )}
                >
                  {m.text}
                </div>
                {(m.model || (m.tools && m.tools.length > 0)) && (
                  <div className="flex flex-wrap items-center gap-1.5 px-1 text-[10px] text-slate-400">
                    {m.model && <span className="font-mono">{m.model}</span>}
                    {m.tools && m.tools.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-slate-800">
                        <Wrench size={9} /> {m.tools.join(", ")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}

            {(streamText || liveTranscript || busy) && (
              <div className="flex flex-col items-start gap-1">
                <div className={cn("max-w-[92%] whitespace-pre-wrap break-words rounded-2xl border px-3.5 py-2.5 text-[13px]", isDark ? "border-indigo-500/30 bg-indigo-950/30 text-slate-100" : "border-indigo-200 bg-indigo-50/70 text-slate-800")}>
                  {streamText || liveTranscript || "চিন্তা করছি ও লাইভ ডেটা দেখছি…"}
                </div>
                {liveTools.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-1 text-[10px] text-indigo-500">
                    <Wrench size={10} /> {liveTools.join(", ")}
                  </div>
                )}
              </div>
            )}

            {/* Pending Non-Delete Action Confirmation Cards */}
            {proposals.filter((p) => p.status === "pending").map((p) => (
              <div key={p.id} className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-slate-800 shadow-sm dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-slate-100">
                <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={14} />
                  <span>অ্যাপ্রুভাল দরকার</span>
                </div>
                <div className="mt-1 text-[13px] font-bold">{p.title}</div>
                <div className="mt-0.5 text-slate-600 dark:text-slate-300">{p.summary}</div>
                {p.warning && <div className="mt-1.5 rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-semibold text-rose-700">{p.warning}</div>}
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleApproveProposal(p)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Check size={14} /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCancelProposal(p.id)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}

            <div ref={endRef} />
          </div>

          {/* Input Footer */}
          <div className={cn("border-t p-3", isDark ? "border-slate-800 bg-slate-950/70" : "border-slate-200 bg-white")}>
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={mode === "live" ? "কলের মধ্যে লিখুন বা মাইকে কথা বলুন…" : "যেকোনো প্রশ্ন, অ্যানালাইসিস বা নির্দেশ লিখুন…"}
                className={cn(
                  "flex-1 resize-none rounded-xl border px-3 py-2 text-[13px] outline-none",
                  isDark ? "border-slate-700 bg-slate-900 text-slate-100 focus:border-indigo-500" : "border-slate-200 bg-slate-50 text-slate-900 focus:border-indigo-500"
                )}
              />
              {busy ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-600 text-white hover:bg-rose-700"
                  title="Stop"
                >
                  <Square size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!input.trim()}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
                  title="Send"
                >
                  <Send size={16} />
                </button>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-400">
              <span>{mode === "live" ? ADMIN_LIVE_MODEL : ADMIN_DEEP_MODEL} · Zero Delete</span>
              {messages.length > 0 && (
                <button type="button" onClick={() => setMessages([])} className="hover:text-slate-600">Clear chat</button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
