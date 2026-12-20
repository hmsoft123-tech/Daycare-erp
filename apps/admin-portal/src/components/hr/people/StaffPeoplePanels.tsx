"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Link2, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { AppraisalCard, BalanceGrid, PolicyList } from "@/components/hr/people/MyHrClient";
import { HrSection, PayLines, PdfButton, QueryState, when } from "@/components/hr/people/shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query } from "@/lib/billing-api";
import { branchStaffPath, type ApiBranchStaff } from "@/lib/branch-staff-api";
import {
  COMPONENT_KIND_LABEL,
  HEALTH_TYPE_LABEL,
  type Appraisal,
  type ExtraLine,
  type HealthRecord,
  type HealthType,
  type LeaveBalance,
  type SalaryComponent,
  type Settlement,
  type StaffPolicy,
  type StaffSalary,
} from "@/lib/hr-people-api";
import { isExpired, type HrStaffDetail } from "@/lib/hr-staff-api";
import { useLeaveTypes } from "@/lib/hooks/use-leave-types";
import { useTenantStore } from "@/lib/tenant-store";
import { formatCurrency } from "@/lib/utils";

function useKey() {
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  return (...parts: unknown[]) => ["hr-people", tenantId, ...parts];
}

function useReload() {
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  return () => void queryClient.invalidateQueries({ queryKey: ["hr-people", tenantId] });
}

// ── Pay: which allowances and deductions this person gets ─────────────

