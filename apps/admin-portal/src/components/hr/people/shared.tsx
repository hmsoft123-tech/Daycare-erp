"use client";

import { useState } from "react";
import { FileDown, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { apiErrorMessage } from "@/lib/admissions-api";
import { downloadPdf } from "@/lib/billing-api";
import { monthName, PAY_LINE_LABEL, type PayLine, type Payslip } from "@/lib/hr-people-api";
import { formatCurrency, formatDate } from "@/lib/utils";

export function HrSection({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-heading text-base font-bold text-heading">{title}</h2>
            {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
          </div>
          {action}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/** Loading, error and empty states for one query. */
export function QueryState({
  q,
  empty,
  emptyText,
  children,
}: {
  q: { isPending: boolean; isError: boolean; error: unknown; refetch?: () => unknown };
  empty?: boolean;
  emptyText?: string;
  children: React.ReactNode;
}) {
  if (q.isPending)
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading…
      </p>
    );
  if (q.isError)
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-danger">{apiErrorMessage(q.error, "Could not load this list.")}</span>
        {q.refetch && (
          <Button size="sm" variant="outline" onClick={() => void q.refetch?.()}>
            Try again
          </Button>
        )}
      </div>
    );
  if (empty) return <p className="text-sm text-muted">{emptyText ?? "Nothing here yet."}</p>;
  return <>{children}</>;
}

/** Downloads a PDF from `/api/bff{path}` and shows the backend's message on failure. */
export function PdfButton({ path, fileName, label, size = "sm", variant = "outline" }: {
  path: string;
  fileName: string;
  label: string;
  size?: "sm" | "default";
  variant?: "outline" | "ghost" | "default";
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await downloadPdf(path, fileName);
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
      {label}
    </Button>
  );
}

/** Pay lines grouped by kind, with deductions shown as minus amounts. */
export function PayLines({ lines, currency }: { lines: PayLine[]; currency?: string }) {
  if (!lines.length) return <p className="text-sm text-muted">No lines.</p>;
  return (
    <table className="w-full text-sm">
      <tbody>
        {lines.map((l, i) => {
          const minus = l.kind === "DEDUCTION" || l.kind === "TAX" || l.kind === "LOAN";
          return (
            <tr key={i} className="border-b border-[#F1F3F5]">
              <td className="py-1.5">
                {l.description}
                <span className="ml-2 text-[11px] text-muted">{PAY_LINE_LABEL[l.kind] ?? l.kind}</span>
              </td>
              <td className={`py-1.5 text-right ${l.kind === "EMPLOYER_COST" ? "text-muted" : minus ? "text-danger" : "text-heading"}`}>
                {minus ? "−" : ""}
                {formatCurrency(Math.abs(Number(l.amount)), currency)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** A payslip in a modal, with its PDF. */
export function PayslipModal({ slip, pdfPath, onClose }: { slip: Payslip | null; pdfPath: string; onClose: () => void }) {
  if (!slip) return null;
  return (
    <ModalPortal open onClose={onClose}>
      <div>
        <div className="max-h-[85vh] overflow-y-auto p-6">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-bold text-heading">Payslip · {monthName(slip.month, slip.year)}</h3>
              <p className="text-xs text-muted">
                Paid days {slip.paidDays} of {slip.workingDays} working days
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="capitalize">{slip.status.toLowerCase()}</Badge>
              <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-bg">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <PayLines lines={slip.lines ?? []} currency={slip.currency} />
          <div className="mt-4 space-y-1 text-sm">
            <p className="flex justify-between"><span className="text-muted">Gross</span><span>{formatCurrency(slip.gross, slip.currency)}</span></p>
            <p className="flex justify-between font-semibold text-heading"><span>Net pay</span><span>{formatCurrency(slip.net, slip.currency)}</span></p>
          </div>
          <div className="mt-5 flex justify-end">
            <PdfButton path={pdfPath} fileName={`payslip-${slip.year}-${String(slip.month).padStart(2, "0")}`} label="Download PDF" size="default" />
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

export function when(d?: string | null) {
  return d ? formatDate(d) : "—";
}
