"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccess } from "@/components/security/Can";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { HrSection, QueryState, when } from "@/components/hr/people/shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query } from "@/lib/billing-api";
import {
  COMPONENT_KIND_LABEL,
  type ComponentKind,
  type ComponentRequest,
  type SalaryComponent,
  type TaxBand,
  type TaxRule,
} from "@/lib/hr-people-api";
import { useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatCurrency } from "@/lib/utils";

const COMPANY = "__company";
const KIND_OPTIONS = (Object.keys(COMPONENT_KIND_LABEL) as ComponentKind[]).map((k) => ({ id: k, label: COMPONENT_KIND_LABEL[k] }));

/** Salary components (allowances, deductions, school-paid costs) and income-tax bands, per company or branch. */
export function SalarySetupPanel() {
  const { branches } = useBranches();
  const [scope, setScope] = useState(COMPANY);
  const branchId = scope === COMPANY ? undefined : scope;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-xs text-muted">
          Company items count for every branch. A branch can add its own. Changes apply the next time a salary sheet is
          generated.
        </p>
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
      <Components branchId={branchId} />
      <TaxRules branchId={branchId} />
    </div>
  );
}

function componentValue(c: SalaryComponent) {
  return c.percent ? `${c.value}% of basic` : `${formatCurrency(c.value)} / month`;
}

