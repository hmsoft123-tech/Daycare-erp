"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileMinus, Loader2, Plus, Receipt, RefreshCw, Undo2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useCan } from "@/components/security/Can";
import { RecordPaymentModal } from "@/components/billing/RecordPaymentModal";
import { AdjustmentRequestModal, type AdjustmentTarget } from "@/components/billing/AdjustmentRequestModal";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  CHALLAN_STATUS_LABEL,
  CHARGE_TYPE_LABEL,
  challanPdfPath,
  downloadPdf,
  isOpenChallan,
  money,
  moneyByCurrency,
  paymentMethodLabel,
  receiptPdfPath,
  type ApiChallan,
  type ApiCharge,
  type ApiPayment,
} from "@/lib/billing-api";
import { cn, formatDate } from "@/lib/utils";

function challanBadge(c: ApiChallan) {
  if (c.status === "PAID") return <Badge variant="success">Paid</Badge>;
  if (c.status === "CANCELLED") return <Badge variant="secondary">Cancelled</Badge>;
  const label = c.status ? CHALLAN_STATUS_LABEL[c.status] : "Unpaid";
  return (
    <span className="flex flex-wrap gap-1">
      <Badge variant="warning">{label}</Badge>
      {c.overdue && <Badge variant="danger">Overdue</Badge>}
    </span>
  );
}

