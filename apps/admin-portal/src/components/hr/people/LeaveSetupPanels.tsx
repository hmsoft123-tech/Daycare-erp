"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, RefreshCw, UserCheck, X } from "lucide-react";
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
import { HrSection, QueryState } from "@/components/hr/people/shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query } from "@/lib/billing-api";
import type { LeaveTypeRequest, LeaveTypeResponse, SubPerson, SubstituteOverview } from "@/lib/hr-people-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";

const COMPANY = "__company";

/** Leave types per company or branch (`PUT /hr/leave-types/{code}`) and the yearly carry-over. */
export function LeaveTypesPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches } = useBranches();
  const canEdit = useAccess()("hr.people");
  const [scope, setScope] = useState(COMPANY);
  const branchId = scope === COMPANY ? undefined : scope;
  const [editing, setEditing] = useState<LeaveTypeResponse | "new" | null>(null);
  const [carryYear, setCarryYear] = useState(String(new Date().getFullYear()));
  const [carrying, setCarrying] = useState(false);
  const q = useQuery({
    queryKey: ["hr-leave-types", tenantId, branchId ?? null],
    queryFn: () => api.get<LeaveTypeResponse[]>(`/hr/leave-types${query({ branchId })}`),
  });
  const current = editing && editing !== "new" ? editing : null;
  const reload = () => void queryClient.invalidateQueries({ queryKey: ["hr-leave-types", tenantId] });

  const carryOver = async () => {
    if (!window.confirm(`Carry unused days from ${Number(carryYear) - 1} into ${carryYear}${branchId ? " for this branch" : ""}? Types with a carry-over limit only.`)) return;
    setCarrying(true);
    try {
      const r = await api.post<{ created: number }>(`/hr/leave-carry-over${query({ branchId, year: carryYear })}`);
      toast.success(`Carry-over done: ${r?.created ?? 0} balance(s) added`);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not carry the days over."));
    } finally {
      setCarrying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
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

      <HrSection
        title="Leave types"
        hint="Days per year empty: the days are not counted. Paid out: unused days are paid in the final settlement."
        action={
          canEdit && !editing ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" />
              Add type
            </Button>
          ) : null
        }
      >
        {editing && (
          <div className="rounded-xl bg-bg p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-heading">{current ? `Edit ${current.name}` : "New leave type"}</p>
              <button type="button" aria-label="Close" onClick={() => setEditing(null)} className="text-muted hover:text-heading">
                <X className="h-4 w-4" />
              </button>
            </div>
            <OpsForm
              key={current?.code ?? "new"}
              submitLabel={current ? "Save" : "Add type"}
              fields={[
                ...(current ? [] : [{ name: "code", label: "Code", required: true, placeholder: "e.g. STUDY" }]),
                { name: "name", label: "Name", required: true, defaultValue: current?.name ?? "" },
                { name: "daysPerYear", label: "Days per year", type: "number" as const, min: 0, max: 366, step: "0.5", defaultValue: current?.daysPerYear != null ? String(current.daysPerYear) : "" },
                { name: "carryOverMax", label: "Most days carried to next year", type: "number" as const, min: 0, max: 366, step: "0.5", defaultValue: current?.carryOverMax != null ? String(current.carryOverMax) : "" },
                { name: "paid", label: "Paid leave", type: "checkbox" as const, defaultValue: !current || current.paid ? "true" : "" },
                { name: "encashable", label: "Unused days paid out when leaving", type: "checkbox" as const, defaultValue: current?.encashable ? "true" : "" },
              ]}
              validate={(v) => ({
                code: !current && v.code && !/^[A-Za-z0-9_-]{1,40}$/.test(v.code) ? "Letters, digits, _ or -" : undefined,
                name: v.name.length > 100 ? "At most 100 characters" : undefined,
              })}
              onSubmit={async (v) => {
                const code = current?.code ?? v.code.trim().toUpperCase();
                const body: LeaveTypeRequest = {
                  name: v.name.trim(),
                  paid: v.paid === "true",
                  daysPerYear: v.daysPerYear ? Number(v.daysPerYear) : undefined,
                  carryOverMax: v.carryOverMax ? Number(v.carryOverMax) : undefined,
                  encashable: v.encashable === "true",
                  active: true,
                };
                try {
                  await api.put(`/hr/leave-types/${encodeURIComponent(code)}${query({ branchId })}`, body);
                  toast.success("Leave type saved");
                  setEditing(null);
                  reload();
                  return true;
                } catch (e) {
                  toast.error(apiErrorMessage(e, "Could not save the leave type."));
                  return false;
                }
              }}
            />
          </div>
        )}
        <QueryState q={q} empty={!q.data?.length} emptyText="No leave types.">
          <ul className="space-y-2 text-sm">
            {(q.data ?? []).map((t) => (
              <li key={t.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                <div>
                  <p className="font-medium text-heading">
                    {t.name} <span className="text-xs text-muted">· {t.code}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {t.daysPerYear != null ? `${t.daysPerYear} days a year` : "Days not counted"}
                    {t.carryOverMax ? ` · up to ${t.carryOverMax} carried over` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={t.paid ? "success" : "secondary"}>{t.paid ? "Paid" : "Unpaid"}</Badge>
                  {t.encashable && <Badge variant="info">Paid out</Badge>}
                  {canEdit && (
                    <>
                      <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setEditing(t)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          if (!window.confirm(`Switch off ${t.name}? Staff can no longer ask for it.`)) return;
                          try {
                            await api.put(`/hr/leave-types/${encodeURIComponent(t.code)}${query({ branchId })}`, {
                              name: t.name,
                              paid: t.paid,
                              daysPerYear: t.daysPerYear ?? undefined,
                              carryOverMax: t.carryOverMax ?? undefined,
                              encashable: t.encashable,
                              active: false,
                            });
                            toast.success(`${t.name} switched off`);
                            reload();
                          } catch (e) {
                            toast.error(apiErrorMessage(e, "Could not switch the type off."));
                          }
                        }}
                      >
                        Switch off
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </QueryState>
      </HrSection>

      {canEdit && (
        <HrSection title="Carry over unused days" hint="Moves unused days of last year into the chosen year, up to each type's carry-over limit. Run it once a year.">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <Label htmlFor="carryYear">Into year</Label>
              <Input id="carryYear" type="number" min={2000} max={2100} className="mt-1 w-28" value={carryYear} onChange={(e) => setCarryYear(e.target.value)} />
            </div>
            <Button disabled={carrying || !/^\d{4}$/.test(carryYear)} onClick={() => void carryOver()}>
              {carrying ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Carry over
            </Button>
          </div>
        </HrSection>
      )}
    </div>
  );
}

/** Who is away today and who can cover (`GET /hr/substitutes`, `PUT /hr/substitutes`). */
export function SubstitutesPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const selected = useBranchFilter();
  const { branches } = useBranches();
  const [branchId, setBranchId] = useState(selected ?? branches[0]?.code ?? "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [pick, setPick] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const queryKey = ["hr-substitutes", tenantId, branchId, date];
  const q = useQuery({
    queryKey,
    queryFn: () => api.get<SubstituteOverview>(`/hr/substitutes${query({ branchId: branchId || undefined, date })}`),
    enabled: !!date,
  });
  const available = q.data?.available ?? [];

  const assign = async (absent: SubPerson) => {
    const sub = pick[absent.staffMemberId];
    if (!sub) return;
    setBusy(absent.staffMemberId);
    try {
      const classroomId = absent.classroomId && /^\d+$/.test(absent.classroomId) ? Number(absent.classroomId) : undefined;
      const r = await api.put<SubstituteOverview>("/hr/substitutes", {
        absentStaffId: absent.staffMemberId,
        substituteStaffId: Number(sub),
        date,
        classroomId,
      });
      queryClient.setQueryData(queryKey, r);
      toast.success("Substitute assigned");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not assign the substitute."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <HrSection title="Cover for absent staff" hint="Staff on leave or not checked in, and colleagues who are free to cover.">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label>Branch</Label>
          <Select value={branchId} onValueChange={setBranchId}>
            <SelectTrigger className="mt-1 w-52"><SelectValue placeholder="Choose a branch" /></SelectTrigger>
            <SelectContent>
              {branches.map((b) => (
                <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="subDate">Date</Label>
          <Input id="subDate" type="date" className="mt-1 w-44" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <QueryState q={q} empty={!q.data?.absences?.length} emptyText="Nobody is away on this day.">
        <ul className="space-y-2 text-sm">
          {(q.data?.absences ?? []).map((a) => (
            <li key={a.absent.staffMemberId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
              <div>
                <p className="font-medium text-heading">{a.absent.name}</p>
                <p className="text-xs text-muted">
                  {[a.absent.designation, a.absent.classroomId, a.reason === "ON_LEAVE" ? "On leave" : a.reason === "NOT_ARRIVED" ? "Not checked in" : a.reason]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {a.substitute ? (
                <Badge variant="success">
                  <UserCheck className="mr-1 inline h-3 w-3" />
                  {a.substitute.name}
                </Badge>
              ) : available.length ? (
                <div className="flex items-center gap-2">
                  <Select value={pick[a.absent.staffMemberId] ?? ""} onValueChange={(v) => setPick({ ...pick, [a.absent.staffMemberId]: v })}>
                    <SelectTrigger className="h-8 w-52"><SelectValue placeholder="Choose who covers" /></SelectTrigger>
                    <SelectContent>
                      {available.map((p) => (
                        <SelectItem key={p.staffMemberId} value={String(p.staffMemberId)}>
                          {p.name}
                          {p.designation ? ` · ${p.designation}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="sm" disabled={!pick[a.absent.staffMemberId] || busy === a.absent.staffMemberId} onClick={() => void assign(a.absent)}>
                    {busy === a.absent.staffMemberId && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Assign
                  </Button>
                </div>
              ) : (
                <Badge variant="warning">Nobody free</Badge>
              )}
            </li>
          ))}
        </ul>
      </QueryState>
    </HrSection>
  );
}
