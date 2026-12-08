import { useEffect, useRef, useState } from "react";
import { Building2, Check, Copy, CreditCard, ImagePlus, Plus, Trash2, Upload, Wallet, X } from "lucide-react";
import { Button, Field, Input, Toggle } from "./ui";
import { uploadImageFile } from "../lib/api";
import { cn } from "../utils/cn";
import type { CustomPayDetailRow, CustomPaymentMethod, CustomPayVerifyField } from "../types";

interface Props {
  open: boolean;
  initial: CustomPaymentMethod | null;
  imgbbKey: string;
  onClose: () => void;
  onSave: (m: CustomPaymentMethod) => void;
}

const uid = (p: string) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

const makeDefaultMethod = (): CustomPaymentMethod => ({
  id: uid("cpm"),
  name: "",
  subtitle: "Send payment & submit verification proof",
  photoUrl: "",
  active: true,
  details: [
    { id: uid("dt"), header: "Account Number", value: "", copyable: true },
  ],
  verifyFields: [
    { id: uid("vf"), label: "Transaction ID", placeholder: "Enter TrxID / Reference", required: true },
    { id: uid("vf"), label: "Sender Number / Name", placeholder: "Your sending account or name", required: true },
  ],
  screenshotEnabled: true,
  screenshotRequired: false,
});

