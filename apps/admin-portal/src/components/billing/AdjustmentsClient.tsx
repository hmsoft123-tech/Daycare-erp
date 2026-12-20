"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCan } from "@/components/security/Can";
import { LoadState, Pager, StudentLink, useStudentNames } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  ADJUSTMENT_LABELS,
  PAGE_SIZE,
  money,
  paymentMethodLabel,
  query,
  type AdjustmentStatus,
  type ApiAdjustment,
} from "@/lib/billing-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";
import { cn, formatDate } from "@/lib/utils";

const FILTERS: { id: AdjustmentStatus | "ALL"; label: string }[] = [
  { id: "PENDING", label: "Waiting" },
  { id: "APPROVED", label: "Approved" },
  { id: "REJECTED", label: "Rejected" },
  { id: "ALL", label: "All" },
];

const STATUS_VARIANT = { PENDING: "warning", APPROVED: "success", REJECTED: "danger" } as const;

/**
 * Refunds, credit notes, corrections and reversals: `GET /fee-adjustments` and
 * `POST /fee-adjustments/{id}/decision`. Nothing changes before the approval, and
 * the person who asked gets 403 when they try to approve their own request.
 */
export function AdjustmentsClient() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const studentName = useStudentNames(branchId);
  const canDecide = useCan("fees.adjustApprove");
  const [status, setStatus] = useState<AdjustmentStatus | "ALL">("PENDING");
  const [page, setPage] = useState(0);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const q = useQuery({
    queryKey: ["fee-adjustments", tenantId, branchId, status, page],
    queryFn: () =>
      api.get<ApiAdjustment[]>(
        `/fee-adjustments${query({ branchId, status: status === "ALL" ? undefined : status, page, size: PAGE_SIZE })}`
      ),
  });
  const rows = q.data ?? [];

  const decide = async (a: ApiAdjustment, approve: boolean) => {
    if (approve && !window.confirm(`Approve ${ADJUSTMENT_LABELS[a.type ?? "CORRECTION"].toLowerCase()} ${a.adjustmentNumber ?? ""}? It changes the student's account at once.`))
      return;
    setBusy(a.id);
    try {
      await api.post<ApiAdjustment>(`/fee-adjustments/${a.id}/decision`, { approve, note: notes[a.id]?.trim() || undefined });
      toast.success(approve ? "Approved" : "Rejected");
      void queryClient.invalidateQueries({ queryKey: ["fee-adjustments"] });
      if (a.studentId != null)
        for (const k of ["student-challans", "student-payments", "student-balance"])
          void queryClient.invalidateQueries({ queryKey: [k, String(a.studentId)] });
    } catch (e) {
      const forbidden = (e as { status?: number } | null)?.status === 403;
      toast.error(forbidden ? "You asked for this one, so another person must decide it." : apiErrorMessage(e, "Could not save the decision."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-heading">Refunds and corrections</h2>
            <p className="text-xs text-muted">
              Ask for these on the student&apos;s Balance or Fees &amp; payments tab. A second person approves them here.
            </p>
          </div>
          <div className="flex gap-1 rounded-xl bg-bg p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setStatus(f.id);
                  setPage(0);
                }}
                className={cn("rounded-lg px-3 py-1 text-xs font-semibold", status === f.id ? "bg-surface text-heading shadow-sm" : "text-muted")}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <LoadState query={q} empty={rows.length === 0} emptyText="No requests here.">
          <ul className="space-y-2">
            {rows.map((a) => {
              const pending = a.status === "PENDING";
              return (
                <li key={a.id} className="rounded-xl border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-heading">
                        {ADJUSTMENT_LABELS[a.type ?? "CORRECTION"] ?? a.type}{" "}
                        <span className="font-mono text-xs font-normal text-muted">{a.adjustmentNumber}</span>
                      </p>
                      <p className="text-xs text-muted">
                        <StudentLink id={a.studentId} name={studentName(a.studentId)} />
                        {a.amount != null && ` · ${money(a.amount, a.currency)}`}
                        {a.method && ` · ${paymentMethodLabel(a.method)}`}
                        {a.paymentId != null && ` · payment #${a.paymentId}`}
                        {a.challanId != null && ` · challan #${a.challanId}`}
                      </p>
                      {a.reason && <p className="mt-1 text-xs text-heading">{a.reason}</p>}
                      <p className="mt-1 text-[11px] text-muted">
                        Asked by {a.requestedBy ?? "—"}
                        {a.decidedBy && ` · decided by ${a.decidedBy}`}
                        {a.decidedAt && ` on ${formatDate(a.decidedAt)}`}
                        {a.decisionNote && ` · “${a.decisionNote}”`}
                      </p>
                    </div>
                    <Badge variant={STATUS_VARIANT[a.status ?? "PENDING"]}>
                      {FILTERS.find((f) => f.id === a.status)?.label ?? a.status}
                    </Badge>
                  </div>
                  {canDecide && pending && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Input
                        className="h-8 max-w-xs text-xs"
                        placeholder="Note (optional)"
                        maxLength={1000}
                        value={notes[a.id] ?? ""}
                        onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))}
                      />
                      <Button size="sm" variant="success" disabled={busy === a.id} onClick={() => void decide(a, true)}>
                        {busy === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        Approve
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy === a.id} onClick={() => void decide(a, false)}>
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Pager page={page} count={rows.length} onPage={setPage} />
        </LoadState>
      </CardContent>
    </Card>
  );
}
