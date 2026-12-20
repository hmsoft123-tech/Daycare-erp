"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAccess } from "@/components/security/Can";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import type { RequisitionRecord } from "@/lib/hr-staff-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches, useInBranchView } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatDate } from "@/lib/utils";

function statusVariant(status: string | null | undefined) {
  const s = (status ?? "").toUpperCase();
  if (s === "APPROVED" || s === "OPEN") return "success" as const;
  if (s === "FILLED") return "info" as const;
  if (s === "REJECTED" || s === "CLOSED") return "secondary" as const;
  return "warning" as const;
}

/** Vacancy requisitions: `GET/POST /hr/operations/requisitions`, `PUT …/{id}/approve`. */
export function RequisitionsClient() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const { branches } = useBranches();
  const inView = useInBranchView(branchId);
  const access = useAccess();
  const canCreate = access("hr.operations");
  const canApprove = access("hr.requisitionApprove");
  const canClose = access("hr.people");
  const [approving, setApproving] = useState<number | null>(null);

  const queryKey = ["hr-requisitions", tenantId, branchId];
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: () => {
      const qs = new URLSearchParams({ companyId: tenantId });
      if (branchId) qs.set("branchId", branchId);
      return api.get<RequisitionRecord[]>(`/hr/operations/requisitions?${qs}`);
    },
    enabled: !!tenantId,
  });

  const rows = useMemo(
    () =>
      (data ?? [])
        .filter((r) => !r.branchId || inView(r.branchId))
        .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")),
    [data, inView]
  );

  const reload = () => void queryClient.invalidateQueries({ queryKey: ["hr-requisitions", tenantId] });

  const approve = async (r: RequisitionRecord) => {
    setApproving(r.id);
    try {
      await api.put(`/hr/operations/requisitions/${r.id}/approve`);
      toast.success(`“${r.title}” approved`);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not approve the requisition."));
    } finally {
      setApproving(null);
      reload();
    }
  };

  /** Phase 5: `POST …/{id}/close?filled=` — filled when the seats were taken, otherwise just closed. */
  const close = async (r: RequisitionRecord, filled: boolean) => {
    if (!window.confirm(filled ? `Mark “${r.title}” as filled?` : `Close “${r.title}” without filling it?`)) return;
    setApproving(r.id);
    try {
      await api.post(`/hr/operations/requisitions/${r.id}/close?filled=${filled}`);
      toast.success(filled ? `“${r.title}” filled` : `“${r.title}” closed`);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not close the vacancy."));
    } finally {
      setApproving(null);
      reload();
    }
  };

  return (
    <div className="space-y-6">
      {canCreate && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-heading text-base font-bold text-heading">New vacancy</h2>
            <OpsForm
              submitLabel="Raise requisition"
              fields={[
                { name: "title", label: "Position", required: true, placeholder: "e.g. Assistant Teacher — Toddlers" },
                {
                  name: "branchId",
                  label: "Branch",
                  type: "select",
                  options: branches.map((b) => ({ id: b.code, label: b.name })),
                  defaultValue: branchId ?? branches[0]?.code ?? "",
                },
                { name: "requiredHeadcount", label: "Headcount", type: "number", min: 1, defaultValue: "1" },
                { name: "closesOn", label: "Applications close on (optional)", type: "date" },
                { name: "description", label: "Why it is needed / requirements", type: "textarea" },
              ]}
              validate={(v) => {
                const errors: Record<string, string> = {};
                if (v.requiredHeadcount && Number(v.requiredHeadcount) < 1) errors.requiredHeadcount = "At least 1";
                if (v.closesOn && v.closesOn < new Date().toISOString().slice(0, 10)) errors.closesOn = "Pick today or a later day";
                return errors;
              }}
              onSubmit={async (v) => {
                try {
                  await api.post("/hr/operations/requisitions", {
                    companyId: tenantId,
                    branchId: v.branchId || undefined,
                    title: v.title,
                    requiredHeadcount: v.requiredHeadcount ? Number(v.requiredHeadcount) : 1,
                    description: v.description || undefined,
                    closesOn: v.closesOn || undefined,
                  });
                  toast.success("Requisition raised");
                  reload();
                  return true;
                } catch (e) {
                  toast.error(apiErrorMessage(e, "Could not raise the requisition."));
                  return false;
                }
              }}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="font-heading text-base font-bold text-heading">Requisitions</h2>
          {isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading…
            </p>
          ) : isError ? (
            <div className="text-sm">
              <p className="text-danger">{apiErrorMessage(error, "Could not load requisitions.")}</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted">No requisitions yet.</p>
          ) : (
            <ul className="space-y-2">
              {rows.map((r) => {
                const pending = !r.status || ["PENDING", "PENDING_APPROVAL", "DRAFT"].includes(r.status.toUpperCase());
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-heading">
                        {r.title}
                        {r.requiredHeadcount ? ` × ${r.requiredHeadcount}` : ""}
                      </p>
                      <p className="text-xs text-muted">
                        {r.branch?.name || branchLabel(branches, r.branchId)}
                        {r.createdAt ? ` · raised ${formatDate(r.createdAt)}` : ""}
                        {r.approvedBy ? ` · approved by ${r.approvedBy}` : ""}
                        {r.closesOn ? ` · closes ${formatDate(r.closesOn)}` : ""}
                        {r.filledAt ? ` · filled ${formatDate(r.filledAt)}` : ""}
                      </p>
                      {r.description && <p className="mt-1 text-xs text-heading">{r.description}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusVariant(r.status)} className="capitalize">
                        {(r.status ?? "pending").replace(/_/g, " ").toLowerCase()}
                      </Badge>
                      {canApprove && pending && (
                        <Button type="button" size="sm" variant="success" disabled={approving === r.id} onClick={() => void approve(r)}>
                          {approving === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                          Approve
                        </Button>
                      )}
                      {canClose && ["APPROVED", "OPEN"].includes((r.status ?? "").toUpperCase()) && (
                        <>
                          <Button type="button" size="sm" variant="outline" disabled={approving === r.id} onClick={() => void close(r, true)}>
                            Filled
                          </Button>
                          <Button type="button" size="sm" variant="ghost" disabled={approving === r.id} onClick={() => void close(r, false)}>
                            Close
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
