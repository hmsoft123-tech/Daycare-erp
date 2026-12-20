"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, RefreshCw, Undo2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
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
import { useCan } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  LEDGER_TYPE_LABELS,
  balancePath,
  type AdvancePaymentRequest,
  type ApiStudentBalance,
} from "@/lib/students-api";
import {
  ADJUSTMENT_LABELS,
  PAYMENT_METHODS,
  paymentMethodLabel,
  type AdjustmentRequest,
  type ApiAdjustment,
  type PaymentMethod,
} from "@/lib/billing-api";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

const NO_METHOD = "__none";

/** Adjustments asked for from this panel; credit notes and reversals start from a challan or a payment. */
type BalanceAdjustment = Extract<AdjustmentRequest["type"], "REFUND" | "CORRECTION">;

/**
 * Student credit balance: `GET /fees/students/{id}/balance` (balance + ledger,
 * newest first). Staff record an advance payment here (`POST` balance, positive
 * `ADVANCE_PAYMENT` only). Refunds and corrections are requests to
 * `POST /fee-adjustments`: nothing changes until a second person approves them.
 * The balance shown is always the server's, never summed in the browser.
 */
export function StudentBalancePanel({ studentId }: { studentId: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const canRecord = useCan("fees.balance");
  const canAdjust = useCan("fees.adjust");

  const queryKey = ["student-balance", studentId];
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () => api.get<ApiStudentBalance>(balancePath(studentId)),
  });
  const balance = data?.currentBalance ?? 0;
  const currency = data?.currency || undefined;
  const money = (n: number) => formatCurrency(n, currency);
  const signed = (n: number) => `${n < 0 ? "−" : "+"}${money(Math.abs(n))}`;
  const ledger = data?.ledger ?? [];

  /* ── Advance payment ── */
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>(NO_METHOD);
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const openAdvance = () => {
    setAmount("");
    setMethod(NO_METHOD);
    setDescription("");
    setErrors({});
    setConfirming(false);
    setAdvanceOpen(true);
  };

  const reviewAdvance = () => {
    const next: Record<string, string> = {};
    const n = Number(amount);
    if (!amount.trim() || !Number.isFinite(n) || n <= 0) next.amount = "Enter an amount above 0";
    else if (Math.round(n * 100) !== n * 100) next.amount = "At most 2 decimal places";
    setErrors(next);
    if (!Object.keys(next).length) setConfirming(true);
  };

  const submitAdvance = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const body: AdvancePaymentRequest = {
        amount: Number(amount),
        transactionType: "ADVANCE_PAYMENT",
        paymentMethod: method === NO_METHOD ? undefined : (method as PaymentMethod),
        description: description.trim() || undefined,
      };
      const r = await api.post<ApiStudentBalance>(balancePath(studentId), body);
      toast.success(`Advance recorded. Balance is now ${formatCurrency(r?.currentBalance ?? 0, r?.currency || currency)}.`);
      setAdvanceOpen(false);
      if (r) queryClient.setQueryData(queryKey, r);
      void queryClient.invalidateQueries({ queryKey });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not record the advance payment."));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  /* ── Refund / correction request ── */
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjType, setAdjType] = useState<BalanceAdjustment>("REFUND");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjMethod, setAdjMethod] = useState<PaymentMethod>("CASH");
  const [adjChallan, setAdjChallan] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [adjErrors, setAdjErrors] = useState<Record<string, string>>({});
  const [adjBusy, setAdjBusy] = useState(false);

  const openAdjustment = () => {
    setAdjType("REFUND");
    setAdjAmount("");
    setAdjMethod("CASH");
    setAdjChallan("");
    setAdjReason("");
    setAdjErrors({});
    setAdjOpen(true);
  };

  const submitAdjustment = async () => {
    const next: Record<string, string> = {};
    const n = Number(adjAmount);
    if (!adjAmount.trim() || !Number.isFinite(n) || n === 0) next.amount = "Enter an amount";
    else if (adjType === "REFUND" && n < 0) next.amount = "A refund is a positive amount";
    else if (Math.round(n * 100) !== n * 100) next.amount = "At most 2 decimal places";
    if (adjReason.trim().length < 3) next.reason = "Say why";
    setAdjErrors(next);
    if (Object.keys(next).length || adjBusy) return;

    setAdjBusy(true);
    try {
      const body: AdjustmentRequest = {
        type: adjType,
        studentId: Number(studentId),
        amount: n,
        currency,
        reason: adjReason.trim(),
        ...(adjType === "REFUND"
          ? { method: adjMethod, challanNumber: adjChallan.trim() || undefined }
          : {}),
      };
      const r = await api.post<ApiAdjustment>("/fee-adjustments", body);
      toast.success(
        `${ADJUSTMENT_LABELS[adjType]} ${r?.adjustmentNumber ?? ""} sent for approval. The balance changes once it is approved.`
      );
      setAdjOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["fee-adjustments"] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not send the request."));
    } finally {
      setAdjBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-heading">
              <Wallet className="h-4 w-4 text-brand-500" />
              Credit balance
            </h3>
            <p className="text-xs text-muted">
              Advance payments and credits. Monthly challan generation deducts available credit automatically.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
              Refresh
            </Button>
            {canAdjust && (
              <Button size="sm" variant="outline" onClick={openAdjustment}>
                <Undo2 className="h-4 w-4" />
                Refund or correction
              </Button>
            )}
            {canRecord && (
              <Button size="sm" onClick={openAdvance}>
                <Plus className="h-4 w-4" />
                Record advance
              </Button>
            )}
          </div>
        </div>

        {isPending ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading balance…
          </p>
        ) : isError ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-danger">{apiErrorMessage(error, "Could not load the balance.")}</span>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            <div className="rounded-2xl bg-bg p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Available credit</p>
              <p className={cn("font-heading text-2xl font-bold", balance < 0 ? "text-danger" : "text-heading")}>
                {money(balance)}
              </p>
              <p className="text-xs text-muted">
                {balance > 0
                  ? "The student has credit — it is applied to the next challan."
                  : balance < 0
                    ? "Negative balance — more has been debited than credited."
                    : "No credit available."}
              </p>
            </div>

            {ledger.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">No ledger entries yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-muted">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Date</th>
                      <th className="py-2 pr-4 font-semibold">Type</th>
                      <th className="py-2 pr-4 font-semibold">Description</th>
                      <th className="py-2 pr-4 font-semibold">Recorded by</th>
                      <th className="py-2 text-right font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5]">
                    {ledger.map((e) => (
                      <tr key={e.id}>
                        <td className="whitespace-nowrap py-2 pr-4 text-xs">
                          {e.createdAt ? formatDate(e.createdAt, "dd MMM yyyy, HH:mm") : "—"}
                        </td>
                        <td className="py-2 pr-4">{e.transactionType ? LEDGER_TYPE_LABELS[e.transactionType] ?? e.transactionType : "—"}</td>
                        <td className="py-2 pr-4 text-xs">
                          {e.description || "—"}
                          {e.challanNumber && <span className="block font-mono text-[11px] text-muted">{e.challanNumber}</span>}
                        </td>
                        <td className="py-2 pr-4 text-xs">{e.recordedBy || "—"}</td>
                        <td className={cn("py-2 text-right font-medium", (e.amount ?? 0) < 0 ? "text-danger" : "text-emerald-700")}>
                          {signed(e.amount ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </CardContent>

      {/* Advance payment */}
      <ModalPortal open={advanceOpen} onClose={busy ? () => {} : () => setAdvanceOpen(false)} closeOnBackdrop={!busy}>
        <div className="border-b border-[#F1F3F5] px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">
            {confirming ? "Confirm advance payment" : "Record advance payment"}
          </h2>
          <p className="mt-1 text-sm text-muted">Current balance {money(balance)}</p>
        </div>
        {confirming ? (
          <div className="space-y-2 px-6 py-5 text-sm">
            <p>
              <span className="text-muted">Amount:</span>{" "}
              <span className="font-bold text-emerald-700">{signed(Number(amount))}</span> (adds credit)
            </p>
            <p>
              <span className="text-muted">Paid by:</span> {method === NO_METHOD ? "Not stated" : paymentMethodLabel(method)}
            </p>
            {description.trim() && (
              <p>
                <span className="text-muted">Description:</span> {description.trim()}
              </p>
            )}
            <p className="pt-2 text-xs text-muted">
              Ledger entries cannot be edited. A mistake needs a correction request, which a second person approves.
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="advanceAmount">Amount{currency ? ` (${currency})` : ""}</Label>
                <Input
                  id="advanceAmount"
                  className="mt-1"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                {errors.amount && <p className="mt-1 text-xs text-danger">{errors.amount}</p>}
              </div>
              <div>
                <Label>Paid by (optional)</Label>
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_METHOD}>Not stated</SelectItem>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="advanceDesc">Description (optional)</Label>
              <Textarea
                id="advanceDesc"
                className="mt-1"
                rows={2}
                maxLength={300}
                placeholder="e.g. Advance paid in cash for December tuition"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        )}
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={busy} onClick={() => (confirming ? setConfirming(false) : setAdvanceOpen(false))}>
            {confirming ? "Back" : "Cancel"}
          </Button>
          {confirming ? (
            <Button disabled={busy} onClick={() => void submitAdvance()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Record advance
            </Button>
          ) : (
            <Button onClick={reviewAdvance}>Review</Button>
          )}
        </div>
      </ModalPortal>

      {/* Refund / correction request */}
      <ModalPortal open={adjOpen} onClose={adjBusy ? () => {} : () => setAdjOpen(false)} closeOnBackdrop={!adjBusy}>
        <div className="border-b border-[#F1F3F5] px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">Ask for a refund or correction</h2>
          <p className="mt-1 text-sm text-muted">
            A second person with approval rights must approve it. Nothing changes before that.
          </p>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Type</Label>
              <Select value={adjType} onValueChange={(v) => setAdjType(v as BalanceAdjustment)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="REFUND">Refund: pay credit or a paid challan back</SelectItem>
                  <SelectItem value="CORRECTION">Correction: change the credit (+ or −)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="adjAmount">Amount{currency ? ` (${currency})` : ""}</Label>
              <Input
                id="adjAmount"
                className="mt-1"
                type="number"
                step="0.01"
                inputMode="decimal"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
              />
              {adjType === "CORRECTION" && <p className="mt-1 text-[11px] text-muted">Negative lowers the credit.</p>}
              {adjErrors.amount && <p className="mt-1 text-xs text-danger">{adjErrors.amount}</p>}
            </div>
            {adjType === "REFUND" && (
              <>
                <div>
                  <Label>Paid back by</Label>
                  <Select value={adjMethod} onValueChange={(v) => setAdjMethod(v as PaymentMethod)}>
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
                <div>
                  <Label htmlFor="adjChallan">Challan number (optional)</Label>
                  <Input
                    id="adjChallan"
                    className="mt-1 font-mono"
                    value={adjChallan}
                    onChange={(e) => setAdjChallan(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-muted">Only to refund a paid challan. Empty refunds credit.</p>
                </div>
              </>
            )}
          </div>
          <div>
            <Label htmlFor="adjReason">Reason</Label>
            <Textarea
              id="adjReason"
              className="mt-1"
              rows={2}
              maxLength={1000}
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
            />
            {adjErrors.reason && <p className="mt-1 text-xs text-danger">{adjErrors.reason}</p>}
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={adjBusy} onClick={() => setAdjOpen(false)}>
            Cancel
          </Button>
          <Button disabled={adjBusy} onClick={() => void submitAdjustment()}>
            {adjBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            Send for approval
          </Button>
        </div>
      </ModalPortal>
    </Card>
  );
}
