"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Card, ChildChips, LoadState, PageTitle, PdfButton, Pill, useHome } from "@/components/api/ui";
import { api } from "@/lib/api";
import {
  CHALLAN_LABEL,
  CHARGE_LABEL,
  formatDate,
  formatMoney,
  METHOD_LABEL,
  moneyByCurrency,
  type Challan,
  type Charge,
  type Payment,
} from "@/lib/parent-api";

const CHALLAN_TONE = { UNPAID: "warning", PARTIALLY_PAID: "warning", PAID: "success", CANCELLED: "default" } as const;

function FeesForChild({ studentId, childName }: { studentId: number; childName: string }) {
  const challans = useQuery({ queryKey: ["child", studentId, "challans"], queryFn: () => api.get<Challan[]>(`/students/${studentId}/challans`) });
  const payments = useQuery({ queryKey: ["child", studentId, "payments"], queryFn: () => api.get<Payment[]>(`/students/${studentId}/payments`) });
  const charges = useQuery({ queryKey: ["child", studentId, "charges"], queryFn: () => api.get<Charge[]>(`/students/${studentId}/charges`) });
  const [showAll, setShowAll] = useState(false);

  const list = [...(challans.data ?? [])].sort((a, b) => (b.dueDate ?? "").localeCompare(a.dueDate ?? ""));
  const open = list.filter((c) => c.status === "UNPAID" || c.status === "PARTIALLY_PAID");
  const shown = showAll ? list : open.length ? open : list.slice(0, 3);
  const extra = (charges.data ?? []).filter((c) => !c.cancelled && !c.challanId);

  return (
    <div className="space-y-4">
      <Card
        title="Fee invoices"
        hint="Pay at the school office or by bank transfer with the invoice number. Every payment gets a receipt here."
        action={
          list.length > shown.length || showAll ? (
            <button type="button" className="text-xs font-bold text-brand-600" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Only open ones" : "Show all"}
            </button>
          ) : null
        }
      >
        <LoadState q={challans} empty={!list.length} emptyText="No invoices yet.">
          <ul className="space-y-2">
            {shown.map((c) => (
              <li key={c.id} className={`rounded-xl border p-3 ${c.overdue ? "border-danger/40" : "border-border"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-heading">{c.month || c.challanNumber}</p>
                    <p className="text-[11px] text-muted">
                      {c.challanNumber} · due {formatDate(c.dueDate)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {c.overdue && (
                      <Pill tone="danger">
                        <AlertTriangle className="h-3 w-3" />
                        Overdue
                      </Pill>
                    )}
                    <Pill tone={CHALLAN_TONE[c.status]}>{CHALLAN_LABEL[c.status]}</Pill>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                  <div className="text-xs text-muted">
                    {formatMoney(c.net, c.currency)}
                    {c.discount ? ` (after ${formatMoney(c.discount, c.currency)} discount)` : ""}
                    {c.paid ? ` · paid ${formatMoney(c.paid, c.currency)}` : ""}
                    {c.credited ? ` · credit ${formatMoney(c.credited, c.currency)}` : ""}
                  </div>
                  <div className="flex items-center gap-2">
                    {c.outstanding > 0 && <span className="text-sm font-bold text-heading">{formatMoney(c.outstanding, c.currency)} to pay</span>}
                    <PdfButton path={`/challans/${encodeURIComponent(c.challanNumber)}/pdf`} fileName={`${childName}-${c.challanNumber}`} label="Invoice" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </LoadState>
      </Card>

      {extra.length > 0 && (
        <Card title="Extra charges" hint="These go on the next invoice.">
          <ul className="space-y-2">
            {extra.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm">
                <span>
                  <span className="font-semibold text-heading">{c.description}</span>
                  <span className="ml-2 text-[11px] text-muted">{CHARGE_LABEL[c.type]}</span>
                </span>
                <span className="font-bold text-heading">{formatMoney(c.amount, c.currency)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Payments and receipts">
        <LoadState q={payments} empty={!payments.data?.length} emptyText="No payments yet.">
          <ul className="space-y-2">
            {[...(payments.data ?? [])]
              .sort((a, b) => (b.receivedAt ?? "").localeCompare(a.receivedAt ?? ""))
              .map((p) => (
                <li key={p.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 ${p.reversed ? "opacity-60" : ""}`}>
                  <div>
                    <p className="text-sm font-bold text-heading">
                      {formatMoney(p.amount, p.currency)}
                      {p.reversed && <Pill tone="danger" className="ml-2">Reversed</Pill>}
                    </p>
                    <p className="text-[11px] text-muted">
                      {[formatDate(p.receivedAt), METHOD_LABEL[p.method] ?? p.method, p.receiptNumber, p.credited ? `${formatMoney(p.credited, p.currency)} kept as credit` : null]
                        .filter((v) => v && v !== "—")
                        .join(" · ")}
                    </p>
                  </div>
                  {!p.reversed && <PdfButton path={`/payments/${p.id}/receipt`} fileName={`${childName}-receipt-${p.receiptNumber ?? p.id}`} label="Receipt" />}
                </li>
              ))}
          </ul>
        </LoadState>
      </Card>
    </div>
  );
}

function BillingInner() {
  const params = useSearchParams();
  const home = useHome();
  const children = home.data?.children ?? [];
  const fromUrl = Number(params.get("child"));
  const [picked, setPicked] = useState<number | null>(null);
  const current = children.find((c) => c.studentId === (picked ?? fromUrl)) ?? children[0];
  const owed = children.map((c) => moneyByCurrency(c.outstanding)).filter(Boolean);

  return (
    <div className="space-y-4 md:space-y-6">
      <PageTitle title="Fees" subtitle={owed.length ? `Still to pay: ${owed.join(" · ")}` : "Invoices, payments and receipts"} />
      <LoadState q={home} empty={!children.length} emptyText="No children are linked to your account yet.">
        <ChildChips items={children} value={current?.studentId ?? null} onChange={setPicked} />
        {current && <FeesForChild key={current.studentId} studentId={current.studentId} childName={current.name} />}
      </LoadState>
    </div>
  );
}

export default function ParentBillingPage() {
  return (
    <Suspense fallback={null}>
      <BillingInner />
    </Suspense>
  );
}
