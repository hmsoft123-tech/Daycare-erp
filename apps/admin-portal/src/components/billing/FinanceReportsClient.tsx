"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadState, StudentLink } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import { money, query, type OutstandingRow, type ProfitRow } from "@/lib/billing-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";
import { cn } from "@/lib/utils";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const MAX_DAYS = 366;

/**
 * Finance reports (FINANCE_REPORT): profit and loss per branch for a period
 * (`/reports/finance/profit-loss`, the rows without a branch are the totals, one per
 * currency) and unpaid fees by age (`/reports/finance/outstanding`).
 */
export function FinanceReportsClient() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const rangeOk = !!from && !!to && from <= to && (Date.parse(to) - Date.parse(from)) / 86_400_000 <= MAX_DAYS;

  const profit = useQuery({
    queryKey: ["finance-report", "profit", tenantId, branchId, from, to],
    queryFn: () => api.get<ProfitRow[]>(`/reports/finance/profit-loss${query({ branchId, from, to })}`),
    enabled: rangeOk,
  });
  const outstanding = useQuery({
    queryKey: ["finance-report", "outstanding", tenantId, branchId],
    queryFn: () => api.get<OutstandingRow[]>(`/reports/finance/outstanding${query({ branchId })}`),
  });

  const profitRows = profit.data ?? [];
  const branchRows = profitRows.filter((r) => r.branch);
  const totalRows = profitRows.filter((r) => !r.branch);
  const owed = [...(outstanding.data ?? [])].sort((a, b) => (b.over60 ?? 0) - (a.over60 ?? 0) || (b.total ?? 0) - (a.total ?? 0));

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-semibold text-heading">Profit and loss</h2>
              <p className="text-xs text-muted">Fees received less refunds, expenses and salaries. Currencies are never added together.</p>
            </div>
            <div className="flex gap-3">
              <div>
                <Label htmlFor="plFrom">From</Label>
                <Input id="plFrom" type="date" className="mt-1" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="plTo">To</Label>
                <Input id="plTo" type="date" className="mt-1" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
          </div>
          {!rangeOk ? (
            <p className="text-sm text-danger">Pick a start date before the end date, at most a year apart.</p>
          ) : (
            <LoadState query={profit} empty={profitRows.length === 0} emptyText="Nothing received or spent in this period.">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-muted">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Branch</th>
                      <th className="py-2 pr-4 text-right font-semibold">Received</th>
                      <th className="py-2 pr-4 text-right font-semibold">Refunded</th>
                      <th className="py-2 pr-4 text-right font-semibold">Expenses</th>
                      <th className="py-2 pr-4 text-right font-semibold">Salaries</th>
                      <th className="py-2 text-right font-semibold">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5]">
                    {[...branchRows, ...totalRows].map((r, i) => {
                      const total = !r.branch;
                      return (
                        <tr key={`${r.branch ?? "total"}-${r.currency}-${i}`} className={cn(total && "font-semibold text-heading")}>
                          <td className="py-2 pr-4">{total ? `Total${r.currency ? ` · ${r.currency}` : ""}` : r.branch}</td>
                          <td className="py-2 pr-4 text-right">{money(r.received, r.currency)}</td>
                          <td className="py-2 pr-4 text-right">{money(r.refunded, r.currency)}</td>
                          <td className="py-2 pr-4 text-right">{money(r.expenses, r.currency)}</td>
                          <td className="py-2 pr-4 text-right">{money(r.salaries, r.currency)}</td>
                          <td className={cn("py-2 text-right", (r.profit ?? 0) < 0 ? "text-danger" : "text-emerald-700")}>
                            {money(r.profit, r.currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </LoadState>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold text-heading">Unpaid fees by age</h2>
            <p className="text-xs text-muted">Days past the due date. The longest overdue come first.</p>
          </div>
          <LoadState query={outstanding} empty={owed.length === 0} emptyText="No unpaid fees.">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Student</th>
                    <th className="py-2 pr-4 text-right font-semibold">Not due</th>
                    <th className="py-2 pr-4 text-right font-semibold">1–30 days</th>
                    <th className="py-2 pr-4 text-right font-semibold">31–60 days</th>
                    <th className="py-2 pr-4 text-right font-semibold">Over 60</th>
                    <th className="py-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F3F5]">
                  {owed.map((r) => (
                    <tr key={`${r.studentId}-${r.currency}`}>
                      <td className="py-2 pr-4">
                        <StudentLink id={r.studentId} name={r.studentName || `Student #${r.studentId}`} />
                      </td>
                      <td className="py-2 pr-4 text-right">{money(r.notDue, r.currency)}</td>
                      <td className="py-2 pr-4 text-right">{money(r.days1To30, r.currency)}</td>
                      <td className="py-2 pr-4 text-right text-amber-700">{money(r.days31To60, r.currency)}</td>
                      <td className="py-2 pr-4 text-right text-danger">{money(r.over60, r.currency)}</td>
                      <td className="py-2 text-right font-semibold text-heading">{money(r.total, r.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </LoadState>
        </CardContent>
      </Card>
    </div>
  );
}
