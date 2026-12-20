"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCan } from "@/components/security/Can";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { LoadState, Pager } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { PAGE_SIZE, money, moneyByCurrency, query, type ApiExpense, type ExpenseRequest } from "@/lib/billing-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatDate } from "@/lib/utils";

const CATEGORIES = ["Supplies", "Food", "Rent", "Utilities", "Repairs", "Transport", "Marketing", "Other"];
const COMPANY = "__company";

/** `GET/POST /expenses`, `POST /expenses/{id}/void`. Expenses feed the profit and loss report. */
export function ExpensesClient() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const { branches } = useBranches();
  const canManage = useCan("finance.expenses");
  const [page, setPage] = useState(0);

  const q = useQuery({
    queryKey: ["expenses", tenantId, branchId, page],
    queryFn: () => api.get<ApiExpense[]>(`/expenses${query({ branchId, page, size: PAGE_SIZE })}`),
  });
  const rows = q.data ?? [];
  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: ["expenses"] });
    void queryClient.invalidateQueries({ queryKey: ["finance-report"] });
  };

  const voidExpense = async (e: ApiExpense) => {
    const reason = window.prompt(`Void ${money(e.amount, e.currency)} for “${e.category}”? Give the reason:`);
    if (!reason?.trim()) return;
    try {
      await api.post<ApiExpense>(`/expenses/${e.id}/void`, { reason: reason.trim() });
      toast.success("Expense voided");
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not void the expense."));
    }
  };

  return (
    <div className="space-y-6">
      {canManage && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-heading text-base font-bold text-heading">Add an expense</h2>
            <OpsForm
              submitLabel="Add expense"
              fields={[
                {
                  name: "branchId",
                  label: "Branch",
                  type: "select",
                  options: [{ id: COMPANY, label: "Whole company" }, ...branches.map((b) => ({ id: b.code, label: b.name }))],
                  defaultValue: branchId ?? COMPANY,
                },
                {
                  name: "category",
                  label: "Category",
                  type: "select",
                  options: CATEGORIES.map((c) => ({ id: c, label: c })),
                  required: true,
                  defaultValue: CATEGORIES[0],
                },
                { name: "amount", label: "Amount", type: "number", min: 0, step: "0.01", required: true },
                { name: "expenseDate", label: "Date", type: "date", required: true, defaultValue: new Date().toISOString().slice(0, 10) },
                { name: "vendor", label: "Vendor (optional)" },
                { name: "description", label: "Description (optional)" },
              ]}
              validate={(v) => ({
                amount: !(Number(v.amount) >= 0.01) ? "Enter an amount" : undefined,
                expenseDate: v.expenseDate > new Date().toISOString().slice(0, 10) ? "Cannot be in the future" : undefined,
              })}
              onSubmit={async (v) => {
                const body: ExpenseRequest = {
                  branchId: v.branchId === COMPANY ? undefined : v.branchId,
                  category: v.category,
                  amount: Number(v.amount),
                  expenseDate: v.expenseDate,
                  vendor: v.vendor.trim() || undefined,
                  description: v.description.trim() || undefined,
                };
                try {
                  await api.post<ApiExpense>("/expenses", body);
                  toast.success("Expense added");
                  reload();
                  return true;
                } catch (e) {
                  toast.error(apiErrorMessage(e, "Could not add the expense."));
                  return false;
                }
              }}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold text-heading">Expenses</h2>
            <p className="text-xs text-muted">
              On this page: {moneyByCurrency(rows.filter((e) => !e.voided).map((e) => ({ amount: e.amount, currency: e.currency })))}. A wrong entry
              is voided, never deleted.
            </p>
          </div>
          <LoadState query={q} empty={rows.length === 0} emptyText="No expenses yet.">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Date</th>
                    <th className="py-2 pr-4 font-semibold">Category</th>
                    <th className="py-2 pr-4 font-semibold">Details</th>
                    <th className="py-2 pr-4 font-semibold">Branch</th>
                    <th className="py-2 pr-4 text-right font-semibold">Amount</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F3F5]">
                  {rows.map((e) => (
                    <tr key={e.id} className={e.voided ? "opacity-60" : undefined}>
                      <td className="whitespace-nowrap py-2 pr-4 text-xs">{e.expenseDate ? formatDate(e.expenseDate) : "—"}</td>
                      <td className="py-2 pr-4">{e.category || "—"}</td>
                      <td className="py-2 pr-4 text-xs">
                        {[e.vendor, e.description].filter(Boolean).join(" · ") || "—"}
                        <span className="block text-muted">by {e.createdBy ?? "—"}</span>
                        {e.voided && <span className="block text-danger">Voided: {e.voidReason}</span>}
                      </td>
                      <td className="py-2 pr-4 text-xs">{e.branchId != null ? branchLabel(branches, String(e.branchId)) : "Company"}</td>
                      <td className="py-2 pr-4 text-right font-semibold text-heading">
                        {money(e.amount, e.currency)}
                        {e.voided && <Badge variant="secondary" className="ml-2">Void</Badge>}
                      </td>
                      <td className="py-2 text-right">
                        {canManage && !e.voided && (
                          <Button size="sm" variant="ghost" title="Void" onClick={() => void voidExpense(e)}>
                            <Ban className="h-4 w-4" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={page} count={rows.length} onPage={setPage} />
          </LoadState>
        </CardContent>
      </Card>
    </div>
  );
}
