"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCan } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query, type BillingSettingsResponse, type BillingValues } from "@/lib/billing-api";
import { useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";

const COMPANY = "__company";
const INHERIT = "__inherit";

type Key = keyof BillingValues;
const NUMBER_FIELDS: { key: Key; label: string; hint?: string; min: number; max?: number; step?: string }[] = [
  { key: "lateFeeValue", label: "Late fee (amount or %)", min: 0, step: "0.01" },
  { key: "lateFeeAfterDays", label: "Late fee after (days past due)", min: 0, max: 365 },
  { key: "lateFeeRepeatDays", label: "Repeat the late fee every (days)", hint: "0 = only once", min: 0, max: 365 },
  { key: "latePickupFee", label: "Late pickup fee", hint: "For every started block of minutes", min: 0, step: "0.01" },
  { key: "latePickupBlockMinutes", label: "Late pickup block (minutes)", min: 1, max: 240 },
  { key: "siblingSecondPercent", label: "Sibling discount, 2nd child (%)", hint: "On tuition", min: 0, max: 100 },
  { key: "siblingThirdPercent", label: "Sibling discount, 3rd child on (%)", min: 0, max: 100 },
  { key: "autoChallanDay", label: "Make monthly challans on day", hint: "1 to 28, 0 = off", min: 0, max: 28 },
];
const TEXT_FIELDS: { key: Key; label: string; max: number }[] = [
  { key: "challanHeader", label: "Challan header", max: 500 },
  { key: "challanFooter", label: "Challan footer", max: 1000 },
];

type Form = Record<Key, string>;
const toForm = (v: BillingValues | null | undefined): Form =>
  Object.fromEntries(
    (["currency", "lateFeeType", ...NUMBER_FIELDS.map((f) => f.key), ...TEXT_FIELDS.map((f) => f.key), "challanColor"] as Key[]).map((k) => [
      k,
      v?.[k] == null ? "" : String(v[k]),
    ])
  ) as Form;

/**
 * Billing settings: `GET/PUT /school-settings/billing?branchId=`. A branch value left
 * empty means "same as the company"; `effective` is what applies. PUT replaces every
 * value, so the whole form is always sent.
 */
export function BillingSettingsPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches } = useBranches();
  const canEdit = useCan("settings.school");
  const [scope, setScope] = useState(COMPANY);
  const branchId = scope === COMPANY ? undefined : scope;
  const isBranch = !!branchId;

  const queryKey = ["billing-settings", tenantId, branchId ?? null];
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<BillingSettingsResponse>(`/school-settings/billing${query({ branchId })}`),
  });

  const [form, setForm] = useState<Form>(toForm(null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (data) setForm(toForm(data.own));
    setErrors({});
  }, [data]);

  const effective = data?.effective;
  const set = (k: Key) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const inherited = (k: Key) => (isBranch && effective?.[k] != null ? `Company: ${effective[k]}` : undefined);

  const save = async () => {
    const next: Record<string, string> = {};
    if (form.currency && !/^[A-Za-z]{3}$/.test(form.currency)) next.currency = "Three letters, such as PKR";
    if (!isBranch && !form.currency) next.currency = "Set the school's currency before any price is added";
    for (const f of NUMBER_FIELDS) {
      if (!form[f.key]) continue;
      const n = Number(form[f.key]);
      if (!Number.isFinite(n) || n < f.min || (f.max != null && n > f.max)) next[f.key] = `${f.min} to ${f.max ?? "…"}`;
    }
    if (form.lateFeeType === "PERCENT" && Number(form.lateFeeValue) > 100) next.lateFeeValue = "At most 100%";
    if (form.challanColor && !/^#[0-9A-Fa-f]{6}$/.test(form.challanColor)) next.challanColor = "Like #1A237E";
    setErrors(next);
    if (Object.keys(next).length || saving) return;

    const body: BillingValues = {
      currency: form.currency ? form.currency.toUpperCase() : undefined,
      lateFeeType: (form.lateFeeType || undefined) as BillingValues["lateFeeType"],
      challanColor: form.challanColor || undefined,
    };
    for (const f of NUMBER_FIELDS) (body as Record<string, unknown>)[f.key] = form[f.key] === "" ? undefined : Number(form[f.key]);
    for (const f of TEXT_FIELDS) (body as Record<string, unknown>)[f.key] = form[f.key].trim() || undefined;

    setSaving(true);
    try {
      const r = await api.put<BillingSettingsResponse>(`/school-settings/billing${query({ branchId })}`, body);
      queryClient.setQueryData(queryKey, r);
      void queryClient.invalidateQueries({ queryKey: ["billing-settings", tenantId] });
      toast.success("Billing settings saved");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the billing settings."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-heading">
              <Receipt className="h-4 w-4 text-brand-500" />
              Billing
            </h2>
            <p className="text-xs text-muted">
              Currency, late fees, sibling discounts and the challan PDF.{" "}
              {isBranch ? "Leave a value empty to use the company's." : "Branches use these unless they set their own."}
            </p>
          </div>
          <div className="w-56">
            <Label>Settings for</Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={COMPANY}>Whole company</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        ) : isError ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-danger">{apiErrorMessage(error, "Could not load the billing settings.")}</span>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button>
          </div>
        ) : (
          <fieldset disabled={!canEdit || saving} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="bsCurrency">Currency</Label>
                <Input
                  id="bsCurrency"
                  className="mt-1 uppercase"
                  maxLength={3}
                  placeholder={inherited("currency") ?? "PKR"}
                  value={form.currency}
                  onChange={(e) => set("currency")(e.target.value)}
                />
                <p className="mt-1 text-[11px] text-muted">Changing it does not convert existing prices.</p>
                {errors.currency && <p className="mt-1 text-xs text-danger">{errors.currency}</p>}
              </div>
              <div>
                <Label>Late fee</Label>
                <Select value={form.lateFeeType || INHERIT} onValueChange={(v) => set("lateFeeType")(v === INHERIT ? "" : v)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={INHERIT}>{isBranch ? `Same as company (${effective?.lateFeeType ?? "—"})` : "Not set"}</SelectItem>
                    <SelectItem value="NONE">No late fee</SelectItem>
                    <SelectItem value="FIXED">Fixed amount</SelectItem>
                    <SelectItem value="PERCENT">Percent of the challan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="bsColor">Challan color</Label>
                <div className="mt-1 flex gap-2">
                  <Input
                    id="bsColor"
                    placeholder={inherited("challanColor") ?? "#1A237E"}
                    value={form.challanColor}
                    onChange={(e) => set("challanColor")(e.target.value)}
                  />
                  <input
                    type="color"
                    aria-label="Pick a color"
                    className="h-10 w-12 cursor-pointer rounded border border-border"
                    value={/^#[0-9A-Fa-f]{6}$/.test(form.challanColor) ? form.challanColor : (effective?.challanColor ?? "#1A237E")}
                    onChange={(e) => set("challanColor")(e.target.value.toUpperCase())}
                  />
                </div>
                {errors.challanColor && <p className="mt-1 text-xs text-danger">{errors.challanColor}</p>}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {NUMBER_FIELDS.map((f) => (
                <div key={f.key}>
                  <Label htmlFor={`bs-${f.key}`}>{f.label}</Label>
                  <Input
                    id={`bs-${f.key}`}
                    className="mt-1"
                    type="number"
                    min={f.min}
                    max={f.max}
                    step={f.step ?? "1"}
                    placeholder={inherited(f.key)}
                    value={form[f.key]}
                    onChange={(e) => set(f.key)(e.target.value)}
                  />
                  {f.hint && <p className="mt-1 text-[11px] text-muted">{f.hint}</p>}
                  {errors[f.key] && <p className="mt-1 text-xs text-danger">{errors[f.key]}</p>}
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {TEXT_FIELDS.map((f) => (
                <div key={f.key}>
                  <Label htmlFor={`bs-${f.key}`}>{f.label}</Label>
                  <Textarea
                    id={`bs-${f.key}`}
                    className="mt-1"
                    rows={2}
                    maxLength={f.max}
                    placeholder={inherited(f.key)}
                    value={form[f.key]}
                    onChange={(e) => set(f.key)(e.target.value)}
                  />
                </div>
              ))}
            </div>

            {effective?.lateFeeSince && (
              <p className="text-xs text-muted">The current late fee rules apply to challans due from {effective.lateFeeSince}.</p>
            )}

            {canEdit ? (
              <Button onClick={() => void save()} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save billing settings
              </Button>
            ) : (
              <p className="text-xs text-muted">You can see these settings; changing them needs the settings permission.</p>
            )}
          </fieldset>
        )}
      </CardContent>
    </Card>
  );
}
