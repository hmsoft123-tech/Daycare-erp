"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  PAYMENT_METHODS,
  money,
  needsReference,
  newIdempotencyKey,
  type ApiChallan,
  type ApiPayment,
  type PaymentMethod,
  type PaymentRequest,
} from "@/lib/billing-api";

type Props = {
  open: boolean;
  studentId: string;
  /** Challans to pay, in this order. Empty: the oldest open challans are paid first. */
  challans: ApiChallan[];
  /** Currency of the payment; empty uses the school's */
  currency?: string;
  onClose: () => void;
  onPaid: (payment: ApiPayment) => void;
};

/**
 * `POST /payments` with an `Idempotency-Key`: one key per payment attempt, kept when
 * the user clicks again or the network fails (so nobody pays twice), and replaced
 * when the form changes, because a changed form is a different payment.
 */
export function RecordPaymentModal({ open, studentId, challans, currency, onClose, onPaid }: Props) {
  const api = useApiClient();
  const due = challans.reduce((t, c) => t + (c.outstanding ?? 0), 0);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const key = useRef(newIdempotencyKey());

  useEffect(() => {
    if (!open) return;
    setAmount(due > 0 ? String(Math.round(due * 100) / 100) : "");
    setMethod("CASH");
    setReference("");
    setNotes("");
    setErrors({});
    key.current = newIdempotencyKey();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** Any change makes it a new payment, with a new key. */
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    key.current = newIdempotencyKey();
    set(v);
  };

  const n = Number(amount);
  const credit = due > 0 && n > due ? n - due : 0;

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!amount.trim() || !Number.isFinite(n) || n < 0.01) next.amount = "Enter an amount";
    else if (Math.round(n * 100) !== n * 100) next.amount = "At most 2 decimal places";
    if (needsReference(method) && !reference.trim()) next.reference = "Required for this method";
    setErrors(next);
    if (Object.keys(next).length || busy) return;

    setBusy(true);
    try {
      const body: PaymentRequest = {
        studentId: Number(studentId),
        challanNumbers: challans.length ? challans.map((c) => c.challanNumber) : undefined,
        amount: n,
        currency,
        method,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      };
      const payment = await api.post<ApiPayment>("/payments", body, { headers: { "Idempotency-Key": key.current } });
      toast.success(
        `Payment received · receipt ${payment.receiptNumber ?? payment.id}` +
          ((payment.credited ?? 0) > 0 ? ` · ${money(payment.credited, payment.currency)} added as credit` : "")
      );
      key.current = newIdempotencyKey();
      onPaid(payment);
    } catch (e) {
      // The key stays: sending the same payment again cannot pay twice.
      toast.error(apiErrorMessage(e, "Could not record the payment."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal open={open} onClose={busy ? () => {} : onClose} closeOnBackdrop={!busy}>
      <div className="border-b border-[#F1F3F5] px-6 py-5">
        <h2 className="font-heading text-lg font-bold text-heading">Take a payment</h2>
        <p className="mt-1 text-sm text-muted">
          {challans.length
            ? `${challans.map((c) => c.challanNumber).join(", ")} · ${money(due, currency)} to pay`
            : "Pays the oldest open challans first. Anything left becomes credit."}
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="payAmount">Amount{currency ? ` (${currency})` : ""}</Label>
            <Input
              id="payAmount"
              className="mt-1"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(e) => edit(setAmount)(e.target.value)}
            />
            {errors.amount ? (
              <p className="mt-1 text-xs text-danger">{errors.amount}</p>
            ) : due > 0 && n > 0 && n < due ? (
              <p className="mt-1 text-[11px] text-muted">Part payment: {money(due - n, currency)} stays open.</p>
            ) : credit > 0 ? (
              <p className="mt-1 text-[11px] text-muted">{money(credit, currency)} more than due becomes credit.</p>
            ) : null}
          </div>
          <div>
            <Label>Method</Label>
            <Select value={method} onValueChange={(v) => edit(setMethod)(v as PaymentMethod)}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="payRef">Reference{needsReference(method) ? "" : " (optional)"}</Label>
            <Input
              id="payRef"
              className="mt-1"
              maxLength={255}
              placeholder={method === "CHEQUE" ? "Cheque number" : method === "CASH" ? "" : "Transaction id"}
              value={reference}
              onChange={(e) => edit(setReference)(e.target.value)}
            />
            {errors.reference && <p className="mt-1 text-xs text-danger">{errors.reference}</p>}
          </div>
        </div>
        <div>
          <Label htmlFor="payNotes">Notes (optional)</Label>
          <Textarea
            id="payNotes"
            className="mt-1"
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => edit(setNotes)(e.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        <Button variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={busy} onClick={() => void submit()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Record payment
        </Button>
      </div>
    </ModalPortal>
  );
}
