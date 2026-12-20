"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useCan } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  STUDENT_STATUS_LABELS,
  STUDENT_STATUS_STEPS,
  type ApiStatusChange,
  type ApiStudentStatus,
} from "@/lib/students-api";

const BADGE: Partial<Record<ApiStudentStatus, "success" | "warning" | "danger" | "secondary">> = {
  ACTIVE: "success",
  ENROLLED: "success",
  ON_HOLD: "warning",
  WITHDRAWN: "danger",
};

/**
 * The student's API status with buttons for the allowed next steps only
 * (`POST /students/{id}/status`). The backend refuses other steps with 409.
 */
export function StudentStatusControl({ studentId, status }: { studentId: string; status: ApiStudentStatus | null | undefined }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const canUpdate = useCan("students.update");
  const [target, setTarget] = useState<ApiStudentStatus | null>(null);
  const [reason, setReason] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [busy, setBusy] = useState(false);

  const steps = (status && STUDENT_STATUS_STEPS[status]) || [];

  const open = (to: ApiStudentStatus) => {
    setTarget(to);
    setReason("");
    setEffectiveDate("");
  };

  const submit = async () => {
    if (!target || busy) return;
    setBusy(true);
    try {
      await api.post<ApiStatusChange>(`/students/${encodeURIComponent(studentId)}/status`, {
        status: target,
        reason: reason.trim() || undefined,
        effectiveDate: effectiveDate || undefined,
      });
      toast.success(`Status changed to ${STUDENT_STATUS_LABELS[target]}.`);
      setTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["student", studentId] });
      void queryClient.invalidateQueries({ queryKey: ["students"] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not change the status."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status && (
        <Badge variant={BADGE[status] ?? "secondary"}>{STUDENT_STATUS_LABELS[status] ?? status}</Badge>
      )}
      {canUpdate &&
        steps.map((to) => (
          <Button key={to} size="sm" variant="outline" onClick={() => open(to)}>
            {STUDENT_STATUS_LABELS[to]}
          </Button>
        ))}

      <ModalPortal open={!!target} onClose={busy ? () => {} : () => setTarget(null)} closeOnBackdrop={!busy}>
        <div className="border-b border-[#F1F3F5] px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">
            Change status to {target ? STUDENT_STATUS_LABELS[target] : ""}?
          </h2>
          <p className="mt-1 text-sm text-muted">
            From {status ? STUDENT_STATUS_LABELS[status] : "—"}. The change is kept in the status history.
          </p>
        </div>
        <div className="space-y-4 px-6 py-5">
          <div>
            <Label htmlFor="statusReason">Reason (optional)</Label>
            <Textarea
              id="statusReason"
              className="mt-1"
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="statusDate">Effective date (optional)</Label>
            <Input
              id="statusDate"
              type="date"
              className="mt-1"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-muted">Empty means today.</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Change status
          </Button>
        </div>
      </ModalPortal>
    </div>
  );
}
