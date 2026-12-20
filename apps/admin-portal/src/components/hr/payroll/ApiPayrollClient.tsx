"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, Loader2, Lock, PlayCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { PayslipModal } from "@/components/hr/people/shared";
import type { Payslip } from "@/lib/hr-people-api";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  nextPayrollStatus,
  PAYROLL_ACTION,
  PAYROLL_FLOW,
  PAYROLL_STATUS_LABEL,
  periodLabel,
  toPayrollRow,
  type ApiAdvanceLoan,
  type ApiPayrollRecord,
  type PayrollRow,
  type PayrollStatus,
} from "@/lib/hr-payroll-api";
import type { HrStaffDetail } from "@/lib/hr-staff-api";
import { hrUrl, useHrInvalidate } from "@/lib/hr-lists";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatCurrency, formatDate } from "@/lib/utils";

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  id: String(i + 1),
  label: new Date(2000, i, 1).toLocaleDateString(undefined, { month: "long" }),
}));

const STATUS_VARIANT: Record<PayrollStatus, "secondary" | "warning" | "info" | "success"> = {
  DRAFT: "secondary",
  REVIEW: "warning",
  LOCKED: "info",
  DISBURSED: "success",
};

const n = (v: number | null | undefined) => Number(v ?? 0);

function statusOf(r: PayrollRow): PayrollStatus {
  const s = (r.payrollStatus ?? "DRAFT").toUpperCase() as PayrollStatus;
  return PAYROLL_FLOW.includes(s) ? s : "DRAFT";
}

