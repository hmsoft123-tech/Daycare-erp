"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LoadState, Pager, StudentLink, useStudentNames } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import {
  PAGE_SIZE,
  downloadPdf,
  money,
  moneyByCurrency,
  paymentMethodLabel,
  query,
  receiptPdfPath,
  type ApiPayment,
} from "@/lib/billing-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";
import { cn, formatDate } from "@/lib/utils";

/**
 * Payments received in the branch (or the whole company): `GET /payments?branchId=&page=&size=`,
 * newest first, with receipt PDFs. Payments are taken on the student's "Fees & payments" tab.
 */
export function PaymentsClient() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const studentName = useStudentNames(branchId);
  const [page, setPage] = useState(0);
  const [pdfBusy, setPdfBusy] = useState<number | null>(null);

  const q = useQuery({
    queryKey: ["payments", tenantId, branchId, page],
    queryFn: () => api.get<ApiPayment[]>(`/payments${query({ branchId, page, size: PAGE_SIZE })}`),
  });
  const rows = q.data ?? [];
  const received = moneyByCurrency(rows.filter((p) => !p.reversed).map((p) => ({ amount: p.amount, currency: p.currency })));

  const receipt = async (p: ApiPayment) => {
    setPdfBusy(p.id);
    try {
      await downloadPdf(receiptPdfPath(p.id), p.receiptNumber ?? `receipt-${p.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load the receipt.");
    } finally {
      setPdfBusy(null);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-heading">Payments received</h2>
            <p className="text-xs text-muted">
              On this page: {received}. To take a payment, open the student and use the “Fees &amp; payments” tab.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void q.refetch()} disabled={q.isFetching}>
            <RefreshCw className={cn("h-4 w-4", q.isFetching && "animate-spin")} />
            Refresh
          </Button>
        </div>
        <LoadState query={q} empty={rows.length === 0} emptyText="No payments yet.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Receipt</th>
                  <th className="py-2 pr-4 font-semibold">Student</th>
                  <th className="py-2 pr-4 font-semibold">Received</th>
                  <th className="py-2 pr-4 font-semibold">Method</th>
                  <th className="py-2 pr-4 text-right font-semibold">Amount</th>
                  <th className="py-2 pr-4 text-right font-semibold">To credit</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5]">
                {rows.map((p) => (
                  <tr key={p.id} className={p.reversed ? "opacity-60" : undefined}>
                    <td className="py-2 pr-4">
                      <span className="font-mono text-xs">{p.receiptNumber ?? `#${p.id}`}</span>
                      {p.reversed && <Badge variant="danger" className="ml-2">Reversed</Badge>}
                    </td>
                    <td className="py-2 pr-4">
                      <StudentLink id={p.studentId} name={studentName(p.studentId)} />
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 text-xs">
                      {p.receivedAt ? formatDate(p.receivedAt, "dd MMM yyyy, HH:mm") : "—"}
                      {p.receivedBy && <span className="block text-muted">by {p.receivedBy}</span>}
                    </td>
                    <td className="py-2 pr-4 text-xs">
                      {paymentMethodLabel(p.method)}
                      {p.reference && <span className="block font-mono text-muted">{p.reference}</span>}
                    </td>
                    <td className="py-2 pr-4 text-right font-semibold text-heading">{money(p.amount, p.currency)}</td>
                    <td className="py-2 pr-4 text-right text-xs">{(p.credited ?? 0) > 0 ? money(p.credited, p.currency) : "—"}</td>
                    <td className="py-2 text-right">
                      <Button size="sm" variant="ghost" title="Receipt PDF" disabled={pdfBusy === p.id} onClick={() => void receipt(p)}>
                        {pdfBusy === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} count={rows.length} onPage={setPage} />
        </LoadState>
      </CardContent>
    </Card>
  );
}