function Section({ title, icon, actions, children }: { title: string; icon: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold text-heading">
            {icon}
            {title}
          </h3>
          <div className="flex flex-wrap gap-2">{actions}</div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function ListState({ query, empty, children }: { query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }; empty: boolean; children: React.ReactNode }) {
  if (query.isPending)
    return (
      <p className="flex items-center gap-2 py-4 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </p>
    );
  if (query.isError)
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-danger">{apiErrorMessage(query.error, "Could not load this list.")}</span>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  if (empty) return <p className="py-3 text-center text-sm text-muted">Nothing here yet.</p>;
  return <>{children}</>;
}

/**
 * A student's challans, payments and extra charges (phase 3): part payments with
 * receipts, challan PDFs, credit notes and reversals (sent for approval), and
 * charges that go on the next challan or are billed now.
 */
export function StudentFeesPanel({ studentId, studentName }: { studentId: string; studentName: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const canPay = useCan("fees.payment");
  const canAdjust = useCan("fees.adjust");
  const canCharge = useCan("fees.challanGenerate");
  const canCancelCharge = useCan("fees.manage");

  const base = `/students/${encodeURIComponent(studentId)}`;
  const challansQ = useQuery({ queryKey: ["student-challans", studentId], queryFn: () => api.get<ApiChallan[]>(`${base}/challans`) });
  const paymentsQ = useQuery({ queryKey: ["student-payments", studentId], queryFn: () => api.get<ApiPayment[]>(`${base}/payments`) });
  const chargesQ = useQuery({ queryKey: ["student-charges", studentId], queryFn: () => api.get<ApiCharge[]>(`${base}/charges`) });

  const challans = challansQ.data ?? [];
  const payments = paymentsQ.data ?? [];
  const charges = chargesQ.data ?? [];
  const challanById = useMemo(() => new Map(challans.map((c) => [c.id, c.challanNumber])), [challans]);

  const reload = () => {
    for (const k of ["student-challans", "student-payments", "student-charges", "student-balance"])
      void queryClient.invalidateQueries({ queryKey: [k, studentId] });
    void queryClient.invalidateQueries({ queryKey: ["payments"] });
  };

  /* Selection: only open challans of one currency can be paid together. */
  const [selected, setSelected] = useState<string[]>([]);
  const selectedChallans = challans.filter((c) => selected.includes(c.challanNumber));
  const selectedCurrency = selectedChallans[0]?.currency ?? null;
  const toggle = (c: ApiChallan) =>
    setSelected((s) => (s.includes(c.challanNumber) ? s.filter((n) => n !== c.challanNumber) : [...s, c.challanNumber]));

  const [payOpen, setPayOpen] = useState(false);
  const [adjust, setAdjust] = useState<AdjustmentTarget | null>(null);
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);

  const pdf = async (key: string, path: string, name: string) => {
    setPdfBusy(key);
    try {
      await downloadPdf(path, name);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load the PDF.");
    } finally {
      setPdfBusy(null);
    }
  };

  const openTotal = moneyByCurrency(challans.filter(isOpenChallan).map((c) => ({ amount: c.outstanding, currency: c.currency })));

  /* ── Extra charges ── */
  const [chargeOpen, setChargeOpen] = useState(false);
  const [chargeDesc, setChargeDesc] = useState("");
  const [chargeAmount, setChargeAmount] = useState("");
  const [billOpen, setBillOpen] = useState(false);
  const [billDue, setBillDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const openCharges = charges.filter((c) => !c.cancelled && c.challanId == null);

  const addCharge = async () => {
    const n = Number(chargeAmount);
    const next: Record<string, string> = {};
    if (!chargeDesc.trim()) next.desc = "Required";
    if (!Number.isFinite(n) || n < 0.01) next.amount = "Enter an amount";
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    setBusy(true);
    try {
      await api.post<ApiCharge>(`${base}/charges`, { description: chargeDesc.trim(), amount: n });
      toast.success("Charge added. It goes on the next challan.");
      setChargeOpen(false);
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not add the charge."));
    } finally {
      setBusy(false);
    }
  };

  const cancelCharge = async (c: ApiCharge) => {
    if (!window.confirm(`Cancel “${c.description ?? "charge"}” (${money(c.amount, c.currency)})?`)) return;
    try {
      await api.delete<ApiCharge>(`${base}/charges/${c.id}`);
      toast.success("Charge cancelled");
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not cancel the charge."));
    }
  };

  const billCharges = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.post<{ challanNumber?: string | null; message?: string | null; netAmount?: number | null }>(
        `${base}/charges/bill${billDue ? `?dueDate=${billDue}` : ""}`
      );
      toast.success(r?.challanNumber ? `Challan ${r.challanNumber} made for the open charges` : r?.message || "Open charges billed");
      setBillOpen(false);
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not bill the charges."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Section
        title="Challans"
        icon={<Receipt className="h-4 w-4 text-brand-500" />}
        actions={
          <>
            <Button size="sm" variant="outline" onClick={reload} disabled={challansQ.isFetching}>
              <RefreshCw className={cn("h-4 w-4", challansQ.isFetching && "animate-spin")} />
              Refresh
            </Button>
            {canPay && (
              <Button size="sm" onClick={() => setPayOpen(true)}>
                <Wallet className="h-4 w-4" />
                {selected.length ? `Pay ${selected.length} selected` : "Take a payment"}
              </Button>
            )}
          </>
        }
      >
        <ListState query={challansQ} empty={challans.length === 0}>
          <p className="text-sm text-muted">
            Left to pay: <span className="font-semibold text-heading">{openTotal}</span>
            {canPay && " · Tick challans to pay them in that order, or pay without a choice to clear the oldest first."}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  {canPay && <th className="w-8 py-2" />}
                  <th className="py-2 pr-4 font-semibold">Challan</th>
                  <th className="py-2 pr-4 font-semibold">Due</th>
                  <th className="py-2 pr-4 text-right font-semibold">Net</th>
                  <th className="py-2 pr-4 text-right font-semibold">Paid</th>
                  <th className="py-2 pr-4 text-right font-semibold">To pay</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5]">
                {challans.map((c) => {
                  const open = isOpenChallan(c);
                  const otherCurrency = selectedCurrency != null && (c.currency ?? null) !== selectedCurrency;
                  return (
                    <tr key={c.id}>
                      {canPay && (
                        <td className="py-2">
                          {open && (
                            <Checkbox
                              checked={selected.includes(c.challanNumber)}
                              disabled={otherCurrency && !selected.includes(c.challanNumber)}
                              onCheckedChange={() => toggle(c)}
                              aria-label={`Select ${c.challanNumber}`}
                            />
                          )}
                        </td>
                      )}
                      <td className="py-2 pr-4">
                        <span className="font-mono text-xs">{c.challanNumber}</span>
                        {c.month && <span className="block text-xs text-muted">{c.month}</span>}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-4 text-xs">{c.dueDate ? formatDate(c.dueDate) : "—"}</td>
                      <td className="py-2 pr-4 text-right">
                        {money(c.net, c.currency)}
                        {(c.discount ?? 0) > 0 && <span className="block text-[11px] text-muted">−{money(c.discount, c.currency)} discount</span>}
                      </td>
                      <td className="py-2 pr-4 text-right text-emerald-700">
                        {money((c.paid ?? 0) + (c.credited ?? 0), c.currency)}
                        {(c.credited ?? 0) > 0 && <span className="block text-[11px] text-muted">incl. {money(c.credited, c.currency)} credit</span>}
                      </td>
                      <td className="py-2 pr-4 text-right font-semibold text-heading">{money(c.outstanding, c.currency)}</td>
                      <td className="py-2 pr-4">{challanBadge(c)}</td>
                      <td className="whitespace-nowrap py-2 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pdfBusy === `c${c.id}`}
                          onClick={() => void pdf(`c${c.id}`, challanPdfPath(c.challanNumber), c.challanNumber)}
                          title="Challan PDF"
                        >
                          {pdfBusy === `c${c.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                        </Button>
                        {canAdjust && open && (
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Credit note"
                            onClick={() =>
                              setAdjust({ type: "CREDIT_NOTE", challanNumber: c.challanNumber, maxAmount: c.outstanding ?? undefined, currency: c.currency })
                            }
                          >
                            <FileMinus className="h-4 w-4" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ListState>
      </Section>

      <Section title="Payments" icon={<Wallet className="h-4 w-4 text-brand-500" />}>
        <ListState query={paymentsQ} empty={payments.length === 0}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Receipt</th>
                  <th className="py-2 pr-4 font-semibold">Received</th>
                  <th className="py-2 pr-4 font-semibold">Method</th>
                  <th className="py-2 pr-4 font-semibold">Paid for</th>
                  <th className="py-2 pr-4 text-right font-semibold">Amount</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5]">
                {payments.map((p) => (
                  <tr key={p.id} className={p.reversed ? "opacity-60" : undefined}>
                    <td className="py-2 pr-4">
                      <span className="font-mono text-xs">{p.receiptNumber ?? `#${p.id}`}</span>
                      {p.reversed && <Badge variant="danger" className="ml-2">Reversed</Badge>}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 text-xs">
                      {p.receivedAt ? formatDate(p.receivedAt, "dd MMM yyyy, HH:mm") : "—"}
                      {p.receivedBy && <span className="block text-muted">by {p.receivedBy}</span>}
                    </td>
                    <td className="py-2 pr-4 text-xs">
                      {paymentMethodLabel(p.method)}
                      {p.reference && <span className="block font-mono text-muted">{p.reference}</span>}
                    </td>
                    <td className="py-2 pr-4 text-xs">
                      {(p.allocations ?? []).map((a) => (
                        <span key={a.challanId} className="block">
                          {challanById.get(a.challanId) ?? `Challan #${a.challanId}`} · {money(a.amount, p.currency)}
                        </span>
                      ))}
                      {(p.credited ?? 0) > 0 && <span className="block text-emerald-700">Credit · {money(p.credited, p.currency)}</span>}
                    </td>
                    <td className="py-2 pr-4 text-right font-semibold text-heading">{money(p.amount, p.currency)}</td>
                    <td className="whitespace-nowrap py-2 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Receipt PDF"
                        disabled={pdfBusy === `p${p.id}`}
                        onClick={() => void pdf(`p${p.id}`, receiptPdfPath(p.id), p.receiptNumber ?? `receipt-${p.id}`)}
                      >
                        {pdfBusy === `p${p.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      </Button>
                      {canAdjust && !p.reversed && (
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Reverse this payment"
                          onClick={() =>
                            setAdjust({ type: "REVERSAL", paymentId: p.id, receiptNumber: p.receiptNumber, amount: p.amount, currency: p.currency })
                          }
                        >
                          <Undo2 className="h-4 w-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ListState>
      </Section>

      <Section
        title="Extra charges"
        icon={<Plus className="h-4 w-4 text-brand-500" />}
        actions={
          canCharge && (
            <>
              {openCharges.length > 0 && (
                <Button size="sm" variant="outline" onClick={() => { setBillDue(""); setBillOpen(true); }}>
                  Bill open charges now
                </Button>
              )}
              <Button size="sm" onClick={() => { setChargeDesc(""); setChargeAmount(""); setErrors({}); setChargeOpen(true); }}>
                <Plus className="h-4 w-4" />
                Add charge
              </Button>
            </>
          )
        }
      >
        <ListState query={chargesQ} empty={charges.length === 0}>
          <p className="text-xs text-muted">Open charges go on the next monthly challan by themselves. A charge on a challan can no longer be cancelled.</p>
          <ul className="divide-y divide-[#F1F3F5] text-sm">
            {charges.map((c) => (
              <li key={c.id} className={cn("flex flex-wrap items-center justify-between gap-2 py-2", c.cancelled && "opacity-60")}>
                <div>
                  <p className="font-medium text-heading">{c.description || CHARGE_TYPE_LABEL[c.type ?? ""] || "Charge"}</p>
                  <p className="text-xs text-muted">
                    {CHARGE_TYPE_LABEL[c.type ?? ""] ?? "Charge"}
                    {c.createdBy ? ` · by ${c.createdBy}` : ""}
                    {c.challanId != null ? ` · on ${challanById.get(c.challanId) ?? `challan #${c.challanId}`}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-heading">{money(c.amount, c.currency)}</span>
                  {c.cancelled ? (
                    <Badge variant="secondary">Cancelled</Badge>
                  ) : c.challanId == null ? (
                    <>
                      <Badge variant="warning">Not billed yet</Badge>
                      {canCancelCharge && (
                        <Button size="sm" variant="ghost" onClick={() => void cancelCharge(c)}>
                          Cancel
                        </Button>
                      )}
                    </>
                  ) : (
                    <Badge variant="info">Billed</Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </ListState>
      </Section>

      <RecordPaymentModal
        open={payOpen}
        studentId={studentId}
        challans={selectedChallans}
        currency={selectedCurrency ?? undefined}
        onClose={() => setPayOpen(false)}
        onPaid={() => {
          setPayOpen(false);
          setSelected([]);
          reload();
        }}
      />

      <AdjustmentRequestModal
        studentId={studentId}
        target={adjust}
        onClose={() => setAdjust(null)}
        onSent={() => {
          setAdjust(null);
          void queryClient.invalidateQueries({ queryKey: ["fee-adjustments"] });
        }}
      />

      <ModalPortal open={chargeOpen} onClose={busy ? () => {} : () => setChargeOpen(false)}>
        <div className="border-b border-[#F1F3F5] px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">Add a charge for {studentName}</h2>
          <p className="mt-1 text-sm text-muted">For example a lost library book. It goes on the next challan.</p>
        </div>
        <div className="grid gap-4 px-6 py-5 sm:grid-cols-[1fr_160px]">
          <div>
            <Label htmlFor="chargeDesc">Description</Label>
            <Input id="chargeDesc" className="mt-1" maxLength={200} value={chargeDesc} onChange={(e) => setChargeDesc(e.target.value)} />
            {errors.desc && <p className="mt-1 text-xs text-danger">{errors.desc}</p>}
          </div>
          <div>
            <Label htmlFor="chargeAmount">Amount</Label>
            <Input id="chargeAmount" className="mt-1" type="number" min={0} step="0.01" value={chargeAmount} onChange={(e) => setChargeAmount(e.target.value)} />
            {errors.amount && <p className="mt-1 text-xs text-danger">{errors.amount}</p>}
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={busy} onClick={() => setChargeOpen(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void addCharge()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Add charge
          </Button>
        </div>
      </ModalPortal>

      <ModalPortal open={billOpen} onClose={busy ? () => {} : () => setBillOpen(false)}>
        <div className="border-b border-[#F1F3F5] px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">Make a challan for the open charges</h2>
          <p className="mt-1 text-sm text-muted">
            {openCharges.length} charge(s), {moneyByCurrency(openCharges.map((c) => ({ amount: c.amount, currency: c.currency })))}. Without this they go on the next monthly challan.
          </p>
        </div>
        <div className="px-6 py-5">
          <Label htmlFor="billDue">Due date (optional)</Label>
          <Input id="billDue" type="date" className="mt-1 max-w-[220px]" value={billDue} onChange={(e) => setBillDue(e.target.value)} />
        </div>
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={busy} onClick={() => setBillOpen(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void billCharges()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Make challan
          </Button>
        </div>
      </ModalPortal>
    </div>
  );
}