function Components({ branchId }: { branchId?: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canEdit = useAccess()("hr.people");
  const [editing, setEditing] = useState<SalaryComponent | "new" | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const q = useQuery({
    queryKey: ["hr-salary-components", tenantId, branchId ?? null],
    queryFn: () => api.get<SalaryComponent[]>(`/hr/salary-components${query({ branchId })}`),
  });
  const reload = () => void queryClient.invalidateQueries({ queryKey: ["hr-salary-components", tenantId] });

  /** A component is changed with the branchId it has: empty means company. */
  const scopeOf = (c: SalaryComponent) => (c.branchId == null || c.branchId === "" ? undefined : branchId);

  const save = async (v: Record<string, string>, existing: SalaryComponent | null) => {
    const body: ComponentRequest = {
      name: v.name.trim(),
      kind: v.kind as ComponentKind,
      percent: v.percent === "true",
      value: Number(v.value),
      affectsTax: v.affectsTax === "true",
      forEveryone: v.forEveryone === "true",
    };
    try {
      if (existing) await api.put(`/hr/salary-components/${existing.id}${query({ branchId: scopeOf(existing) })}`, body);
      else await api.post(`/hr/salary-components${query({ branchId })}`, body);
      toast.success(existing ? "Component saved" : "Component added");
      setEditing(null);
      reload();
      return true;
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the component."));
      return false;
    }
  };

  const remove = async (c: SalaryComponent) => {
    if (!window.confirm(`Delete "${c.name}"? Staff who have it lose it from the next salary sheet.`)) return;
    setBusy(c.id);
    try {
      await api.delete(`/hr/salary-components/${c.id}${query({ branchId: scopeOf(c) })}`);
      toast.success("Component deleted");
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not delete the component."));
    } finally {
      setBusy(null);
    }
  };

  const current = editing && editing !== "new" ? editing : null;

  return (
    <HrSection
      title="Allowances and deductions"
      hint="“For everyone” items apply to all staff. Others are given per person on the staff profile (Pay tab)."
      action={
        canEdit && !editing ? (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        ) : null
      }
    >
      {editing && (
        <div className="rounded-xl bg-bg p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-heading">{current ? `Edit ${current.name}` : "New component"}</p>
            <button type="button" aria-label="Close" onClick={() => setEditing(null)} className="text-muted hover:text-heading">
              <X className="h-4 w-4" />
            </button>
          </div>
          <OpsForm
            key={current?.id ?? "new"}
            submitLabel={current ? "Save" : "Add component"}
            fields={[
              { name: "name", label: "Name", required: true, defaultValue: current?.name ?? "", placeholder: "e.g. House rent" },
              { name: "kind", label: "Kind", type: "select", required: true, options: KIND_OPTIONS, defaultValue: current?.kind ?? "EARNING" },
              { name: "value", label: "Value", type: "number", required: true, min: 0, step: "0.01", defaultValue: current ? String(current.value) : "" },
              { name: "percent", label: "Value is a % of the basic salary", type: "checkbox", defaultValue: current?.percent ? "true" : "" },
              { name: "affectsTax", label: "Counts for income tax", type: "checkbox", defaultValue: current?.affectsTax ? "true" : "" },
              { name: "forEveryone", label: "For everyone", type: "checkbox", defaultValue: current?.forEveryone ? "true" : "" },
            ]}
            validate={(v) => ({
              name: v.name.length > 100 ? "At most 100 characters" : undefined,
              value: Number(v.value) < 0 ? "From 0" : v.percent === "true" && Number(v.value) > 100 ? "At most 100%" : undefined,
            })}
            onSubmit={(v) => save(v, current)}
          />
        </div>
      )}
      <QueryState q={q} empty={!q.data?.length} emptyText="No allowances or deductions yet.">
        <ul className="space-y-2 text-sm">
          {(q.data ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
              <div>
                <p className="font-medium text-heading">{c.name}</p>
                <p className="text-xs text-muted">
                  {COMPONENT_KIND_LABEL[c.kind]} · {componentValue(c)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {c.forEveryone && <Badge variant="info">Everyone</Badge>}
                {c.affectsTax && <Badge variant="secondary">Taxed</Badge>}
                {branchId && (c.branchId == null || c.branchId === "") && <Badge variant="secondary">Company</Badge>}
                {canEdit && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(c)} aria-label="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy === c.id} onClick={() => void remove(c)} aria-label="Delete">
                      {busy === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </QueryState>
    </HrSection>
  );
}

function TaxRules({ branchId }: { branchId?: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canEdit = useAccess()("hr.people");
  const q = useQuery({
    queryKey: ["hr-tax-rules", tenantId, branchId ?? null],
    queryFn: () => api.get<TaxRule[]>(`/hr/salary-tax-rules${query({ branchId })}`),
  });
  const rules = [...(q.data ?? [])].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const [from, setFrom] = useState("");
  const [bands, setBands] = useState<{ from: string; rate: string }[]>([{ from: "0", rate: "0" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const startFrom = (rule?: TaxRule) => setBands(rule?.bands.length ? rule.bands.map((b) => ({ from: String(b.from), rate: String(b.rate) })) : [{ from: "0", rate: "0" }]);

  const save = async () => {
    if (!from) return setError("Choose the date the bands start.");
    const parsed: TaxBand[] = bands
      .filter((b) => b.from !== "" || b.rate !== "")
      .map((b) => ({ from: Number(b.from), rate: Number(b.rate) }));
    if (parsed.some((b) => !(b.from >= 0) || !(b.rate >= 0) || b.rate > 100)) return setError("Amounts from 0; rates between 0 and 100.");
    const sorted = [...parsed].sort((a, b) => a.from - b.from);
    if (new Set(sorted.map((b) => b.from)).size !== sorted.length) return setError("Each band needs a different starting amount.");
    if (!sorted.length && !window.confirm("No bands means no tax is withheld from that date on. Save?")) return;
    setError("");
    setSaving(true);
    try {
      await api.put(`/hr/salary-tax-rules${query({ branchId })}`, { effectiveFrom: from, bands: sorted });
      toast.success("Tax bands saved");
      setFrom("");
      void queryClient.invalidateQueries({ queryKey: ["hr-tax-rules", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the tax bands."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <HrSection
      title="Income tax"
      hint="Bands are yearly amounts. Each rate counts for the part of the yearly taxable pay above its starting amount."
    >
      <QueryState q={q} empty={!rules.length} emptyText="No tax bands: no tax is withheld.">
        <ul className="space-y-2 text-sm">
          {rules.map((r, i) => (
            <li key={`${r.effectiveFrom}-${i}`} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-heading">From {when(r.effectiveFrom)}</p>
                <div className="flex items-center gap-2">
                  {i === 0 && <Badge variant="success">Latest</Badge>}
                  {canEdit && (
                    <Button size="sm" variant="ghost" onClick={() => startFrom(r)}>
                      Copy to new
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-1 text-xs text-muted">
                {r.bands.length
                  ? [...r.bands].sort((a, b) => a.from - b.from).map((b) => `above ${formatCurrency(b.from)}: ${b.rate}%`).join(" · ")
                  : "No tax withheld"}
              </p>
            </li>
          ))}
        </ul>
      </QueryState>
      {canEdit && (
        <div className="space-y-3 rounded-xl bg-bg p-4">
          <p className="text-sm font-semibold text-heading">New bands</p>
          <div className="w-48">
            <Label htmlFor="taxFrom">Start on</Label>
            <Input id="taxFrom" type="date" className="mt-1" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          {bands.map((b, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <div>
                <Label>Above (yearly)</Label>
                <Input type="number" min={0} className="mt-1 w-40" value={b.from} onChange={(e) => setBands(bands.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
              </div>
              <div>
                <Label>Rate %</Label>
                <Input type="number" min={0} max={100} step="0.1" className="mt-1 w-28" value={b.rate} onChange={(e) => setBands(bands.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} />
              </div>
              <Button size="sm" variant="ghost" aria-label="Remove band" onClick={() => setBands(bands.filter((_, j) => j !== i))}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setBands([...bands, { from: "", rate: "" }])}>
              <Plus className="h-3.5 w-3.5" />
              Add band
            </Button>
            <Button size="sm" disabled={saving} onClick={() => void save()}>
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save bands
            </Button>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
        </div>
      )}
    </HrSection>
  );
}