export function CustomPaymentModal({ open, initial, imgbbKey, onClose, onSave }: Props) {
  const [form, setForm] = useState<CustomPaymentMethod>(makeDefaultMethod);
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setErr("");
    setUploading(false);
    if (initial) {
      setForm({
        ...initial,
        details: (initial.details || []).map((d) => ({ ...d })),
        verifyFields: (initial.verifyFields || []).map((v) => ({ ...v })),
      });
    } else {
      setForm(makeDefaultMethod());
    }
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr("");
    try {
      const url = await uploadImageFile(file, {
        provider: imgbbKey.trim() ? "imgbb" : "R2",
        imgbbKey: imgbbKey.trim(),
      });
      if (url) setForm((f) => ({ ...f, photoUrl: url }));
    } catch (ex: any) {
      setErr(ex?.message || "Photo upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const addDetail = (header = "", value = "") =>
    setForm((f) => ({
      ...f,
      details: [...f.details, { id: uid("dt"), header, value, copyable: true }],
    }));

  const updateDetail = (id: string, patch: Partial<CustomPayDetailRow>) =>
    setForm((f) => ({
      ...f,
      details: f.details.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));

  const removeDetail = (id: string) =>
    setForm((f) => ({ ...f, details: f.details.filter((r) => r.id !== id) }));

  const applyBankPreset = () => {
    setForm((f) => ({
      ...f,
      name: f.name || "Bank Transfer",
      subtitle: f.subtitle || "Deposit / transfer to our bank account & upload slip",
      details: [
        { id: uid("dt"), header: "Bank Name", value: "", copyable: false },
        { id: uid("dt"), header: "Account Name", value: "", copyable: true },
        { id: uid("dt"), header: "Account Number", value: "", copyable: true },
        { id: uid("dt"), header: "Branch / Routing", value: "", copyable: true },
      ],
    }));
  };

  const applyWalletPreset = () => {
    setForm((f) => ({
      ...f,
      details: [
        { id: uid("dt"), header: "Account Number", value: "", copyable: true },
        { id: uid("dt"), header: "Account Type", value: "Personal (Send Money)", copyable: false },
      ],
    }));
  };

  const addVerifyField = (label = "", placeholder = "", required = true) =>
    setForm((f) => ({
      ...f,
      verifyFields: [...f.verifyFields, { id: uid("vf"), label, placeholder, required }],
    }));

  const updateVerifyField = (id: string, patch: Partial<CustomPayVerifyField>) =>
    setForm((f) => ({
      ...f,
      verifyFields: f.verifyFields.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));

  const removeVerifyField = (id: string) =>
    setForm((f) => ({ ...f, verifyFields: f.verifyFields.filter((r) => r.id !== id) }));

  const handleSave = () => {
    const cleanName = form.name.trim();
    if (!cleanName) {
      setErr("Please enter a payment method name");
      return;
    }
    const cleanDetails = form.details
      .map((d) => ({ ...d, header: d.header.trim(), value: d.value.trim() }))
      .filter((d) => d.header || d.value);
    const cleanVerify = form.verifyFields
      .map((v) => ({ ...v, label: v.label.trim(), placeholder: (v.placeholder || "").trim() }))
      .filter((v) => v.label);

    onSave({
      ...form,
      name: cleanName,
      subtitle: form.subtitle.trim(),
      photoUrl: form.photoUrl.trim(),
      details: cleanDetails,
      verifyFields: cleanVerify,
      screenshotRequired: form.screenshotEnabled ? form.screenshotRequired : false,
    });
  };

  const previewCopy = (id: string, text: string) => {
    try { navigator.clipboard?.writeText(text); } catch {}
    setCopiedId(id);
    setTimeout(() => setCopiedId(""), 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-slate-900/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[94dvh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:max-h-[93dvh] sm:max-w-5xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">
              {initial?.name ? `Edit: ${initial.name}` : "Add Custom Payment Method"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Configure flexible payment details, customer verification fields, and optional ImgBB screenshot proof with live checkout preview.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>

        {/* Body Split Pane */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {err && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {err}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* LEFT: Configuration Editor */}
            <div className="space-y-5 lg:col-span-7">
              {/* 1. Gateway Info & Photo */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">1. Gateway Info & Photo</div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Method Name" required>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. Islami Bank / Rocket"
                    />
                  </Field>
                  <Field label="Short Subtitle">
                    <Input
                      value={form.subtitle}
                      onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                      placeholder="e.g. Send money & submit TrxID"
                    />
                  </Field>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[13px] font-medium text-slate-700">Gateway Logo / Photo (ImgBB)</span>
                    {!imgbbKey.trim() && (
                      <span className="text-[11px] text-amber-600">Add ImgBB key below to host on ImgBB</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      {form.photoUrl ? (
                        <img src={form.photoUrl} alt="Gateway" className="h-full w-full object-cover" />
                      ) : (
                        <CreditCard size={20} className="text-slate-400" />
                      )}
                    </div>
                    <Input
                      value={form.photoUrl}
                      onChange={(e) => setForm((f) => ({ ...f, photoUrl: e.target.value }))}
                      placeholder="Paste ImgBB URL or upload image…"
                      className="flex-1 min-w-[180px]"
                    />
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                    <Button size="sm" variant="secondary" icon={<Upload size={14} />} disabled={uploading} onClick={() => fileRef.current?.click()}>
                      {uploading ? "Uploading…" : "Upload Photo"}
                    </Button>
                    {form.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, photoUrl: "" }))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                        title="Remove photo"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <Toggle
                  checked={form.active}
                  onChange={(v) => setForm((f) => ({ ...f, active: v }))}
                  label="Active on checkout"
                  hint="Turn off to temporarily hide this method from customers."
                />
              </div>

              {/* 2. Payment Details (Header + Value pairs) */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">2. Payment Details (Where customer sends money)</div>
                    <div className="text-[11px] text-slate-400">Add one or multiple rows — e.g. Bank Name, Account Number, Branch, Routing, etc.</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="secondary" icon={<Building2 size={13} />} onClick={applyBankPreset}>Bank preset</Button>
                    <Button size="sm" variant="secondary" icon={<Wallet size={13} />} onClick={applyWalletPreset}>Wallet preset</Button>
                    <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => addDetail("", "")}>Add detail</Button>
                  </div>
                </div>

                <div className="space-y-2">
                  {form.details.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400">
                      No payment details added yet. Click <b>Add detail</b> or choose a preset above.
                    </div>
                  )}
                  {form.details.map((row) => (
                    <div key={row.id} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 sm:grid-cols-12 sm:items-center">
                      <Input
                        value={row.header}
                        onChange={(e) => updateDetail(row.id, { header: e.target.value })}
                        placeholder="Header (e.g. Account No)"
                        className="h-9 text-xs sm:col-span-4"
                      />
                      <Input
                        value={row.value}
                        onChange={(e) => updateDetail(row.id, { value: e.target.value })}
                        placeholder="Value (e.g. 20501234567)"
                        className="h-9 text-xs sm:col-span-6"
                      />
                      <div className="flex items-center justify-end gap-1 sm:col-span-2">
                        <button
                          type="button"
                          onClick={() => updateDetail(row.id, { copyable: row.copyable === false })}
                          title={row.copyable !== false ? "Copy button enabled" : "Copy button disabled"}
                          className={cn(
                            "rounded-lg border px-2 py-1.5 text-[11px] font-medium transition",
                            row.copyable !== false
                              ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                              : "border-slate-200 bg-white text-slate-400"
                          )}
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDetail(row.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove row"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Customer Verification Fields */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">3. Customer Verification Fields</div>
                    <div className="text-[11px] text-slate-400">Choose what proof fields customers fill in at checkout (TrxID, Sender Name, Reference, etc.).</div>
                  </div>
                  <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => addVerifyField("", "", true)}>
                    Add verify field
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => addVerifyField("Transaction ID", "Enter TrxID / Ref", true)} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700">+ TrxID</button>
                  <button type="button" onClick={() => addVerifyField("Sender Name", "Account holder name", true)} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700">+ Sender Name</button>
                  <button type="button" onClick={() => addVerifyField("Sender Account / Phone", "Number or A/C sent from", true)} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700">+ Sender Number</button>
                  <button type="button" onClick={() => addVerifyField("Branch / Note", "Optional note or branch name", false)} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700">+ Note / Branch</button>
                </div>

                <div className="space-y-2">
                  {form.verifyFields.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400">
                      No text verification fields. Add fields above or rely on screenshot proof below.
                    </div>
                  )}
                  {form.verifyFields.map((vf) => (
                    <div key={vf.id} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 sm:grid-cols-12 sm:items-center">
                      <Input
                        value={vf.label}
                        onChange={(e) => updateVerifyField(vf.id, { label: e.target.value })}
                        placeholder="Field Label (e.g. Sender Name)"
                        className="h-9 text-xs sm:col-span-5"
                      />
                      <Input
                        value={vf.placeholder || ""}
                        onChange={(e) => updateVerifyField(vf.id, { placeholder: e.target.value })}
                        placeholder="Input placeholder…"
                        className="h-9 text-xs sm:col-span-4"
                      />
                      <div className="flex items-center justify-end gap-1 sm:col-span-3">
                        <button
                          type="button"
                          onClick={() => updateVerifyField(vf.id, { required: !vf.required })}
                          className={cn(
                            "rounded-lg border px-2 py-1.5 text-[11px] font-medium transition",
                            vf.required
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-slate-200 bg-white text-slate-500"
                          )}
                        >
                          {vf.required ? "Required" : "Optional"}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeVerifyField(vf.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove field"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. Screenshot Proof (ImgBB) */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">4. Payment Screenshot Proof (ImgBB)</div>
                <Toggle
                  checked={form.screenshotEnabled}
                  onChange={(v) => setForm((f) => ({ ...f, screenshotEnabled: v, screenshotRequired: v ? f.screenshotRequired : false }))}
                  label="Allow payment screenshot upload"
                  hint="Customer uploads screenshot directly to ImgBB and the image URL is saved with the order."
                />
                {form.screenshotEnabled && (
                  <Toggle
                    checked={form.screenshotRequired}
                    onChange={(v) => setForm((f) => ({ ...f, screenshotRequired: v }))}
                    label="Make screenshot mandatory"
                    hint="Off = Optional (customer can submit even without a screenshot)."
                  />
                )}
              </div>
            </div>

            {/* RIGHT: Live Checkout Preview */}
            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-0 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Live Checkout Preview</span>
                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">Customer View</span>
                </div>

                {/* Mock Checkout Sub-Card */}
                <div className="overflow-hidden rounded-2xl border-2 border-indigo-500/80 bg-white shadow-sm">
                  {/* Sub-card header */}
                  <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
                    <div className="h-4 w-4 rounded-full border-4 border-indigo-600 bg-white shrink-0" />
                    <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {form.photoUrl ? (
                        <img src={form.photoUrl} alt="Logo" className="h-full w-full object-cover" />
                      ) : (
                        <CreditCard size={17} className="text-indigo-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-900">{form.name.trim() || "Custom Payment Method"}</div>
                      <div className="truncate text-[11px] text-slate-500">{form.subtitle.trim() || "Send payment & submit verification"}</div>
                    </div>
                  </div>

                  {/* Sub-card body */}
                  <div className="space-y-3 p-4 text-xs">
                    <div className="flex items-center justify-between rounded-xl bg-indigo-50/70 px-3 py-2">
                      <span className="font-medium text-slate-700">Amount to Send:</span>
                      <span className="text-sm font-bold text-indigo-700">৳1,500</span>
                    </div>

                    {/* Payment details rows */}
                    {form.details.length > 0 && (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                        {form.details.map((row) => (
                          <div key={row.id} className="flex items-center justify-between gap-2 px-3 py-2">
                            <div className="min-w-0">
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                {row.header.trim() || "Detail Header"}
                              </div>
                              <div className="truncate text-[13px] font-bold text-slate-800">
                                {row.value.trim() || "Detail value"}
                              </div>
                            </div>
                            {row.copyable !== false && row.value.trim() && (
                              <button
                                type="button"
                                onClick={() => previewCopy(row.id, row.value)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                              >
                                {copiedId === row.id ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                {copiedId === row.id ? "Copied" : "Copy"}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Customer verify fields preview */}
                    {form.verifyFields.length > 0 && (
                      <div className="space-y-2.5 pt-1">
                        {form.verifyFields.map((vf) => (
                          <div key={vf.id}>
                            <div className="mb-1 text-[11px] font-semibold text-slate-700">
                              {vf.label.trim() || "Verification Field"}
                              {vf.required ? <span className="text-rose-500"> *</span> : <span className="text-slate-400"> (Optional)</span>}
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-400">
                              {vf.placeholder || `Enter ${vf.label || "details"}…`}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Screenshot preview */}
                    {form.screenshotEnabled && (
                      <div className="pt-1">
                        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                          <span>
                            Payment Screenshot{" "}
                            {form.screenshotRequired ? (
                              <span className="text-rose-500">*</span>
                            ) : (
                              <span className="font-normal text-slate-400">(Optional)</span>
                            )}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">ImgBB</span>
                        </div>
                        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-3 text-slate-500">
                          <ImagePlus size={16} />
                          <span className="text-[11px] font-medium">Choose payment screenshot</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 sm:rounded-b-3xl">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave}>Save payment method</Button>
        </div>
      </div>
    </div>
  );
}
