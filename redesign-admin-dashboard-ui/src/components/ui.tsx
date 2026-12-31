import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Check, ChevronLeft, ChevronRight, Code2, HelpCircle, Inbox, Lightbulb, Search, Upload, X, ChevronDown } from "lucide-react";
import { cn } from "../utils/cn";
import { getImgThumb, uploadImageFile } from "../lib/api";
import { BD_DIVISIONS_64 } from "../data/geo";
import type { Product, Status, PayStatus } from "../types";

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cn("min-w-0 rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,.05),0_10px_28px_-14px_rgba(15,23,42,.12)]", onClick && "cursor-pointer transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-14px_rgba(15,23,42,.22)]", className)}>
      {children}
    </div>
  );
}
export function CardHead({ title, sub, right, className }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-2.5 px-4 pt-4 pb-3 sm:gap-3 sm:px-5", className)}>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-bold tracking-tight text-slate-900 leading-tight">{title}</h3>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

type BtnProps = { variant?: "primary" | "secondary" | "ghost" | "danger" | "soft"; size?: "sm" | "md" | "lg"; icon?: ReactNode; children?: ReactNode; className?: string; onClick?: (e: React.MouseEvent) => void; disabled?: boolean; type?: "button" | "submit"; title?: string };
export function Button({ variant = "secondary", size = "md", icon, children, className, ...rest }: BtnProps) {
  const v = {
    primary: "bg-gradient-to-b from-indigo-500 to-indigo-600 text-white hover:from-indigo-600 hover:to-indigo-700 shadow-md shadow-indigo-600/25",
    secondary: "bg-white text-slate-700 border border-slate-200 shadow-sm hover:border-slate-300 hover:bg-slate-50",
    ghost: "text-slate-600 hover:bg-slate-100",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    soft: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
  }[variant];
  const s = { sm: "h-10 px-3 text-xs gap-1.5 sm:h-8 sm:px-2.5", md: "h-11 px-4 text-sm gap-2 sm:h-9 sm:px-3.5", lg: "h-12 px-5 text-sm gap-2 sm:h-11" }[size];
  return (
    <button type="button" {...rest} className={cn("inline-flex items-center justify-center rounded-xl font-medium transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap touch-manipulation", v, s, className)}>
      {icon}
      {children}
    </button>
  );
}
export function ConfirmButton({ onConfirm, children, className, label = "Sure?" }: { onConfirm: () => void; children: ReactNode; className?: string; label?: string }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => setAsk(false), 3000);
    return () => clearTimeout(t);
  }, [ask]);
  return ask ? (
    <button onClick={(e) => { e.stopPropagation(); onConfirm(); setAsk(false); }} className="h-8 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white animate-pulse">{label}</button>
  ) : (
    <button onClick={(e) => { e.stopPropagation(); setAsk(true); }} className={cn("grid h-10 w-10 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 touch-manipulation sm:h-8 sm:w-8", className)} title="Delete">{children}</button>
  );
}