/** Payroll engine (module 7.6): generate → DRAFT → REVIEW → LOCKED → DISBURSED, plus advance loans. */
export function ApiPayrollClient() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const selectedBranch = useBranchFilter() ?? "";
  const { branches } = useBranches();
  const access = useAccess();
  /** HR_MANAGE: generate and send to review. PAYROLL_APPROVE: lock, pay. Either may read the sheet. */
  const canView = access("hr.payroll");
  const canRun = access("hr.payrollRun");
  const canLock = access("hr.payrollLock");

  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [branchId, setBranchId] = useState(selectedBranch || (branches.length === 1 ? branches[0].code : "ALL"));
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const [slip, setSlip] = useState<{ recordId: number; slip: Payslip } | null>(null);
  const [bulkBusy, setBulkBusy] = useState<PayrollStatus | null>(null);

  const invalidate = useHrInvalidate();
  const apiBranch = branchId === "ALL" ? undefined : branchId;

  const sheet = useQuery({
    queryKey: ["hr-payroll", tenantId, "sheet", apiBranch ?? null, month, year],
    queryFn: () =>
      api.get<ApiPayrollRecord[]>(hrUrl("/hr/governance/payroll", { branchId: apiBranch, month: Number(month), year: Number(year) })),
    enabled: canView,
  });
  const loansQuery = useQuery({
    queryKey: ["hr-payroll", tenantId, "loans", apiBranch ?? null],
    queryFn: () => api.get<ApiAdvanceLoan[]>(hrUrl("/hr/governance/payroll/advance-loan", { branchId: apiBranch })),
    enabled: canRun,
  });
  const loans = useMemo(
    () =>
      (loansQuery.data ?? []).map((l) => {
        const { staffMember, ...rest } = l;
        return { ...rest, staffId: staffMember?.id ?? 0, staffName: staffMember?.fullName ?? "Staff member" };
      }),
    [loansQuery.data]
  );

  const staff = useQuery({
    queryKey: ["hr-staff-list", tenantId, null],
    queryFn: () => api.get<HrStaffDetail[]>("/hr/staff"),
    enabled: canRun,
  });

  const rows = useMemo(
    () => (sheet.data ?? []).map((r) => toPayrollRow(r)).sort((a, b) => a.staffName.localeCompare(b.staffName)),
    [sheet.data]
  );

  /** One total per currency: amounts in different currencies are never added up. */
  const totals = useMemo(() => {
    const by = new Map<string, { count: number; base: number; overtime: number; deductions: number; gross: number; net: number }>();
    for (const r of rows) {
      const key = r.currency ?? "";
      const t = by.get(key) ?? { count: 0, base: 0, overtime: 0, deductions: 0, gross: 0, net: 0 };
      by.set(key, {
        count: t.count + 1,
        base: t.base + n(r.baseSalary),
        overtime: t.overtime + n(r.overtimeAmount),
        deductions: t.deductions + n(r.advancesDeducted) + n(r.otherDeductions) + n(r.taxDeducted),
        gross: t.gross + n(r.grossPayable),
        net: t.net + n(r.netPayable),
      });
    }
    return [...by.entries()].map(([currency, t]) => ({ currency: currency || undefined, ...t }));
  }, [rows]);

  const counts = useMemo(() => {
    const c: Record<PayrollStatus, number> = { DRAFT: 0, REVIEW: 0, LOCKED: 0, DISBURSED: 0 };
    for (const r of rows) c[statusOf(r)]++;
    return c;
  }, [rows]);

  /** The API refuses (409) to regenerate a month once any record is locked or disbursed. */
  const sheetClosed = counts.LOCKED + counts.DISBURSED > 0;
  const generateBlocked =
    branchId === "ALL"
      ? "Choose one branch to generate its salary sheet."
      : sheetClosed
        ? "This month has locked or disbursed records, so its sheet can no longer be regenerated."
        : null;

  /** REVIEW needs HR_MANAGE; LOCKED and DISBURSED need PAYROLL_APPROVE (another person than the reviewer, when the school requires two people). */
  const allowed = (to: PayrollStatus) => (to === "LOCKED" || to === "DISBURSED" ? canLock : canRun);

  const generate = async () => {
    if (rows.length && !window.confirm(`${periodLabel(Number(year), Number(month))} already has a sheet. Generate again to pick up salary or loan changes?`)) return;
    setGenerating(true);
    try {
      const res = await api.post<ApiPayrollRecord[]>("/hr/governance/payroll/generate", {
        branchId,
        month: Number(month),
        year: Number(year),
      });
      const list = res ?? [];
      toast.success(list.length ? `Payroll sheet ready: ${list.length} staff` : "No active staff with a salary for this period");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not generate payroll."));
    } finally {
      setGenerating(false);
      invalidate();
    }
  };

  /** Moves the whole branch in one call (`PUT /hr/governance/payroll/workflow`). */
  const advanceBranch = async (targets: PayrollRow[], to: PayrollStatus) => {
    if (branchId === "ALL") return advance(targets, to);
    if (to === "LOCKED" && !window.confirm(`Lock all ${targets.length} record(s) of this branch? Pay and deductions can no longer change.`)) return;
    if (to === "DISBURSED" && !window.confirm(`Mark all ${targets.length} record(s) of this branch as paid out?`)) return;
    setBulkBusy(to);
    try {
      const res = await api.put<ApiPayrollRecord[]>("/hr/governance/payroll/workflow", {
        branchId,
        month: Number(month),
        year: Number(year),
        status: to,
      });
      toast.success(`${res?.length ?? targets.length} record(s) → ${PAYROLL_STATUS_LABEL[to]}`);
    } catch (e) {
      toast.error(apiErrorMessage(e, `Could not move the branch to ${PAYROLL_STATUS_LABEL[to]}.`));
    } finally {
      setBulkBusy(null);
      invalidate();
    }
  };

  const openPayslip = async (r: PayrollRow) => {
    try {
      setSlip({ recordId: r.id, slip: await api.get<Payslip>(`/hr/governance/payroll/${r.id}/payslip`) });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not load the payslip."));
    }
  };

  const advance = async (targets: PayrollRow[], to: PayrollStatus, confirmText?: string) => {
    if (!targets.length) return;
    if (confirmText && !window.confirm(confirmText)) return;
    if (!confirmText && to === "LOCKED" && !window.confirm(`Lock ${targets.length} record(s)? Base pay and deductions can no longer change.`)) return;
    if (!confirmText && to === "DISBURSED" && !window.confirm(`Mark ${targets.length} record(s) as paid out?`)) return;
    setBusy((b) => new Set([...b, ...targets.map((t) => t.id)]));
    let ok = 0;
    let lastError: unknown;
    for (const r of targets) {
      try {
        await api.put<ApiPayrollRecord>(`/hr/governance/payroll/${r.id}/workflow?targetStatus=${to}`);
        ok++;
      } catch (e) {
        lastError = e;
      }
    }
    setBusy((b) => {
      const next = new Set(b);
      targets.forEach((t) => next.delete(t.id));
      return next;
    });
    invalidate();
    if (ok) toast.success(`${ok} record(s) → ${PAYROLL_STATUS_LABEL[to]}`);
    if (lastError) toast.error(apiErrorMessage(lastError, `${targets.length - ok} record(s) could not move to ${PAYROLL_STATUS_LABEL[to]}.`));
  };

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(String);
  const activeStaff = (staff.data ?? []).filter((s) => !["RESIGNED", "TERMINATED"].includes(s.status)).sort((a, b) => a.fullName.localeCompare(b.fullName));

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label>Month</Label>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger className="mt-1 w-[150px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Year</Label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="mt-1 w-[110px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {years.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Branch</Label>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger className="mt-1 w-[200px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All branches</SelectItem>
                  {branches.map((b) => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {canRun && (
              <Button type="button" onClick={() => void generate()} disabled={generating || !!generateBlocked || sheet.isPending}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
                Generate salary sheet
              </Button>
            )}
          </div>
          {canRun && generateBlocked && <p className="text-xs font-semibold text-[#B76E00]">{generateBlocked}</p>}
          <p className="text-xs text-muted">
            Generating pulls each active staff member&apos;s salary (people on probation too), with allowances, tax, approved
            overtime and this month&apos;s advance-loan instalment. The sheet goes Draft → In review → Locked → Disbursed.
            Locking, reopening and paying need payroll approval rights, by someone other than the reviewer (unless the
            school turned the two-person rule off in Settings → HR). Once locked, pay and deductions cannot change.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-bold text-heading">{periodLabel(Number(year), Number(month))}</h2>
              <p className="text-xs text-muted">
                {PAYROLL_FLOW.map((s) => `${PAYROLL_STATUS_LABEL[s]} ${counts[s]}`).join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["REVIEW", "LOCKED", "DISBURSED"] as PayrollStatus[]).map((to) => {
                const from = PAYROLL_FLOW[PAYROLL_FLOW.indexOf(to) - 1];
                const targets = rows.filter((r) => statusOf(r) === from);
                if (!targets.length || !allowed(to)) return null;
                return (
                  <Button key={to} type="button" size="sm" variant="outline" disabled={bulkBusy !== null} onClick={() => void advanceBranch(targets, to)}>
                    {bulkBusy === to && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {PAYROLL_ACTION[to]} all {PAYROLL_STATUS_LABEL[from].toLowerCase()} ({targets.length})
                  </Button>
                );
              })}
            </div>
          </div>

          {sheet.isPending ? (
            <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Loading sheet…</p>
          ) : sheet.isError ? (
            <p className="py-6 text-center text-sm text-danger">{apiErrorMessage(sheet.error, "Could not load the payroll sheet.")}</p>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No sheet for this period yet. Choose the month and generate it.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted">
                    <th className="pb-2">Employee</th>
                    <th className="pb-2 text-right">Days</th>
                    <th className="pb-2 text-right">Base</th>
                    <th className="pb-2 text-right">Overtime</th>
                    <th className="pb-2 text-right">Advance</th>
                    <th className="pb-2 text-right">Other</th>
                    <th className="pb-2 text-right">Tax</th>
                    <th className="pb-2 text-right">Gross</th>
                    <th className="pb-2 text-right">Net pay</th>
                    <th className="pb-2 pl-4">Status</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const status = statusOf(r);
                    const next = nextPayrollStatus(status);
                    const who =
                      status === "DISBURSED" ? r.disbursedBy : status === "LOCKED" ? r.lockedBy : status === "REVIEW" ? r.reviewedBy : null;
                    return (
                      <tr key={r.id} className="border-b border-[#F1F3F5] align-top">
                        <td className="py-3">
                          {r.staffId != null ? (
                            <Link href={`/hr/staff/${r.staffId}`} className="font-medium text-heading hover:text-brand-600">
                              {r.staffName}
                            </Link>
                          ) : (
                            <span className="font-medium text-heading">{r.staffName}</span>
                          )}
                          <p className="text-xs text-muted">
                            {[r.designation, branchLabel(branches, r.branchId)].filter((v) => v && v !== "—").join(" · ")}
                          </p>
                        </td>
                        <td className="py-3 text-right text-xs text-muted">
                          {r.paidDays != null && r.workingDays != null ? `${r.paidDays}/${r.workingDays}` : "—"}
                        </td>
                        <td className="py-3 text-right">{formatCurrency(n(r.baseSalary), r.currency || undefined)}</td>
                        <td className="py-3 text-right">
                          {n(r.overtimeAmount) ? formatCurrency(n(r.overtimeAmount), r.currency || undefined) : "—"}
                          {n(r.overtimeHours) ? <p className="text-[11px] text-muted">{r.overtimeHours} h</p> : null}
                        </td>
                        <td className="py-3 text-right">{n(r.advancesDeducted) ? `−${formatCurrency(n(r.advancesDeducted), r.currency || undefined)}` : "—"}</td>
                        <td className="py-3 text-right">{n(r.otherDeductions) ? `−${formatCurrency(n(r.otherDeductions), r.currency || undefined)}` : "—"}</td>
                        <td className="py-3 text-right">{n(r.taxDeducted) ? `−${formatCurrency(n(r.taxDeducted), r.currency || undefined)}` : "—"}</td>
                        <td className="py-3 text-right">{formatCurrency(n(r.grossPayable), r.currency || undefined)}</td>
                        <td className="py-3 text-right font-semibold text-heading">
                          {formatCurrency(n(r.netPayable), r.currency || undefined)}
                          {n(r.employerCost) ? (
                            <p className="text-[11px] font-normal text-muted">+{formatCurrency(n(r.employerCost), r.currency || undefined)} school</p>
                          ) : null}
                        </td>
                        <td className="py-3 pl-4">
                          <Badge variant={STATUS_VARIANT[status]} className="whitespace-nowrap">
                            {status === "LOCKED" && <Lock className="mr-1 inline h-3 w-3" />}
                            {PAYROLL_STATUS_LABEL[status]}
                          </Badge>
                          {who && <p className="mt-0.5 text-[11px] text-muted">by {who}</p>}
                        </td>
                        <td className="space-x-1 whitespace-nowrap py-3 text-right">
                          <Button type="button" size="sm" variant="ghost" title="Payslip" onClick={() => void openPayslip(r)}>
                            <FileText className="h-3.5 w-3.5" />
                          </Button>
                          {status === "LOCKED" && canLock && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title="Reopen"
                              disabled={busy.has(r.id)}
                              onClick={() => void advance([r], "REVIEW", `Reopen ${r.staffName}'s record? It goes back to review.`)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {next && allowed(next) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy.has(r.id)}
                              onClick={() => void advance([r], next)}
                            >
                              {busy.has(r.id) && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              {PAYROLL_ACTION[next]}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  {totals.map((t) => (
                    <tr key={t.currency ?? "-"} className="text-sm font-semibold text-heading">
                      <td className="pt-3" colSpan={2}>
                        Total ({t.count}){totals.length > 1 && t.currency ? ` · ${t.currency}` : ""}
                      </td>
                      <td className="pt-3 text-right">{formatCurrency(t.base, t.currency)}</td>
                      <td className="pt-3 text-right">{formatCurrency(t.overtime, t.currency)}</td>
                      <td className="pt-3 text-right" colSpan={3}>−{formatCurrency(t.deductions, t.currency)}</td>
                      <td className="pt-3 text-right">{formatCurrency(t.gross, t.currency)}</td>
                      <td className="pt-3 text-right">{formatCurrency(t.net, t.currency)}</td>
                      <td colSpan={2} />
                    </tr>
                  ))}
                </tfoot>
              </table>
            </div>
          )}
          <PayslipModal slip={slip?.slip ?? null} pdfPath={slip ? `/hr/governance/payroll/${slip.recordId}/payslip/pdf` : ""} onClose={() => setSlip(null)} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-heading text-base font-bold text-heading">Advance loans</h2>
            <p className="text-xs text-muted">The monthly instalment is deducted automatically when the salary sheet is generated.</p>
          </div>
          {canRun && (
            <OpsForm
              submitLabel="Record advance"
              disabled={!activeStaff.length}
              fields={[
                {
                  name: "staffMemberId",
                  label: "Staff member",
                  type: "select",
                  required: true,
                  placeholder: staff.isPending ? "Loading staff…" : "Select staff member",
                  options: activeStaff.map((s) => ({ id: String(s.id), label: `${s.fullName}${s.designation ? ` · ${s.designation}` : ""}` })),
                },
                { name: "reason", label: "Reason", placeholder: "e.g. Medical advance" },
                { name: "amount", label: "Amount", type: "number", required: true, min: 1 },
                { name: "monthlyDeduction", label: "Monthly deduction", type: "number", min: 1 },
              ]}
              validate={(v) => {
                const amount = Number(v.amount);
                const monthly = Number(v.monthlyDeduction);
                return {
                  amount: v.amount && amount <= 0 ? "Must be more than 0" : undefined,
                  monthlyDeduction: v.monthlyDeduction && (monthly <= 0 || monthly > amount) ? "Between 1 and the amount" : undefined,
                };
              }}
              onSubmit={async (v) => {
                const member = activeStaff.find((s) => String(s.id) === v.staffMemberId);
                if (!member) return false;
                try {
                  const res = await api.post<ApiAdvanceLoan>("/hr/governance/payroll/advance-loan", {
                    staffMemberId: member.id,
                    branchId: member.branchId || undefined,
                    amount: Number(v.amount),
                    monthlyDeduction: v.monthlyDeduction ? Number(v.monthlyDeduction) : undefined,
                    reason: v.reason || undefined,
                  });
                  void res;
                  invalidate();
                  toast.success(`Advance recorded for ${member.fullName}`);
                  return true;
                } catch (e) {
                  toast.error(apiErrorMessage(e, "Could not record the advance."));
                  return false;
                }
              }}
            />
          )}
          {loansQuery.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
          ) : loansQuery.isError ? (
            <p className="text-sm text-danger">{apiErrorMessage(loansQuery.error, "Could not load advance loans.")}</p>
          ) : !loans.length ? (
            <p className="text-sm text-muted">No advance loans.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {loans.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                  <div>
                    <Link href={`/hr/staff/${l.staffId}`} className="font-medium text-heading hover:text-brand-600">
                      {l.staffName}
                    </Link>
                    <p className="text-xs text-muted">
                      {formatCurrency(l.amount)}
                      {l.monthlyDeduction ? ` · ${formatCurrency(l.monthlyDeduction)}/month` : ""}
                      {l.reason ? ` · ${l.reason}` : ""}
                      {l.disbursedAt ? ` · ${formatDate(l.disbursedAt)}` : ""}
                    </p>
                  </div>
                  <Badge variant={l.isSettled ? "success" : "warning"}>
                    {l.isSettled ? "Settled" : `Balance ${formatCurrency(n(l.balanceRemaining ?? l.amount))}`}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