export function StaffPayPanel({ m }: { m: HrStaffDetail }) {
  const api = useApiClient();
  const key = useKey();
  const access = useAccess();
  const canEdit = access("hr.people");
  const salary = useQuery({ queryKey: key("salary", m.id), queryFn: () => api.get<StaffSalary>(`/hr/staff/${m.id}/salary`) });
  const comps = useQuery({
    queryKey: key("components", m.branchId ?? null),
    queryFn: () => api.get<SalaryComponent[]>(`/hr/salary-components${query({ branchId: m.branchId || undefined })}`),
  });
  const [taxExempt, setTaxExempt] = useState(false);
  /** componentId → custom value ("" = the component's own value) */
  const [chosen, setChosen] = useState<Map<number, string>>(new Map());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!salary.data) return;
    setTaxExempt(!!salary.data.taxExempt);
    setChosen(new Map((salary.data.components ?? []).map((c) => [c.componentId, c.value != null ? String(c.value) : ""])));
  }, [salary.data]);

  const optional = (comps.data ?? []).filter((c) => !c.forEveryone);
  const everyone = (comps.data ?? []).filter((c) => c.forEveryone);

  const save = async () => {
    const components = [...chosen.entries()].map(([componentId, v]) => ({ componentId, value: v === "" ? undefined : Number(v) }));
    if (components.some((c) => c.value != null && !(c.value >= 0))) return toast.error("Values must be 0 or more.");
    setSaving(true);
    try {
      await api.put(`/hr/staff/${m.id}/salary`, { taxExempt, components });
      toast.success("Pay set-up saved");
      void salary.refetch();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the pay set-up."));
    } finally {
      setSaving(false);
    }
  };

  const describe = (c: SalaryComponent) => `${COMPONENT_KIND_LABEL[c.kind]} · ${c.percent ? `${c.value}% of basic` : `${formatCurrency(c.value)} / month`}`;

  return (
    <HrSection
      title="Allowances and deductions"
      hint={`Basic salary ${m.salary != null ? formatCurrency(m.salary) : "not set"} (edit it in employment details). Set up the items themselves under Payroll → Allowances & tax.`}
    >
      <QueryState q={salary.isPending ? salary : comps} empty={false}>
        {salary.isError ? (
          <p className="text-sm text-danger">{apiErrorMessage(salary.error, "Could not load the pay set-up.")}</p>
        ) : (
          <fieldset disabled={!canEdit || saving} className="space-y-4">
            {everyone.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold text-muted">For everyone</p>
                <ul className="space-y-1 text-sm">
                  {everyone.map((c) => (
                    <li key={c.id} className="flex justify-between rounded-lg bg-bg px-3 py-2">
                      <span className="text-heading">{c.name}</span>
                      <span className="text-xs text-muted">{describe(c)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <p className="mb-1 text-xs font-semibold text-muted">For this person</p>
              {optional.length === 0 ? (
                <p className="text-sm text-muted">No optional items set up.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {optional.map((c) => {
                    const on = chosen.has(c.id);
                    return (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                        <label className="flex items-center gap-2">
                          <Checkbox
                            checked={on}
                            onCheckedChange={(v) => {
                              const next = new Map(chosen);
                              if (v) next.set(c.id, "");
                              else next.delete(c.id);
                              setChosen(next);
                            }}
                          />
                          <span className="text-heading">{c.name}</span>
                          <span className="text-xs text-muted">{describe(c)}</span>
                        </label>
                        {on && (
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            className="h-8 w-36"
                            placeholder={`Own value (${c.percent ? "%" : "amount"})`}
                            value={chosen.get(c.id) ?? ""}
                            onChange={(e) => setChosen(new Map(chosen).set(c.id, e.target.value))}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm text-heading">
              <Checkbox checked={taxExempt} onCheckedChange={(v) => setTaxExempt(!!v)} />
              No income tax for this person
            </label>
            {canEdit && (
              <Button onClick={() => void save()} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save pay set-up
              </Button>
            )}
          </fieldset>
        )}
      </QueryState>
    </HrSection>
  );
}

// ── Leave balances and corrections ─────────────────────────────────────

export function StaffLeaveBalancePanel({ m }: { m: HrStaffDetail }) {
  const api = useApiClient();
  const key = useKey();
  const queryClient = useQueryClient();
  const canEdit = useAccess()("hr.people");
  const types = useLeaveTypes(m.branchId);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const queryKey = key("balances", m.id, year);
  const q = useQuery({ queryKey, queryFn: () => api.get<LeaveBalance[]>(`/hr/staff/${m.id}/leave-balances?year=${year}`) });

  return (
    <HrSection
      title="Leave balance"
      action={
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[thisYear - 1, thisYear, thisYear + 1].map((y) => (
              <SelectItem key={y} value={String(y)}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <QueryState q={q} empty={!q.data?.length} emptyText="No leave types yet.">
        <BalanceGrid balances={q.data ?? []} />
      </QueryState>
      {canEdit && (
        <details className="rounded-xl bg-bg p-3">
          <summary className="cursor-pointer text-sm font-semibold text-heading">Correct the balance</summary>
          <div className="mt-3">
            <OpsForm
              key={types.options.map((o) => o.id).join()}
              submitLabel="Save correction"
              fields={[
                { name: "leaveCode", label: "Leave type", type: "select", required: true, options: types.options, defaultValue: types.options[0]?.id ?? "" },
                { name: "days", label: "Days (minus to take away)", type: "number", required: true, step: "0.5" },
                { name: "reason", label: "Reason", wide: true, required: true },
              ]}
              validate={(v) => ({
                days: Number(v.days) === 0 ? "Not 0" : undefined,
                reason: v.reason.length > 500 ? "At most 500 characters" : undefined,
              })}
              onSubmit={async (v) => {
                try {
                  const r = await api.post<LeaveBalance[]>(`/hr/staff/${m.id}/leave-adjustments`, {
                    leaveCode: v.leaveCode,
                    year,
                    days: Number(v.days),
                    reason: v.reason,
                  });
                  queryClient.setQueryData(queryKey, r);
                  toast.success("Balance corrected");
                  return true;
                } catch (e) {
                  toast.error(apiErrorMessage(e, "Could not correct the balance."));
                  return false;
                }
              }}
            />
          </div>
        </details>
      )}
    </HrSection>
  );
}

// ── Health records ─────────────────────────────────────────────────────

export function StaffHealthPanel({ m }: { m: HrStaffDetail }) {
  const api = useApiClient();
  const key = useKey();
  const reload = useReload();
  const canEdit = useAccess()("hr.people");
  const [busy, setBusy] = useState<number | null>(null);
  const q = useQuery({ queryKey: key("health", m.id), queryFn: () => api.get<HealthRecord[]>(`/hr/staff/${m.id}/health-records`) });
  const list = [...(q.data ?? [])].sort((a, b) => b.doneOn.localeCompare(a.doneOn));

  const remove = async (h: HealthRecord) => {
    if (!window.confirm(`Delete "${h.name}"?`)) return;
    setBusy(h.id);
    try {
      await api.delete(`/hr/staff/${m.id}/health-records/${h.id}`);
      toast.success("Record deleted");
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not delete the record."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <HrSection title="Health records" hint="Vaccinations and medical fitness. Expiry dates show up on the HR deadlines report.">
      {canEdit && (
        <OpsForm
          submitLabel="Add record"
          fields={[
            { name: "type", label: "Type", type: "select", required: true, options: Object.entries(HEALTH_TYPE_LABEL).map(([id, label]) => ({ id, label })), defaultValue: "VACCINATION" },
            { name: "name", label: "Name", required: true, placeholder: "e.g. Hepatitis B" },
            { name: "doneOn", label: "Done on", type: "date", required: true },
            { name: "validUntil", label: "Valid until", type: "date" },
            { name: "notes", label: "Notes", type: "textarea", wide: true },
          ]}
          validate={(v) => ({
            validUntil: v.validUntil && v.doneOn && v.validUntil < v.doneOn ? "Must be after the date done" : undefined,
            name: v.name.length > 200 ? "At most 200 characters" : undefined,
          })}
          onSubmit={async (v) => {
            try {
              await api.post(`/hr/staff/${m.id}/health-records`, {
                type: v.type as HealthType,
                name: v.name,
                doneOn: v.doneOn,
                validUntil: v.validUntil || undefined,
                notes: v.notes || undefined,
              });
              toast.success("Health record added");
              reload();
              return true;
            } catch (e) {
              toast.error(apiErrorMessage(e, "Could not add the record."));
              return false;
            }
          }}
        />
      )}
      <QueryState q={q} empty={!list.length} emptyText="No health records.">
        <ul className="space-y-2 text-sm">
          {list.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
              <div>
                <p className="font-medium text-heading">
                  {h.name} <span className="text-xs text-muted">· {HEALTH_TYPE_LABEL[h.type] ?? h.type}</span>
                </p>
                <p className="text-xs text-muted">
                  Done {when(h.doneOn)}
                  {h.notes ? ` · ${h.notes}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {h.validUntil && (
                  <Badge variant={isExpired(h.validUntil) ? "danger" : "success"}>
                    {isExpired(h.validUntil) ? "Expired" : "Valid to"} {when(h.validUntil)}
                  </Badge>
                )}
                {canEdit && (
                  <Button size="sm" variant="ghost" aria-label="Delete" disabled={busy === h.id} onClick={() => void remove(h)}>
                    {busy === h.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </QueryState>
    </HrSection>
  );
}

// ── Appraisals ─────────────────────────────────────────────────────────

export function StaffAppraisalsPanel({ m }: { m: HrStaffDetail }) {
  const api = useApiClient();
  const key = useKey();
  const reload = useReload();
  const canEdit = useAccess()("hr.people");
  const [editing, setEditing] = useState<Appraisal | "new" | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const q = useQuery({ queryKey: key("appraisals", m.id), queryFn: () => api.get<Appraisal[]>(`/hr/staff/${m.id}/appraisals`) });
  const current = editing && editing !== "new" ? editing : null;

  const complete = async (a: Appraisal) => {
    const msg = a.newSalary
      ? `Complete this appraisal? The salary becomes ${formatCurrency(a.newSalary)}. This cannot be undone.`
      : "Complete this appraisal? It cannot be changed afterwards.";
    if (!window.confirm(msg)) return;
    setBusy(a.id);
    try {
      await api.post(`/hr/staff/${m.id}/appraisals/${a.id}/complete`);
      toast.success("Appraisal completed");
      reload();
      void q.refetch();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not complete the appraisal."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <HrSection
      title="Appraisals"
      hint="Completing an appraisal sets the new salary and cannot be undone."
      action={
        canEdit && !editing ? (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            New appraisal
          </Button>
        ) : null
      }
    >
      {editing && (
        <div className="rounded-xl bg-bg p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-heading">{current ? `Edit ${current.period}` : "New appraisal"}</p>
            <button type="button" aria-label="Close" onClick={() => setEditing(null)} className="text-muted hover:text-heading">
              <X className="h-4 w-4" />
            </button>
          </div>
          <OpsForm
            key={current?.id ?? "new"}
            submitLabel={current ? "Save" : "Add appraisal"}
            fields={[
              { name: "period", label: "Period", required: true, placeholder: "e.g. 2026", defaultValue: current?.period ?? "" },
              {
                name: "score",
                label: "Score",
                type: "select",
                required: true,
                options: ["1", "2", "3", "4", "5"].map((s) => ({ id: s, label: `${s} / 5` })),
                defaultValue: current ? String(current.score) : "3",
              },
              { name: "strengths", label: "Strengths", type: "textarea", wide: true, defaultValue: current?.strengths ?? "" },
              { name: "improvements", label: "To improve", type: "textarea", wide: true, defaultValue: current?.improvements ?? "" },
              { name: "goals", label: "Goals", type: "textarea", wide: true, defaultValue: current?.goals ?? "" },
              { name: "newSalary", label: "New monthly salary", type: "number", min: 0.01, step: "0.01", defaultValue: current?.newSalary ? String(current.newSalary) : "" },
            ]}
            validate={(v) => ({
              period: v.period.length > 50 ? "At most 50 characters" : undefined,
              newSalary: v.newSalary && Number(v.newSalary) <= 0 ? "More than 0" : undefined,
              strengths: v.strengths.length > 2000 ? "At most 2000 characters" : undefined,
              improvements: v.improvements.length > 2000 ? "At most 2000 characters" : undefined,
              goals: v.goals.length > 2000 ? "At most 2000 characters" : undefined,
            })}
            onSubmit={async (v) => {
              const body = {
                period: v.period,
                score: Number(v.score),
                strengths: v.strengths || undefined,
                improvements: v.improvements || undefined,
                goals: v.goals || undefined,
                newSalary: v.newSalary ? Number(v.newSalary) : undefined,
              };
              try {
                if (current) await api.put(`/hr/staff/${m.id}/appraisals/${current.id}`, body);
                else await api.post(`/hr/staff/${m.id}/appraisals`, body);
                toast.success(current ? "Appraisal saved" : "Appraisal added");
                setEditing(null);
                reload();
                return true;
              } catch (e) {
                toast.error(apiErrorMessage(e, "Could not save the appraisal."));
                return false;
              }
            }}
          />
        </div>
      )}
      <QueryState q={q} empty={!q.data?.length} emptyText="No appraisals yet.">
        <ul className="space-y-2">
          {(q.data ?? []).map((a) => (
            <AppraisalCard key={a.id} a={a}>
              <div className="mt-2 flex flex-wrap gap-2">
                <PdfButton path={`/hr/documents/staff/${m.id}/evaluation-form/${a.id}`} fileName={`${m.fullName}-evaluation-${a.period}`} label="Evaluation form" />
                {canEdit && !a.completedAt && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(a)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button size="sm" variant="success" disabled={busy === a.id} onClick={() => void complete(a)}>
                      {busy === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Complete
                    </Button>
                  </>
                )}
              </div>
            </AppraisalCard>
          ))}
        </ul>
      </QueryState>
    </HrSection>
  );
}

// ── Policies this person signed ────────────────────────────────────────

export function StaffSignedPoliciesPanel({ m }: { m: HrStaffDetail }) {
  const api = useApiClient();
  const key = useKey();
  const q = useQuery({ queryKey: key("policies", m.id), queryFn: () => api.get<StaffPolicy[]>(`/hr/staff/${m.id}/policies`) });
  const unsigned = (q.data ?? []).filter((p) => !p.signedAt).length;
  return (
    <HrSection
      title="Policies signed online"
      hint={unsigned ? `${unsigned} not signed yet. Staff sign them on their own My HR page.` : "Staff sign these on their own My HR page."}
    >
      <QueryState q={q} empty={!q.data?.length} emptyText="No policies for this person.">
        <PolicyList policies={q.data ?? []} />
      </QueryState>
    </HrSection>
  );
}

// ── Login account link ─────────────────────────────────────────────────

/** Links the staff record to a login (`PUT /hr/staff/{id}/login`) so the person sees their own HR page. */
export function StaffLoginLink({ m }: { m: HrStaffDetail & { userId?: number | null } }) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState("");
  const [saving, setSaving] = useState(false);
  const accounts = useQuery({
    queryKey: ["branch-staff", tenantId, m.branchId ?? null],
    queryFn: () => api.get<ApiBranchStaff[]>(branchStaffPath(m.branchId ?? "")),
    enabled: !!m.branchId,
    retry: 0,
  });
  const options = useMemo(
    () =>
      (accounts.data ?? [])
        // Parent accounts cannot be linked to a staff record (the API rejects them).
        .filter((a) => !/^(ROLE_)?PARENT$/i.test(a.role ?? ""))
        .map((a) => ({
        id: String(a.id),
        label: `${a.fullName || [a.firstName, a.lastName].filter(Boolean).join(" ") || a.username || `User ${a.id}`}${a.email ? ` · ${a.email}` : ""}`,
      })),
    [accounts.data]
  );
  const linked = m.userId != null ? options.find((o) => o.id === String(m.userId))?.label ?? `User #${m.userId}` : null;

  const save = async (value: number | null) => {
    setSaving(true);
    try {
      await api.put(`/hr/staff/${m.id}/login`, { userId: value ?? undefined });
      toast.success(value ? "Login linked" : "Login link removed");
      setUserId("");
      void queryClient.invalidateQueries({ queryKey: ["hr-staff", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not change the login link."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">
        {linked ? <>Linked to <span className="font-medium text-heading">{linked}</span>.</> : "Not linked. Without a link this person cannot see their own leave, payslips or policies."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {options.length > 0 ? (
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger className="w-72"><SelectValue placeholder="Choose a login account" /></SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Input className="w-48" type="number" min={1} placeholder="User id" value={userId} onChange={(e) => setUserId(e.target.value)} />
        )}
        <Button disabled={saving || !userId} onClick={() => void save(Number(userId))}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          Link
        </Button>
        {m.userId != null && (
          <Button variant="ghost" disabled={saving} onClick={() => void save(null)}>
            Remove link
          </Button>
        )}
      </div>
      {accounts.isError && <p className="text-[11px] text-muted">The branch&apos;s login accounts could not be listed: enter the user id.</p>}
    </div>
  );
}

// ── Final settlement and exit interview ────────────────────────────────

const SETTLEMENT_VARIANT = { DRAFT: "warning", APPROVED: "info", PAID: "success" } as const;

export function SettlementPanel({ exitId, m }: { exitId: number; m: HrStaffDetail }) {
  const api = useApiClient();
  const key = useKey();
  const queryClient = useQueryClient();
  const access = useAccess();
  const canMake = access("hr.people");
  const canApprove = access("hr.settlementApprove");
  const queryKey = key("settlement", exitId);
  const q = useQuery({
    queryKey,
    queryFn: async () => {
      try {
        return await api.get<Settlement>(`/hr/governance/exits/${exitId}/settlement`);
      } catch (e) {
        if ((e as { status?: number }).status === 404) return null;
        throw e;
      }
    },
    retry: 0,
  });
  const s = q.data ?? null;
  const [lines, setLines] = useState<{ description: string; amount: string; deduction: boolean }[]>([]);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState<"make" | "approve" | "paid" | null>(null);

  const make = async () => {
    const extra: ExtraLine[] = lines
      .filter((l) => l.description.trim() || l.amount)
      .map((l) => ({ description: l.description.trim(), amount: Number(l.amount), deduction: l.deduction }));
    if (extra.some((l) => !l.description || !(l.amount >= 0.01) || l.description.length > 200))
      return toast.error("Each extra line needs a description (at most 200 characters) and an amount from 0.01.");
    setBusy("make");
    try {
      const r = await api.put<Settlement>(`/hr/governance/exits/${exitId}/settlement`, { extraLines: extra.length ? extra : undefined });
      queryClient.setQueryData(queryKey, r);
      setLines([]);
      toast.success(s ? "Settlement worked out again" : "Settlement worked out");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not work out the settlement."));
    } finally {
      setBusy(null);
    }
  };

  const step = async (kind: "approve" | "paid") => {
    if (!s) return;
    if (kind === "approve" && !window.confirm("Approve this settlement?")) return;
    setBusy(kind);
    try {
      const r = await api.post<Settlement>(`/hr/settlements/${s.id}/${kind}`, kind === "paid" ? { reference: reference.trim() || undefined } : undefined);
      queryClient.setQueryData(queryKey, r);
      setReference("");
      toast.success(kind === "approve" ? "Settlement approved" : "Settlement marked paid");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not update the settlement."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <HrSection
      title="Final settlement"
      hint="Last salary, unused leave that is paid out, open loans and any extra lines. A minus net means the person still owes the school."
    >
      <QueryState q={q}>
        {s && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={SETTLEMENT_VARIANT[s.status] ?? "secondary"} className="capitalize">{s.status.toLowerCase()}</Badge>
              <span className="text-xs text-muted">
                {[s.createdBy && `made by ${s.createdBy}`, s.approvedBy && `approved by ${s.approvedBy}`, s.paidAt && `paid ${when(s.paidAt)}`].filter(Boolean).join(" · ")}
              </span>
            </div>
            <PayLines lines={s.lines ?? []} currency={s.currency} />
            <div className="space-y-1 text-sm">
              <p className="flex justify-between"><span className="text-muted">Gross</span><span>{formatCurrency(s.gross, s.currency)}</span></p>
              <p className={`flex justify-between font-semibold ${s.net < 0 ? "text-danger" : "text-heading"}`}>
                <span>{s.net < 0 ? "Owed to the school" : "Net to pay"}</span>
                <span>{formatCurrency(Math.abs(s.net), s.currency)}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <PdfButton path={`/hr/governance/exits/${exitId}/settlement/pdf`} fileName={`${m.fullName}-final-settlement`} label="PDF" />
              {canApprove && s.status === "DRAFT" && (
                <Button size="sm" variant="success" disabled={!!busy} onClick={() => void step("approve")}>
                  {busy === "approve" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  Approve
                </Button>
              )}
              {canApprove && s.status === "APPROVED" && (
                <>
                  <Input className="h-8 w-56" placeholder="Payment reference (optional)" maxLength={255} value={reference} onChange={(e) => setReference(e.target.value)} />
                  <Button size="sm" disabled={!!busy} onClick={() => void step("paid")}>
                    {busy === "paid" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Mark paid
                  </Button>
                </>
              )}
            </div>
            {s.status === "DRAFT" && !canApprove && <p className="text-[11px] text-muted">Approval needs payroll approval rights, by someone other than the person who made it.</p>}
          </div>
        )}
        {canMake && (!s || s.status === "DRAFT") && (
          <div className="space-y-2 rounded-xl bg-bg p-3">
            <p className="text-sm font-semibold text-heading">{s ? "Work it out again" : "Work out the settlement"}</p>
            {lines.map((l, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <Input className="min-w-[200px] flex-1" placeholder="Description, e.g. Laptop not returned" maxLength={200} value={l.description} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                <Input className="w-32" type="number" min={0.01} step="0.01" placeholder="Amount" value={l.amount} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                <label className="flex items-center gap-1 text-xs text-heading">
                  <Checkbox checked={l.deduction} onCheckedChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, deduction: !!v } : x)))} />
                  Deduct
                </label>
                <Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setLines([...lines, { description: "", amount: "", deduction: false }])}>
                <Plus className="h-3.5 w-3.5" />
                Extra line
              </Button>
              <Button size="sm" disabled={!!busy} onClick={() => void make()}>
                {busy === "make" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {s ? "Work out again" : "Work out"}
              </Button>
            </div>
          </div>
        )}
      </QueryState>
    </HrSection>
  );
}

export function ExitInterviewForm({ exitId, notes }: { exitId: number; notes?: string | null }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canEdit = useAccess()("hr.people");
  const [text, setText] = useState(notes ?? "");
  const [saving, setSaving] = useState(false);
  if (!canEdit) return notes ? <p className="text-xs text-heading"><span className="text-muted">Exit interview: </span>{notes}</p> : null;
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <Label htmlFor={`exit-iv-${exitId}`}>Exit interview notes</Label>
      <textarea
        id={`exit-iv-${exitId}`}
        rows={3}
        maxLength={4000}
        className="w-full rounded-lg border border-border bg-surface p-2 text-sm"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Button
        size="sm"
        disabled={saving || !text.trim() || text === (notes ?? "")}
        onClick={async () => {
          setSaving(true);
          try {
            await api.put(`/hr/governance/exits/${exitId}/interview`, { note: text.trim() });
            toast.success("Exit interview saved");
            void queryClient.invalidateQueries({ queryKey: ["hr", tenantId] });
          } catch (e) {
            toast.error(apiErrorMessage(e, "Could not save the notes."));
          } finally {
            setSaving(false);
          }
        }}
      >
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        Save notes
      </Button>
    </div>
  );
}
