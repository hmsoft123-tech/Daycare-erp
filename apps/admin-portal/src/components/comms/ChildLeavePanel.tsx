"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LoadState, Pager, StudentLink } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { PAGE_SIZE, query } from "@/lib/billing-api";
import type { ApiChildLeave, LeaveStatus } from "@/lib/comms-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";
import { cn, formatDate } from "@/lib/utils";

const FILTERS: { id: LeaveStatus | "ALL"; label: string }[] = [
  { id: "PENDING", label: "Waiting" },
  { id: "APPROVED", label: "Approved" },
  { id: "REJECTED", label: "Rejected" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "ALL", label: "All" },
];
const VARIANT = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", CANCELLED: "secondary" } as const;

/**
 * Children's leave requests from parents (STUDENT_CARE): `GET /student-leave-requests`,
 * `POST …/{id}/decision` and `…/{id}/cancel`. Approved days show as leave in attendance.
 */
export function ChildLeavePanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const [status, setStatus] = useState<LeaveStatus | "ALL">("PENDING");
  const [page, setPage] = useState(0);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const q = useQuery({
    queryKey: ["child-leave", tenantId, branchId, status, page],
    queryFn: () =>
      api.get<ApiChildLeave[]>(
        `/student-leave-requests${query({ branchId, status: status === "ALL" ? undefined : status, page, size: PAGE_SIZE })}`
      ),
  });
  const rows = q.data ?? [];

  const act = async (l: ApiChildLeave, action: "approve" | "reject" | "cancel") => {
    if (action === "cancel" && !window.confirm(`Cancel the leave of ${l.studentName ?? "this child"}?`)) return;
    setBusy(l.id);
    try {
      if (action === "cancel") await api.post<ApiChildLeave>(`/student-leave-requests/${l.id}/cancel`);
      else
        await api.post<ApiChildLeave>(`/student-leave-requests/${l.id}/decision`, {
          approve: action === "approve",
          note: notes[l.id]?.trim() || undefined,
        });
      toast.success(action === "approve" ? "Leave approved" : action === "reject" ? "Leave rejected" : "Leave cancelled");
      void queryClient.invalidateQueries({ queryKey: ["child-leave", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save that."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-heading">Children&apos;s leave</h2>
            <p className="text-xs text-muted">Parents ask in the parent app. Approved days count as leave, not absence.</p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-bg p-1">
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
        <LoadState query={q} empty={rows.length === 0} emptyText="No leave requests here.">
          <ul className="space-y-2">
            {rows.map((l) => {
              const st = l.status ?? "PENDING";
              return (
                <li key={l.id} className="rounded-xl border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <StudentLink id={l.studentId} name={l.studentName ?? `Student #${l.studentId ?? "?"}`} />
                      <p className="text-xs text-heading">
                        {l.from ? formatDate(l.from) : "?"}
                        {l.to && l.to !== l.from ? ` to ${formatDate(l.to)}` : ""}
                        {l.reason ? ` · ${l.reason}` : ""}
                      </p>
                      <p className="text-[11px] text-muted">
                        {l.createdAt && `Asked ${formatDate(l.createdAt, "dd MMM, HH:mm")}`}
                        {l.decidedBy && ` · decided by ${l.decidedBy}`}
                        {l.note && ` · “${l.note}”`}
                      </p>
                    </div>
                    <Badge variant={VARIANT[st]}>{FILTERS.find((f) => f.id === st)?.label ?? st}</Badge>
                  </div>
                  {(st === "PENDING" || st === "APPROVED") && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {st === "PENDING" && (
                        <>
                          <Input
                            className="h-8 max-w-xs text-xs"
                            placeholder="Note to the parent (optional)"
                            maxLength={500}
                            value={notes[l.id] ?? ""}
                            onChange={(e) => setNotes((n) => ({ ...n, [l.id]: e.target.value }))}
                          />
                          <Button size="sm" variant="success" disabled={busy === l.id} onClick={() => void act(l, "approve")}>
                            {busy === l.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            Approve
                          </Button>
                          <Button size="sm" variant="outline" disabled={busy === l.id} onClick={() => void act(l, "reject")}>
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      )}
                      <Button size="sm" variant="ghost" disabled={busy === l.id} onClick={() => void act(l, "cancel")}>
                        Cancel leave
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
