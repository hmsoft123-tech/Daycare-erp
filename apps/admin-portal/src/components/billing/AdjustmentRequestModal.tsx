"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  ADJUSTMENT_LABELS,
  money,
  type AdjustmentRequest,
  type ApiAdjustment,
} from "@/lib/billing-api";

/** What the request is about: a credit note lowers a challan, a reversal takes back a whole payment. */
export type AdjustmentTarget =
  | { type: "CREDIT_NOTE"; challanNumber: string; maxAmount?: number; currency?: string | null }
  | { type: "REVERSAL"; paymentId: number; receiptNumber?: string | null; amount?: number; currency?: string | null };

/**
 * `POST /fee-adjustments` for a credit note or a payment reversal. Nothing changes
 * until another person with ADJUSTMENT_APPROVE approves it.
 */
export function AdjustmentRequestModal({
  studentId,
  target,
  onClose,
  onSent,
}: {
  studentId: string;
  target: AdjustmentTarget | null;
  onClose: () => void;
  onSent: (a: ApiAdjustment) => void;
}) {
  const api = useApiClient();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAmount("");
    setReason("");
    setErrors({});
  }, [target]);

  if (!target) return null;
  const currency = target.currency || undefined;

  const submit = async () => {
    const next: Record<string, string> = {};
    const n = Number(amount);
    if (target.type === "CREDIT_NOTE") {
      if (!amount.trim() || !Number.isFinite(n) || n <= 0) next.amount = "Enter an amount";
      else if (target.maxAmount != null && n > target.maxAmount) next.amount = `At most ${money(target.maxAmount, currency)}`;
    }
    if (reason.trim().length < 3) next.reason = "Say why";
    setErrors(next);
    if (Object.keys(next).length || busy) return;

    setBusy(true);
    try {
      const body: AdjustmentRequest =
        target.type === "CREDIT_NOTE"
          ? { type: "CREDIT_NOTE", studentId: Number(studentId), challanNumber: target.challanNumber, amount: n, currency, reason: reason.trim() }
          : { type: "REVERSAL", studentId: Number(studentId), paymentId: target.paymentId, reason: reason.trim() };
      const r = await api.post<ApiAdjustment>("/fee-adjustments", body);
      toast.success(`${ADJUSTMENT_LABELS[target.type]} ${r?.adjustmentNumber ?? ""} sent for approval.`);
      onSent(r);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not send the request."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal open onClose={busy ? () => {} : onClose} closeOnBackdrop={!busy}>
      <div className="border-b border-[#F1F3F5] px-6 py-5">
        <h2 className="font-heading text-lg font-bold text-heading">
          {target.type === "CREDIT_NOTE"
            ? `Credit note for ${target.challanNumber}`
            : `Reverse payment ${target.receiptNumber ?? `#${target.paymentId}`}`}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {target.type === "CREDIT_NOTE"
            ? "Lowers what is left to pay on this challan."
            : `Takes back the whole payment${target.amount != null ? ` of ${money(target.amount, currency)}` : ""}, for example a bounced cheque.`}{" "}
          Another person must approve it before anything changes.
        </p>
      </div>
      <div className="space-y-4 px-6 py-5">
        {target.type === "CREDIT_NOTE" && (
          <div>
            <Label htmlFor="adjNoteAmount">Amount{currency ? ` (${currency})` : ""}</Label>
            <Input
              id="adjNoteAmount"
              className="mt-1"
              type="number"
              min={0}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {errors.amount && <p className="mt-1 text-xs text-danger">{errors.amount}</p>}
          </div>
        )}
        <div>
          <Label htmlFor="adjNoteReason">Reason</Label>
          <Textarea
            id="adjNoteReason"
            className="mt-1"
            rows={2}
            maxLength={1000}
            placeholder={target.type === "REVERSAL" ? "e.g. The cheque was not paid" : "e.g. No lunch for two days"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {errors.reason && <p className="mt-1 text-xs text-danger">{errors.reason}</p>}
        </div>
      </div>
      <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        <Button variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={busy} onClick={() => void submit()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Send for approval
        </Button>
      </div>
    </ModalPortal>
  );
}