const TONES: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200", green: "bg-emerald-50 text-emerald-700 ring-emerald-200", red: "bg-rose-50 text-rose-700 ring-rose-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200", blue: "bg-sky-50 text-sky-700 ring-sky-200", indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200", pink: "bg-pink-50 text-pink-700 ring-pink-200",
};
export function Badge({ tone = "slate", children, dot, className }: { tone?: keyof typeof TONES; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ring-transparent shadow-sm", TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
export const STATUS_TONE: Record<Status, string> = { Pending: "amber", Confirmed: "blue", Processing: "violet", Shipped: "indigo", Delivered: "green", Cancelled: "red" };
export const STATUS_HEX: Record<string, string> = { Pending: "#f59e0b", Confirmed: "#0ea5e9", Processing: "#8b5cf6", Shipped: "#6366f1", Delivered: "#10b981", Cancelled: "#f43f5e" };
export const StatusBadge = ({ s }: { s: Status }) => <Badge tone={STATUS_TONE[s] || "slate"} dot>{s}</Badge>;
export const PayBadge = ({ s }: { s: PayStatus }) => <Badge tone={s === "Paid" ? "green" : s === "Advance Paid" ? "blue" : "slate"}>{s}</Badge>;

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const sw = (
    <button
      type="button"
      role="switch"
      disabled={disabled}
      aria-checked={checked}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={cn("relative h-7 w-12 shrink-0 touch-manipulation rounded-full transition disabled:opacity-50 sm:h-6 sm:w-11", checked ? "bg-emerald-500" : "bg-slate-300")}
    >
      <span className={cn("absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition sm:h-5 sm:w-5", checked && "translate-x-[22px] sm:translate-x-5")} />
    </button>
  );
  if (!label) return sw;
  return (
    <div
      onClick={() => !disabled && onChange(!checked)}
      className={cn(
        "flex items-center justify-between gap-4 rounded-xl border px-3.5 py-3 transition",
        disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer",
        checked
          ? "border-emerald-200/80 bg-emerald-50/35 hover:border-emerald-300"
          : "border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50"
      )}
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-800">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <span className={cn("text-[11px] font-semibold uppercase tracking-wide", checked ? "text-emerald-700" : "text-slate-400")}>
          {checked ? "ON" : "OFF"}
        </span>
        {sw}
      </div>
    </div>
  );
}

const inputCls = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 sm:py-2 sm:text-sm";
export function Field({ label, hint, children, required, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-slate-700">{label}{required && <span className="text-rose-500"> *</span>}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn(inputCls, className)} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(inputCls, "pr-8", className)}>{children}</select>;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cn(inputCls, "min-h-[84px]", className)} />;
export function SearchBox({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder || "Search…"} className={cn(inputCls, "pl-9 pr-8")} />
      {value && <button onClick={() => onChange("")} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-400 hover:bg-slate-100 sm:p-1" aria-label="Clear search"><X size={14} /></button>}
    </div>
  );
}

function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [locked]);
}

function getSheetColors(): { bg: string; fg: string } {
  const isDark = typeof document !== "undefined" && document.documentElement.getAttribute("data-admin-theme") === "dark";
  return isDark ? { bg: "#0f172a", fg: "#f1f5f9" } : { bg: "#ffffff", fg: "#0f172a" };
}

class PopupErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Popup render error:", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <div className="font-bold">পপআপ লোড করতে সমস্যা হয়েছে</div>
          <div className="mt-1 break-all font-mono text-xs">{this.state.error.message}</div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function Modal({ open, onClose, title, sub, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  useScrollLock(open);
  if (!open) return null;
  const colors = getSheetColors();
  return (
    <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, left: 0, zIndex: 99990 }}>
      <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 1, backgroundColor: "rgba(15, 23, 42, 0.58)" }} onClick={onClose} />
      <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, zIndex: 2, width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: colors.bg, color: colors.fg, opacity: 1, visibility: "visible" }} className={cn("left-0 bg-white shadow-2xl sm:left-auto", wide ? "sm:max-w-3xl" : "sm:max-w-[560px]")}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900 sm:text-lg">{title}</h2>
            {sub && <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{sub}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="shrink-0 rounded-xl p-2.5 text-slate-400 hover:bg-slate-100 sm:p-2"><X size={18} /></button>
        </div>
        <div style={{ minHeight: 0 }} className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <PopupErrorBoundary>{children}</PopupErrorBoundary>
        </div>
        {footer && <div className="pb-safe flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 max-sm:[&>*]:flex-1 sm:px-6 sm:py-3.5">{footer}</div>}
      </div>
    </div>
  );
}
export function Drawer({ open, onClose, title, sub, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  useScrollLock(open);
  if (!open) return null;
  const colors = getSheetColors();
  return (
    <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, left: 0, zIndex: 99990 }}>
      <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 1, backgroundColor: "rgba(15, 23, 42, 0.58)" }} onClick={onClose} />
      <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, zIndex: 2, width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: colors.bg, color: colors.fg, opacity: 1, visibility: "visible" }} className="left-0 bg-white shadow-2xl sm:left-auto sm:max-w-[560px]">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900 sm:text-lg">{title}</h2>
            {sub && <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{sub}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="shrink-0 rounded-xl p-2.5 text-slate-400 hover:bg-slate-100 sm:p-2"><X size={18} /></button>
        </div>
        <div style={{ minHeight: 0 }} className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <PopupErrorBoundary>{children}</PopupErrorBoundary>
        </div>
        {footer && <div className="pb-safe flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 max-sm:[&>*]:flex-1 sm:px-6 sm:py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function PageHeader({ title, desc, actions, icon }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        {icon && <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/25 sm:h-11 sm:w-11">{icon}</div>}
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
          {desc && <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{desc}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-1">{actions}</div>}
    </div>
  );
}
export function HelpBox({ title = "How this works", children, id }: { title?: string; children: ReactNode; id: string }) {
  const [open, setOpen] = useState(() => localStorage.getItem("help_" + id) !== "0");
  return (
    <div className="mb-5 rounded-2xl border border-amber-200/70 bg-gradient-to-r from-amber-50 to-orange-50/40 px-4 py-3">
      <button className="flex w-full items-center justify-between text-left" onClick={() => { localStorage.setItem("help_" + id, open ? "0" : "1"); setOpen(!open); }}>
        <span className="flex items-center gap-2 text-sm font-semibold text-amber-900"><Lightbulb size={16} /> {title}</span>
        <ChevronDown size={16} className={cn("text-amber-700 transition", open && "rotate-180")} />
      </button>
      {open && <div className="mt-2 space-y-1 text-sm leading-relaxed text-amber-900/80">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, icon, delta, tone = "indigo", goodUp = true }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; delta?: number; tone?: string; goodUp?: boolean }) {
  const tones: Record<string, string> = { indigo: "bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-lg shadow-indigo-600/30", green: "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-lg shadow-emerald-600/30", amber: "bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30", rose: "bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-lg shadow-rose-600/30", sky: "bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-lg shadow-sky-600/30", violet: "bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-lg shadow-purple-600/30" };
  const good = delta === undefined ? true : goodUp ? delta >= 0 : delta <= 0;
  return (
    <Card className="p-3.5 sm:p-4">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-500">{label}</div>
          <div className="mt-1.5 break-words text-xl font-extrabold tabular-nums tracking-tight text-slate-900 sm:text-2xl">{value}</div>
        </div>
        {icon && <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-2xl sm:h-11 sm:w-11", tones[tone])}>{icon}</div>}
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        {delta !== undefined && isFinite(delta) && (
          <span className={cn("rounded-full px-1.5 py-0.5 font-semibold", good ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
            {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%
          </span>
        )}
        {sub && <span className="text-slate-500">{sub}</span>}
      </div>
    </Card>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn("flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/70 bg-slate-100 p-1 shadow-inner [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={cn("flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition touch-manipulation sm:min-h-0 sm:py-1.5", value === t.id ? "bg-white font-semibold text-indigo-700 shadow" : "text-slate-500 hover:text-slate-800")}>
          {t.label}
          {t.count !== undefined && <span className={cn("rounded-full px-1.5 text-[11px]", value === t.id ? "bg-indigo-100 text-indigo-700" : "bg-slate-200 text-slate-600")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} className={cn("inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition touch-manipulation sm:min-h-0 sm:py-1", value === o.id ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ title = "Nothing here yet", sub, action }: { title?: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="px-4 py-5 sm:px-6 sm:py-7">
      <div className="grid place-items-center rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center sm:py-12">
      <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-lg shadow-indigo-600/25"><Inbox size={26} /></div>
      <div className="font-bold text-slate-800">{title}</div>
      {sub && <div className="mt-1 max-w-sm text-sm text-slate-500">{sub}</div>}
      {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

export function usePaged<T>(items: T[], size = 10) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(page, pages - 1);
  return { rows: items.slice(p * size, p * size + size), page: p, pages, setPage, total: items.length, size };
}
export function Pager({ page, pages, setPage, total, size }: { page: number; pages: number; setPage: (n: number) => void; total: number; size: number }) {
  if (total <= size) return <div className="px-5 py-3 text-xs text-slate-500">{total} items</div>;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
      <span>Showing {page * size + 1}–{Math.min(total, page * size + size)} of {total}</span>
      <div className="flex items-center gap-1">
        <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50 disabled:opacity-40 sm:p-1.5" aria-label="Previous page"><ChevronLeft size={14} /></button>
        <span className="px-2 font-medium text-slate-700">{page + 1} / {pages}</span>
        <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50 disabled:opacity-40 sm:p-1.5" aria-label="Next page"><ChevronRight size={14} /></button>
      </div>
    </div>
  );
}

export function Thumb({ p, size = 44 }: { p: Pick<Product, "hue" | "emoji"> & { galleryImages?: string[]; imageUrl?: string }; size?: number }) {
  const rawImg = p.galleryImages?.[0] || p.imageUrl;
  const img = rawImg ? getImgThumb(rawImg) : "";
  if (img) {
    return (
      <img
        src={img}
        alt=""
        className="shrink-0 rounded-xl border border-slate-200/70 object-cover shadow-sm"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div className="grid shrink-0 place-items-center rounded-xl text-white" style={{ width: size, height: size, fontSize: size * 0.5, background: `linear-gradient(135deg, hsl(${p.hue || 10} 80% 62%), hsl(${((p.hue || 10) + 40) % 360} 75% 45%))` }}>
      {p.emoji || "🛍️"}
    </div>
  );
}

export function IconView({ icon, size = 24, className }: { icon?: string; size?: number; className?: string }) {
  const v = (icon || "").trim();
  if (v.startsWith("<svg")) {
    return (
      <span
        className={cn("inline-flex items-center justify-center [&>svg]:h-full [&>svg]:w-full", className)}
        style={{ width: size, height: size }}
        dangerouslySetInnerHTML={{ __html: v }}
      />
    );
  }
  if (/^(https?:\/\/|data:image\/|\/)/i.test(v)) {
    return (
      <img
        src={v}
        alt=""
        className={cn("rounded-lg object-contain", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return <span className={className}>{v || "🛍️"}</span>;
}

export function MediaPicker({
  value,
  onChange,
  allowSvg,
  placeholder,
  className,
  onUploadFile,
}: {
  value: string;
  onChange: (v: string) => void;
  allowSvg?: boolean;
  placeholder?: string;
  className?: string;
  onUploadFile?: (f: File) => Promise<string>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [svgOpen, setSvgOpen] = useState(false);
  const isSvg = (value || "").trim().startsWith("<svg");

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true);
    setErr("");
    try {
      const url = onUploadFile ? await onUploadFile(f) : await uploadImageFile(f);
      if (url) onChange(url);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Upload failed");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-lg">
          <IconView icon={value} size={26} />
        </div>
        <Input
          value={isSvg ? "<svg>…</svg>" : value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || (allowSvg ? "Emoji, image URL, or upload…" : "Paste image URL or upload…")}
          className="flex-1"
        />
        <input ref={fileRef} type="file" accept="image/*,.svg" className="hidden" onChange={handleFile} />
        <Button size="sm" icon={<Upload size={14} />} disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? "…" : "Upload"}
        </Button>
        {allowSvg && (
          <Button size="sm" variant={svgOpen || isSvg ? "soft" : "secondary"} icon={<Code2 size={14} />} onClick={() => setSvgOpen((s) => !s)}>
            SVG
          </Button>
        )}
        {value && (
          <button type="button" onClick={() => onChange("")} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600" title="Clear">
            <X size={15} />
          </button>
        )}
      </div>
      {allowSvg && (svgOpen || isSvg) && (
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          className="font-mono text-xs"
          placeholder="Paste raw <svg viewBox='...'>...</svg> code here"
        />
      )}
      {err && <p className="text-xs font-medium text-rose-600">{err}</p>}
    </div>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const safe = name || "Admin";
  const h = [...safe].reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
  return (
    <div className="grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-sm ring-2 ring-slate-100" style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${h} 55% 48%)` }}>
      {safe.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
    </div>
  );
}
export function Progress({ value, tone = "indigo" }: { value: number; tone?: string }) {
  const c: Record<string, string> = { indigo: "from-indigo-400 to-indigo-600", green: "from-emerald-400 to-emerald-600", amber: "from-amber-400 to-orange-500", rose: "from-rose-400 to-rose-600" };
  return <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 shadow-inner"><div className={cn("h-full rounded-full bg-gradient-to-r transition-all duration-500", c[tone] || c.indigo)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}
export function Tip({ text }: { text: string }) {
  return (
    <span className="group/tip relative inline-flex rounded-full outline-none" tabIndex={0} aria-label={text}>
      <HelpCircle size={14} className="cursor-help text-slate-400 transition hover:text-indigo-500" />
      <span className="pointer-events-none absolute left-1/2 top-5 z-30 hidden w-56 max-w-[72vw] -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-normal leading-snug text-white shadow-2xl group-hover/tip:block group-focus-within/tip:block">
        <span className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-slate-900" />
        {text}
      </span>
    </span>
  );
}
export function Check2({ on }: { on: boolean }) {
  return <span className={cn("grid h-5 w-5 place-items-center rounded-md border", on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white")}>{on && <Check size={13} />}</span>;
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn("whitespace-nowrap border-b border-slate-200 bg-slate-100/80 px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 sm:px-5", className)}>{children}</th>;
}
export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-3 py-3 align-middle text-[13px] tabular-nums text-slate-700 sm:px-5 sm:text-sm", className)}>{children}</td>;
}

export function DistrictMultiSelect({
  selected,
  onChange,
  disabledItems,
  disabledHint = "already used",
  placeholder = "Select districts (64 districts)",
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  disabledItems?: Set<string>;
  disabledHint?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const ql = q.trim().toLowerCase();
  const toggleDist = (d: string) => {
    if (selected.includes(d)) onChange(selected.filter((x) => x !== d));
    else onChange([...selected, d]);
  };
  const toggleDivision = (dists: string[]) => {
    const avail = dists.filter((d) => !disabledItems?.has(d) || selected.includes(d));
    if (!avail.length) return;
    const allSelected = avail.every((d) => selected.includes(d));
    if (allSelected) {
      onChange(selected.filter((d) => !avail.includes(d)));
    } else {
      const merged = new Set([...selected, ...avail]);
      onChange(Array.from(merged));
    }
  };

  const filteredDivisions = Object.entries(BD_DIVISIONS_64)
    .map(([div, dists]) => {
      const matched = ql ? dists.filter((d) => d.toLowerCase().includes(ql) || div.toLowerCase().includes(ql)) : dists;
      return [div, matched] as const;
    })
    .filter(([, dists]) => dists.length > 0);

  return (
    <div ref={boxRef} className="relative space-y-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex h-10 flex-1 items-center justify-between rounded-xl border border-slate-200 bg-white px-3 text-left text-sm text-slate-700 transition hover:border-slate-300 focus:border-indigo-400"
        >
          <span className={cn("truncate", !selected.length && "text-slate-400")}>
            {selected.length ? `${selected.length} of 64 districts selected` : placeholder}
          </span>
          <ChevronDown size={15} className={cn("shrink-0 text-slate-400 transition-transform", open && "rotate-180")} />
        </button>
        {selected.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => onChange([])}>
            Clear all
          </Button>
        )}
      </div>

      {selected.length > 0 && (
        <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
          {selected.map((d) => (
            <span
              key={d}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
            >
              {d}
              <button
                type="button"
                onClick={() => toggleDist(d)}
                className="text-indigo-400 hover:text-indigo-800"
                title={`Remove ${d}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl">
          <div className="relative mb-2">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search 64 districts or division…"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white"
              autoFocus
            />
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {filteredDivisions.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">No districts match "{q}"</div>
            ) : (
              filteredDivisions.map(([div, dists]) => {
                const avail = dists.filter((d) => !disabledItems?.has(d) || selected.includes(d));
                const allDivOn = avail.length > 0 && avail.every((d) => selected.includes(d));
                return (
                  <div key={div} className="rounded-xl border border-slate-100 bg-slate-50/50 p-2">
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        {div} ({dists.length})
                      </span>
                      {avail.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleDivision(dists)}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          {allDivOn ? "Unselect all" : "Select all"}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                      {dists.map((d) => {
                        const on = selected.includes(d);
                        const dis = Boolean(disabledItems?.has(d) && !on);
                        return (
                          <button
                            key={d}
                            type="button"
                            disabled={dis}
                            onClick={() => toggleDist(d)}
                            title={dis ? `${d} (${disabledHint})` : d}
                            className={cn(
                              "flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs transition",
                              on
                                ? "border-indigo-600 bg-indigo-50 font-medium text-indigo-700"
                                : dis
                                  ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                            )}
                          >
                            <span
                              className={cn(
                                "grid h-3.5 w-3.5 shrink-0 place-items-center rounded border",
                                on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white"
                              )}
                            >
                              {on && <Check size={10} />}
                            </span>
                            <span className="truncate">{d}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
