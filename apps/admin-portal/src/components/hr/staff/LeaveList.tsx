"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { daysBetween, leaveTypeLabel } from "@/lib/hr-staff-api";
import { useHrInvalidate, type HrEntry } from "@/lib/hr-lists";
import { formatDate } from "@/lib/utils";

function statusVariant(status: string | null | undefined) {
  const s = (status ?? "").toUpperCase();
  if (s === "APPROVED") return "success" as const;
  if (s === "REJECTED") return "danger" as const;
  if (s === "CANCELLED") return "secondary" as const;
  return "warning" as const;
}

const isPending = (status: string | null | undefined) => !status || status.toUpperCase() === "PENDING";

/** Approve / reject buttons with an optional reason, shared by leave and overtime. */
function Decision({
  onDecide,
  reasonLabel,
}: {
  onDecide: (status: "APPROVED" | "REJECTED", reason?: string) => Promise<void>;
  reasonLabel: string;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const decide = async (status: "APPROVED" | "REJECTED") => {
    setSaving(true);
    try {
      await onDecide(status, reason.trim() || undefined);
      setRejecting(false);
    } finally {
      setSaving(false);
    }
  };

  if (rejecting) {
    return (
      <div className="flex w-full flex-wrap gap-2">
        <Input className="min-w-[200px] flex-1" placeholder={reasonLabel} value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button type="button" size="sm" variant="destructive" disabled={saving} onClick={() => void decide("REJECTED")}>
          Reject
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>
          Cancel
        </Button>
      </div>
    );
  }
  return (
    <>
      <Button type="button" size="sm" variant="success" disabled={saving} onClick={() => void decide("APPROVED")}>
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        Approve
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => setRejecting(true)}>
        <X className="h-3.5 w-3.5" />
        Reject
      </Button>
    </>
  );
}

function StaffLink({ entry }: { entry: HrEntry }) {
  if (!entry.staffId) return <>{entry.staffName}</>;
  return (
    <Link href={`/hr/staff/${entry.staffId}`} className="hover:text-brand-600">
      {entry.staffName}
    </Link>
  );
}

/** Leave requests with approve / reject (`PUT /hr/operations/leaves/{id}/status`). */
export function LeaveList({
  entries,
  canDecide,
  showStaff = false,
  empty = "No leave requests yet.",
}: {
  entries: HrEntry<"leave">[];
  canDecide: boolean;
  showStaff?: boolean;
  empty?: string;
}) {
  const api = useApiClient();
  const invalidate = useHrInvalidate();
  if (!entries.length) return <p className="text-sm text-muted">{empty}</p>;

  return (
    <ul className="space-y-2">
      {entries.map((entry) => {
        const r = entry.record;
        const days = daysBetween(r.startDate, r.endDate);
        return (
          <li key={r.id} className="rounded-xl border border-border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-heading">
                  {showStaff && (
                    <>
                      <StaffLink entry={entry} /> ·{" "}
                    </>
                  )}
                  <span className="capitalize">{leaveTypeLabel(r.leaveType)}</span> leave
                </p>
                <p className="text-xs text-muted">
                  {formatDate(r.startDate)} → {formatDate(r.endDate)} ({days} day{days === 1 ? "" : "s"})
                  {r.reason ? ` · ${r.reason}` : ""}
                </p>
                {r.rejectionReason && <p className="text-xs text-danger">Reason: {r.rejectionReason}</p>}
                {r.approvedBy && <p className="text-[11px] text-muted">By {r.approvedBy}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={statusVariant(r.status)} className="capitalize">
                  {(r.status ?? "pending").toLowerCase()}
                </Badge>
                {canDecide && isPending(r.status) && (
                  <Decision
                    reasonLabel="Reason (optional)"
                    onDecide={async (status, reason) => {
                      try {
                        const qs = new URLSearchParams({ status });
                        if (status === "REJECTED" && reason) qs.set("rejectionReason", reason);
                        await api.put(`/hr/operations/leaves/${r.id}/status?${qs}`);
                        toast.success(status === "APPROVED" ? "Leave approved" : "Leave rejected");
                      } catch (e) {
                        toast.error(apiErrorMessage(e, "Could not update the leave request."));
                      } finally {
                        invalidate();
                      }
                    }}
                  />
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Overtime requests with approve / reject (`PUT /hr/operations/overtime/{id}/status`). */
export function OvertimeList({
  entries,
  canDecide,
  showStaff = false,
  empty = "No overtime requests yet.",
}: {
  entries: HrEntry<"overtime">[];
  canDecide: boolean;
  showStaff?: boolean;
  empty?: string;
}) {
  const api = useApiClient();
  const invalidate = useHrInvalidate();
  if (!entries.length) return <p className="text-sm text-muted">{empty}</p>;

  return (
    <ul className="space-y-2 text-sm">
      {entries.map((entry) => {
        const o = entry.record;
        return (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
            <span>
              {showStaff && (
                <span className="font-semibold text-heading">
                  <StaffLink entry={entry} /> ·{" "}
                </span>
              )}
              {formatDate(o.overtimeDate)} · {o.hoursRequested} h{o.reason ? ` · ${o.reason}` : ""}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant(o.status)} className="capitalize">
                {(o.status ?? "pending").toLowerCase()}
              </Badge>
              {canDecide && isPending(o.status) && (
                <Decision
                  reasonLabel="Note (optional)"
                  onDecide={async (status, notes) => {
                    try {
                      await api.put(`/hr/operations/overtime/${o.id}/status`, { status, notes });
                      toast.success(status === "APPROVED" ? "Overtime approved" : "Overtime rejected");
                    } catch (e) {
                      toast.error(apiErrorMessage(e, "Could not update the overtime request."));
                    } finally {
                      invalidate();
                    }
                  }}
                />
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
