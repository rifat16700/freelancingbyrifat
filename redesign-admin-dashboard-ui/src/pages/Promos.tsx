import { useEffect, useMemo, useState } from "react";
import { Copy, Pencil, Plus, Repeat, Tag, Trash2, Wand2 } from "lucide-react";
import { useStore } from "../store";
import { Badge, Button, Card, Check2, ConfirmButton, DistrictMultiSelect, Empty, Field, HelpBox, Input, Modal, PageHeader, Progress, SearchBox, Select, Stat, Toggle, Th, Td } from "../components/ui";
import { dateFull, money } from "../lib/format";
import { cn } from "../utils/cn";
import { hasFeature } from "../lib/features";
import type { Promo } from "../types";

const PAY_METHODS = ["COD", "bKash", "Nagad", "Online Gateway", "Binance Pay"];
const REPEAT_DRAFT_KEY = "ranonex_repeat_draft";

type RepeatDraft = {
  repeatEnabled: boolean;
  repeatType: string;
  repeatValue: number;
  repeatCap: number;
  repeatDays: number;
  repeatMin: number;
  repeatFreeShip: boolean;
};

const pickRepeat = (s: {
  repeatEnabled: boolean;
  repeatType: string;
  repeatValue: number;
  repeatCap: number;
  repeatDays: number;
  repeatMin: number;
  repeatFreeShip: boolean;
}): RepeatDraft => ({
  repeatEnabled: !!s.repeatEnabled,
  repeatType: s.repeatType || "Flat",
  repeatValue: Number(s.repeatValue) || 0,
  repeatCap: Number(s.repeatCap) || 0,
  repeatDays: Number(s.repeatDays) || 30,
  repeatMin: Number(s.repeatMin) || 0,
  repeatFreeShip: !!s.repeatFreeShip,
});

const blank = (): Promo => ({
  id: "", code: "", visibility: "Public", discountType: "Flat", value: 100, minSpend: 0,
  freeDelivery: false, delReward: "none", applicableProducts: [], applicableCategories: [],
  applicableDistricts: [], applicablePayments: [], brandId: "all", active: true, note: "",
});
const describe = (p: Promo) =>
  `${p.freeDelivery ? "Free delivery" : ""}${p.freeDelivery && p.value ? " + " : ""}${p.value ? (p.discountType === "Flat" ? money(p.value) : p.value + "%") + " off" : ""}${p.cap ? ` (max ${money(p.cap)})` : ""}${p.minSpend ? ` on orders over ${money(p.minSpend)}` : ""}`;

export function Promos() {
  const { promos, orders, brands, categories, products, settings, setSettings, t, toast, brandName, log, hasPerm } = useStore();
  // Declare permissions before hooks that reference them in dependency arrays (prevents TDZ ReferenceError in production builds).
  const canCreate = hasPerm("promos", "create");
  const canEdit = hasPerm("promos", "edit");
  const canDelete = hasPerm("promos", "delete");
  const [edit, setEdit] = useState<Promo | null>(null);
  const [rep, setRep] = useState(false);
  const [prodSearch, setProdSearch] = useState("");
  const [repSaving, setRepSaving] = useState(false);
  const [repErr, setRepErr] = useState<string | null>(null);
  const [repDraft, setRepDraft] = useState<RepeatDraft>(() => {
    const base = pickRepeat(settings);
    try {
      const raw = localStorage.getItem(REPEAT_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return { ...base, ...parsed };
      }
    } catch {}
    return base;
  });

  useEffect(() => {
    let hasLocal = false;
    try { hasLocal = localStorage.getItem(REPEAT_DRAFT_KEY) !== null; } catch {}
    if (!hasLocal) setRepDraft(pickRepeat(settings));
  }, [settings.repeatEnabled, settings.repeatType, settings.repeatValue, settings.repeatCap, settings.repeatDays, settings.repeatMin, settings.repeatFreeShip]);

  useEffect(() => {
    const onUiAction = (ev: Event) => {
      const ce = ev as CustomEvent<{ actionId?: string }>;
      if (ce.detail?.actionId === "open_repeat_reward_modal" && canEdit && hasFeature("rep")) {
        ev.preventDefault();
        setRep(true);
      } else if (ce.detail?.actionId === "open_add_promo" && canCreate) {
        ev.preventDefault();
        setEdit(blank());
      }
    };
    window.addEventListener("rx-admin-ui-action", onUiAction);
    return () => window.removeEventListener("rx-admin-ui-action", onUiAction);
  }, [canEdit, canCreate]);

  const repDirty = JSON.stringify(repDraft) !== JSON.stringify(pickRepeat(settings));

  const patchRep = (p: Partial<RepeatDraft>) => {
    setRepErr(null);
    setRepDraft((prev) => {
      const next = { ...prev, ...p };
      try { localStorage.setItem(REPEAT_DRAFT_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const discardRep = () => {
    try { localStorage.removeItem(REPEAT_DRAFT_KEY); } catch {}
    setRepDraft(pickRepeat(settings));
    setRepErr(null);
    toast("Unsaved repeat-reward changes discarded");
  };

  const saveRep = async () => {
    if (!canEdit) return toast("Missing edit permission", "err");
    setRepSaving(true);
    setRepErr(null);
    try {
      const res = await setSettings(repDraft);
      if (res && res.ok) {
        try { localStorage.removeItem(REPEAT_DRAFT_KEY); } catch {}
        log("Repeat coupon config", "Promos");
        toast("Reward settings saved ✔");
        setRep(false);
      } else {
        const msg = res?.error || "Failed to save reward settings to database";
        setRepErr(msg);
        toast("Save failed: " + msg, "err");
      }
    } catch (e: any) {
      const msg = e?.message || "Network error while saving reward settings";
      setRepErr(msg);
      toast("Save failed: " + msg, "err");
    } finally {
      setRepSaving(false);
    }
  };

  const usage = useMemo(() => {
    const m = new Map<string, { uses: number; disc: number; rev: number }>();
    orders.items.forEach((o) => {
      if (!o.promoCode || o.status === "Cancelled" || o.failed) return;
      const u = m.get(o.promoCode) || { uses: 0, disc: 0, rev: 0 };
      u.uses++;
      u.disc += o.promoDiscount + o.deliveryDiscount;
      u.rev += o.grand;
      m.set(o.promoCode, u);
    });
    return m;
  }, [orders.items]);

  const tot = [...usage.values()].reduce((a, b) => ({ uses: a.uses + b.uses, disc: a.disc + b.disc, rev: a.rev + b.rev }), { uses: 0, disc: 0, rev: 0 });
  const status = (p: Promo) => (!p.active ? "Off" : p.expiry && new Date(p.expiry) < new Date() ? "Expired" : p.usageLimit && (usage.get(p.code)?.uses || 0) >= p.usageLimit ? "Used up" : "Live");

  const save = () => {
    if (!edit) return;
    const code = edit.code.trim().toUpperCase();
    if (!code) return toast("Enter a coupon code", "err");
    if (promos.items.some((p) => p.code === code && p.id !== edit.id)) return toast("This code already exists", "err");
    if (!edit.value && !edit.freeDelivery) return toast("Add a discount value or enable free delivery", "err");
    const next = { ...edit, code };
    if (edit.id) {
      if (!canEdit) return toast("Missing edit permission", "err");
      promos.update(edit.id, next);
    } else {
      if (!canCreate) return toast("Missing create permission", "err");
      promos.add({ ...next, id: "prm_" + Date.now() });
    }
    log("Promo saved", code);
    toast(`Coupon ${code} saved`);
    setEdit(null);
  };

  const toggleArr = (arr: string[] | undefined, val: string) => {
    const list = arr || [];
    return list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
  };

  return (
    <div>
      <PageHeader
        icon={<Tag size={22} />}
        title={t("Promo codes", "প্রোমো কোড")}
        desc="Discount codes that bring customers back — and what they really cost you."
        actions={
          <>
            {canEdit && hasFeature("rep") && <Button icon={<Repeat size={15} />} data-ai-action="open_repeat_reward_modal" onClick={() => setRep(true)}>Repeat-customer reward</Button>}
            {canCreate && <Button variant="primary" icon={<Plus size={16} />} data-ai-action="open_add_promo" onClick={() => setEdit(blank())}>New coupon</Button>}
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Live coupons" value={promos.items.filter((p) => status(p) === "Live").length} icon={<Tag size={20} />} />
        <Stat label="Times used" value={tot.uses} icon={<Wand2 size={20} />} tone="green" />
        <Stat label="Discount given" value={money(tot.disc)} icon={<Tag size={20} />} tone="rose" goodUp={false} />
        <Stat label="Revenue with coupons" value={money(tot.rev)} sub={`${((tot.disc / (tot.rev + tot.disc || 1)) * 100).toFixed(1)}% cost ratio`} icon={<Tag size={20} />} tone="violet" />
      </div>

      {hasFeature("rep") && (
      <Card className={cn("mb-5 flex flex-wrap items-center gap-4 p-5", repDraft.repeatEnabled ? "border-emerald-200 bg-emerald-50/50" : "")}>
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700"><Repeat /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            <span>Repeat-customer reward</span>
            {repDraft.repeatEnabled ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
            {repDirty && <Badge tone="amber">Unsaved</Badge>}
          </div>
          <p className="text-sm text-slate-600">When an order is <b>Delivered</b>, the customer’s phone number becomes their personal coupon: {repDraft.repeatType === "Flat" ? money(repDraft.repeatValue) : repDraft.repeatValue + "%"} off for {repDraft.repeatDays} days{repDraft.repeatMin ? `, min ${money(repDraft.repeatMin)}` : ""}{repDraft.repeatFreeShip ? " + free delivery" : ""}.</p>
        </div>
        <Toggle disabled={!canEdit || repSaving} checked={repDraft.repeatEnabled} onChange={(v) => patchRep({ repeatEnabled: v })} />
        {canEdit && repDirty && <Button size="sm" variant="primary" disabled={repSaving} onClick={saveRep}>{repSaving ? "Saving…" : "Save"}</Button>}
        {canEdit && <Button onClick={() => setRep(true)} icon={<Pencil size={14} />}>Configure</Button>}
      </Card>
      )}

      <HelpBox id="promos" title="Public vs Private"><p><b>Public</b> coupons are suggested to customers at checkout. <b>Private</b> coupons only work if typed exactly — perfect for influencers and Facebook lives.</p></HelpBox>

      <Card className="overflow-hidden">
        {promos.items.length === 0 ? <Empty title="No coupons yet" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead><tr><Th>Coupon</Th><Th>What customer gets</Th><Th>For</Th><Th>Usage</Th><Th>Expires</Th><Th>Status</Th><Th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {promos.items.map((p) => {
                  const u = usage.get(p.code) || { uses: 0, disc: 0, rev: 0 };
                  const st = status(p);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <Td>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg border border-dashed border-indigo-300 bg-indigo-50 px-2.5 py-1 font-mono text-sm font-bold text-indigo-700">{p.code}</span>
                          <button onClick={() => { navigator.clipboard?.writeText(p.code); toast("Copied " + p.code); }} className="text-slate-400 hover:text-indigo-600"><Copy size={14} /></button>
                        </div>
                        <div className="mt-1 text-xs text-slate-400">{p.visibility}{p.note ? ` · ${p.note}` : ""}</div>
                      </Td>
                      <Td className="max-w-[260px]">{describe(p)}</Td>
                      <Td>{brandName(p.brandId)}</Td>
                      <Td className="min-w-[150px]">
                        <div className="mb-1 flex justify-between text-xs"><span>{u.uses} uses</span><span className="text-slate-400">{p.usageLimit ? `/ ${p.usageLimit}` : "∞"}</span></div>
                        {p.usageLimit ? <Progress value={(u.uses / p.usageLimit) * 100} tone={u.uses / p.usageLimit > 0.85 ? "rose" : "indigo"} /> : <div className="text-xs text-slate-400">{money(u.rev)} revenue</div>}
                      </Td>
                      <Td>{p.expiry ? dateFull(p.expiry) : "Never"}</Td>
                      <Td><Badge tone={st === "Live" ? "green" : st === "Off" ? "slate" : "red"} dot>{st}</Badge></Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Toggle disabled={!canEdit} checked={p.active} onChange={(v) => promos.update(p.id, { active: v })} />
                          {canEdit && <Button size="sm" onClick={() => setEdit({ ...p })}><Pencil size={13} /></Button>}
                          {canDelete && <ConfirmButton onConfirm={() => { promos.remove(p.id); toast("Coupon deleted"); }}><Trash2 size={15} /></ConfirmButton>}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={!!edit} onClose={() => setEdit(null)} wide title={edit?.id ? "Edit coupon" : "New coupon"} footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save coupon</Button></>}>
        {edit && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 p-4 text-white">
              <div className="text-xs text-indigo-200">Preview</div>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <span className="rounded-lg border border-dashed border-white/50 px-3 py-1 font-mono text-lg font-bold">{edit.code || "YOURCODE"}</span>
                <span className="text-sm">{describe(edit) || "Set a discount below"}</span>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Coupon code" required><Input value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase().replace(/\s/g, "") })} placeholder="SAVE100" autoFocus /></Field>
              <Field label="Who can see it?"><Select value={edit.visibility} onChange={(e) => setEdit({ ...edit, visibility: e.target.value as Promo["visibility"] })}><option value="Public">Public — suggested at checkout</option><option value="Private">Private — must be typed</option></Select></Field>
              <Field label="Discount type"><Select value={edit.discountType} onChange={(e) => setEdit({ ...edit, discountType: e.target.value as Promo["discountType"] })}><option value="Flat">Flat amount (৳)</option><option value="Percent">Percentage (%)</option></Select></Field>
              <Field label={edit.discountType === "Flat" ? "Amount (৳)" : "Percent (%)"}><Input type="number" value={edit.value || ""} onChange={(e) => setEdit({ ...edit, value: Number(e.target.value) })} /></Field>
              {edit.discountType === "Percent" && <Field label="Maximum discount (৳)" hint="Blank = no limit"><Input type="number" value={edit.cap || ""} onChange={(e) => setEdit({ ...edit, cap: Number(e.target.value) || undefined })} /></Field>}
              <Field label="Minimum spend (৳)" hint="Delivery isn’t counted"><Input type="number" value={edit.minSpend || ""} onChange={(e) => setEdit({ ...edit, minSpend: Number(e.target.value) })} /></Field>
              <Field label="Usage limit" hint="Blank = unlimited"><Input type="number" value={edit.usageLimit || ""} onChange={(e) => setEdit({ ...edit, usageLimit: Number(e.target.value) || undefined })} /></Field>
              <Field label="Expiry date"><Input type="date" value={edit.expiry ? edit.expiry.slice(0, 10) : ""} onChange={(e) => setEdit({ ...edit, expiry: e.target.value ? new Date(e.target.value + "T23:59:00").toISOString() : undefined })} /></Field>
              <Field label="Works for"><Select value={edit.brandId} onChange={(e) => setEdit({ ...edit, brandId: e.target.value })}><option value="all">All brands</option>{brands.items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              <Field label="Internal note"><Input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="Eid campaign" /></Field>
            </div>
            <div className="space-y-2.5">
              <Toggle checked={edit.freeDelivery} onChange={(v) => setEdit({ ...edit, freeDelivery: v, delReward: v ? "free" : "none" })} label="Free delivery" hint="Customer pays no delivery charge." />
              <Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label="Active" />
            </div>

            {hasFeature("ptg") && (
            <details className="rounded-2xl border border-slate-200 p-4">
              <summary className="cursor-pointer text-sm font-semibold text-slate-700">⚙️ Advanced Targeting (Products, Categories, Districts, Payments & Delivery Cap)</summary>
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Delivery discount cap (৳)" hint="Max delivery discount when Free Delivery is enabled">
                    <Input type="number" value={edit.delDiscCap || ""} onChange={(e) => setEdit({ ...edit, delDiscCap: Number(e.target.value) || undefined })} placeholder="No limit" />
                  </Field>
                  <Field label="Allowed Payment Methods" hint="Leave all unchecked for any payment method">
                    <div className="flex flex-wrap gap-1.5">
                      {PAY_METHODS.map((pm) => {
                        const on = (edit.applicablePayments || []).includes(pm);
                        return (
                          <button
                            key={pm}
                            type="button"
                            onClick={() => setEdit({ ...edit, applicablePayments: toggleArr(edit.applicablePayments, pm) })}
                            className={cn("rounded-xl border px-2.5 py-1 text-xs font-medium", on ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-600")}
                          >
                            {pm}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                </div>

                <Field label={`Target Categories (${(edit.applicableCategories || []).length || "All"})`} hint="Leave empty to allow all categories">
                  <div className="flex flex-wrap gap-1.5">
                    {categories.items.map((c) => {
                      const on = (edit.applicableCategories || []).includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setEdit({ ...edit, applicableCategories: toggleArr(edit.applicableCategories, c.id) })}
                          className={cn("rounded-xl border px-2.5 py-1 text-xs font-medium", on ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-600")}
                        >
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </Field>

                <Field label={`Target Specific Products (${(edit.applicableProducts || []).length || "All"})`} hint="Leave empty to allow all products">
                  <SearchBox value={prodSearch} onChange={setProdSearch} placeholder="Filter products…" className="mb-2" />
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 p-1.5">
                    {products.items.filter((p) => p.name.toLowerCase().includes(prodSearch.toLowerCase())).map((p) => {
                      const on = (edit.applicableProducts || []).includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setEdit({ ...edit, applicableProducts: toggleArr(edit.applicableProducts, p.id) })}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
                        >
                          <Check2 on={on} />
                          <span className="truncate font-medium">{p.name}</span>
                          <span className="ml-auto text-slate-400">{p.sku}</span>
                        </button>
                      );
                    })}
                  </div>
                </Field>

                <Field label={`Target Districts (${(edit.applicableDistricts || []).length || "All"})`} hint="Leave empty to allow all districts">
                  <DistrictMultiSelect
                    selected={edit.applicableDistricts || []}
                    onChange={(next) => setEdit({ ...edit, applicableDistricts: next })}
                    placeholder="Select from all 64 districts…"
                  />
                </Field>
              </div>
            </details>
            )}
          </div>
        )}
      </Modal>

      {hasFeature("rep") && (
      <Modal
        open={rep}
        onClose={() => setRep(false)}
        title="Repeat-customer reward"
        sub="Reward people who received their order — automatically."
        footer={
          <>
            {repDirty && <Button onClick={discardRep} disabled={repSaving}>Discard</Button>}
            <Button onClick={() => setRep(false)} disabled={repSaving}>Close</Button>
            <Button variant="primary" onClick={saveRep} disabled={repSaving || !canEdit || !repDirty}>
              {repSaving ? "Saving…" : "Save changes"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {repErr && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">{repErr}</div>}
          {repDirty && <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-800">Changes are saved locally. Click <b>Save changes</b> to update the database.</div>}
          <Toggle disabled={repSaving} checked={repDraft.repeatEnabled} onChange={(v) => patchRep({ repeatEnabled: v })} label="Enabled" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Discount type"><Select value={repDraft.repeatType} onChange={(e) => patchRep({ repeatType: e.target.value })}><option value="Flat">Flat (৳)</option><option value="Percent">Percentage (%)</option></Select></Field>
            <Field label="Value"><Input type="number" value={repDraft.repeatValue === 0 ? "" : repDraft.repeatValue} placeholder="0" onChange={(e) => patchRep({ repeatValue: Number(e.target.value) || 0 })} /></Field>
            <Field label="Max discount (৳)" hint="0 = unlimited"><Input type="number" value={repDraft.repeatCap === 0 ? "" : repDraft.repeatCap} placeholder="0" onChange={(e) => patchRep({ repeatCap: Number(e.target.value) || 0 })} /></Field>
            <Field label="Valid for (days after delivery)"><Input type="number" value={repDraft.repeatDays === 0 ? "" : repDraft.repeatDays} placeholder="30" onChange={(e) => patchRep({ repeatDays: Number(e.target.value) || 0 })} /></Field>
            <Field label="Minimum cart (৳)"><Input type="number" value={repDraft.repeatMin === 0 ? "" : repDraft.repeatMin} placeholder="0" onChange={(e) => patchRep({ repeatMin: Number(e.target.value) || 0 })} /></Field>
          </div>
          <Toggle disabled={repSaving} checked={repDraft.repeatFreeShip} onChange={(v) => patchRep({ repeatFreeShip: v })} label="Also give free delivery" />
        </div>
      </Modal>
      )}
    </div>
  );
}
