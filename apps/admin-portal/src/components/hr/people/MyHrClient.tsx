"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, UserX } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { HrSection, PayslipModal, PdfButton, QueryState, when } from "@/components/hr/people/shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { useLeaveTypes } from "@/lib/hooks/use-leave-types";
import {
  isNotFound,
  monthName,
  type Appraisal,
  type ApiStaffLeave,
  type LeaveBalance,
  type Payslip,
  type StaffPolicy,
} from "@/lib/hr-people-api";
import { useTenantStore } from "@/lib/tenant-store";
import { formatCurrency } from "@/lib/utils";

const LEAVE_VARIANT: Record<string, "warning" | "success" | "danger" | "secondary"> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  CANCELLED: "secondary",
};

/**
 * The signed-in staff member's own HR page (`/hr/me/**`): leave, balances, payslips,
 * policies to sign and appraisals. A 404 means HR has not linked the login to a staff record.
 */
export function MyHrClient() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const key = (k: string) => ["hr-me", tenantId, k];

  const leaves = useQuery({ queryKey: key("leaves"), queryFn: () => api.get<ApiStaffLeave[]>("/hr/me/leaves"), retry: 0 });

  if (leaves.isError && isNotFound(leaves.error)) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
          <UserX className="h-10 w-10 text-muted" />
          <p className="font-semibold text-heading">Your login is not linked to a staff record yet</p>
          <p className="max-w-md text-sm text-muted">
            Ask HR to link your account on your staff profile (Details → Login account). Your leave, payslips and
            policies show here once they have.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Tabs defaultValue="leave">
      <TabsList className="h-auto flex-wrap">
        <TabsTrigger value="leave">Leave</TabsTrigger>
        <TabsTrigger value="payslips">Payslips</TabsTrigger>
        <TabsTrigger value="policies">Policies</TabsTrigger>
        <TabsTrigger value="appraisals">Appraisals</TabsTrigger>
      </TabsList>
      <TabsContent value="leave" className="mt-4 space-y-4">
        <MyBalances />
        <MyLeaves leaves={leaves} />
      </TabsContent>
      <TabsContent value="payslips" className="mt-4">
        <MyPayslips />
      </TabsContent>
      <TabsContent value="policies" className="mt-4">
        <MyPolicies />
      </TabsContent>
      <TabsContent value="appraisals" className="mt-4">
        <MyAppraisals />
      </TabsContent>
    </Tabs>
  );
}

export function BalanceGrid({ balances }: { balances: LeaveBalance[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {balances.map((b) => (
        <div key={b.code} className="rounded-xl border border-border p-3">
          <p className="text-xs text-muted">
            {b.name}
            {!b.paid && " · unpaid"}
          </p>
          <p className="mt-1 text-xl font-bold text-heading">
            {b.remaining != null ? b.remaining : b.used}
            <span className="ml-1 text-xs font-normal text-muted">{b.remaining != null ? `of ${b.entitled ?? "—"} left` : "days taken"}</span>
          </p>
          <p className="text-[11px] text-muted">
            {b.used} used{b.waiting ? ` · ${b.waiting} waiting for approval` : ""}
          </p>
        </div>
      ))}
    </div>
  );
}

function MyBalances() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const year = new Date().getFullYear();
  const q = useQuery({
    queryKey: ["hr-me", tenantId, "balances", year],
    queryFn: () => api.get<LeaveBalance[]>(`/hr/me/leave-balances?year=${year}`),
    retry: 0,
  });
  return (
    <HrSection title={`Leave balance ${year}`}>
      <QueryState q={q} empty={!q.data?.length} emptyText="No leave types yet.">
        <BalanceGrid balances={q.data ?? []} />
      </QueryState>
    </HrSection>
  );
}

function MyLeaves({ leaves }: { leaves: ReturnType<typeof useQuery<ApiStaffLeave[]>> }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const types = useLeaveTypes();
  const [busy, setBusy] = useState<number | null>(null);
  const reload = () => void queryClient.invalidateQueries({ queryKey: ["hr-me", tenantId] });
  const label = (code: string) => types.options.find((o) => o.id === code)?.label ?? code;
  const list = [...(leaves.data ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate));

  const cancel = async (l: ApiStaffLeave) => {
    if (!window.confirm("Cancel this leave request?")) return;
    setBusy(l.id);
    try {
      await api.post(`/hr/me/leaves/${l.id}/cancel`);
      toast.success("Leave cancelled");
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not cancel the leave."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <HrSection title="My leave requests">
      <OpsForm
        key={types.options.map((o) => o.id).join()}
        submitLabel="Ask for leave"
        disabled={!types.options.length}
        fields={[
          { name: "leaveType", label: "Leave type", type: "select", required: true, options: types.options, defaultValue: types.options[0]?.id ?? "" },
          { name: "reason", label: "Reason" },
          { name: "startDate", label: "From", type: "date", required: true },
          { name: "endDate", label: "To", type: "date", required: true },
        ]}
        validate={(v) => (v.startDate && v.endDate && v.endDate < v.startDate ? { endDate: "Must be on or after the start date" } : {})}
        onSubmit={async (v) => {
          try {
            await api.post("/hr/me/leaves", {
              leaveType: v.leaveType,
              startDate: v.startDate,
              endDate: v.endDate,
              reason: v.reason || undefined,
            });
            toast.success("Leave request sent");
            reload();
            return true;
          } catch (e) {
            toast.error(apiErrorMessage(e, "Could not send the leave request."));
            return false;
          }
        }}
      />
      <QueryState q={leaves} empty={!list.length} emptyText="No leave requests yet.">
        <ul className="space-y-2 text-sm">
          {list.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
              <div>
                <p className="font-medium text-heading">
                  {label(l.leaveType)} · {when(l.startDate)} – {when(l.endDate)}
                </p>
                <p className="text-xs text-muted">
                  {[l.reason, l.status === "REJECTED" && l.rejectionReason ? `Reason: ${l.rejectionReason}` : null, l.approvedBy ? `by ${l.approvedBy}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={LEAVE_VARIANT[l.status] ?? "secondary"} className="capitalize">{l.status.toLowerCase()}</Badge>
                {(l.status === "PENDING" || (l.status === "APPROVED" && l.startDate > new Date().toISOString().slice(0, 10))) && (
                  <Button size="sm" variant="ghost" disabled={busy === l.id} onClick={() => void cancel(l)}>
                    {busy === l.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Cancel
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </QueryState>
    </HrSection>
  );
}

function MyPayslips() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const [open, setOpen] = useState<Payslip | null>(null);
  const q = useQuery({ queryKey: ["hr-me", tenantId, "payslips"], queryFn: () => api.get<Payslip[]>("/hr/me/payslips"), retry: 0 });
  const list = [...(q.data ?? [])].sort((a, b) => b.year - a.year || b.month - a.month);
  return (
    <HrSection title="My payslips" hint="Payslips appear once payroll for the month is locked.">
      <QueryState q={q} empty={!list.length} emptyText="No payslips yet.">
        <ul className="space-y-2 text-sm">
          {list.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
              <div>
                <p className="font-medium text-heading">{monthName(p.month, p.year)}</p>
                <p className="text-xs text-muted">
                  Net {formatCurrency(p.net, p.currency)} · gross {formatCurrency(p.gross, p.currency)}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setOpen(p)}>View</Button>
                <PdfButton path={`/hr/me/payslips/${p.id}/pdf`} fileName={`payslip-${p.year}-${String(p.month).padStart(2, "0")}`} label="PDF" />
              </div>
            </li>
          ))}
        </ul>
      </QueryState>
      <PayslipModal slip={open} pdfPath={open ? `/hr/me/payslips/${open.id}/pdf` : ""} onClose={() => setOpen(null)} />
    </HrSection>
  );
}

export function PolicyList({ policies, onSign }: { policies: StaffPolicy[]; onSign?: (p: StaffPolicy) => Promise<void> }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  return (
    <ul className="space-y-2 text-sm">
      {policies.map((p) => (
        <li key={p.policyVersionId} className="rounded-xl border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="text-left font-medium text-heading hover:text-brand-600" onClick={() => setOpenId(openId === p.policyVersionId ? null : p.policyVersionId)}>
              {p.title} <span className="text-xs text-muted">v{p.version}</span>
            </button>
            {p.signedAt ? (
              <Badge variant="success">Signed {when(p.signedAt)}</Badge>
            ) : onSign ? (
              <Button
                size="sm"
                disabled={busy === p.policyVersionId}
                onClick={async () => {
                  if (openId !== p.policyVersionId) return setOpenId(p.policyVersionId);
                  setBusy(p.policyVersionId);
                  try {
                    await onSign(p);
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {busy === p.policyVersionId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                {openId === p.policyVersionId ? "I have read it, sign" : "Read and sign"}
              </Button>
            ) : (
              <Badge variant="warning">Not signed</Badge>
            )}
          </div>
          {openId === p.policyVersionId && <div className="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg bg-bg p-3 text-xs text-heading">{p.body}</div>}
        </li>
      ))}
    </ul>
  );
}

function MyPolicies() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const queryKey = ["hr-me", tenantId, "policies"];
  const q = useQuery({ queryKey, queryFn: () => api.get<StaffPolicy[]>("/hr/me/policies"), retry: 0 });
  const unsigned = (q.data ?? []).filter((p) => !p.signedAt).length;
  return (
    <HrSection title="Policies" hint={unsigned ? `${unsigned} to read and sign.` : "Open a policy to read it."}>
      <QueryState q={q} empty={!q.data?.length} emptyText="No policies for you yet.">
        <PolicyList
          policies={q.data ?? []}
          onSign={async (p) => {
            try {
              const r = await api.post<StaffPolicy[]>(`/hr/me/policies/${p.policyVersionId}/sign`);
              queryClient.setQueryData(queryKey, r);
              toast.success(`${p.title} signed`);
            } catch (e) {
              toast.error(apiErrorMessage(e, "Could not sign the policy."));
            }
          }}
        />
      </QueryState>
    </HrSection>
  );
}

export function AppraisalCard({ a, children }: { a: Appraisal; children?: React.ReactNode }) {
  return (
    <li className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-heading">
          {a.period} · score {a.score} / 5
        </p>
        {a.completedAt ? <Badge variant="success">Completed {when(a.completedAt)}</Badge> : <Badge variant="warning">Draft</Badge>}
      </div>
      {a.strengths && <p className="mt-1 text-xs"><span className="text-muted">Strengths: </span>{a.strengths}</p>}
      {a.improvements && <p className="mt-1 text-xs"><span className="text-muted">To improve: </span>{a.improvements}</p>}
      {a.goals && <p className="mt-1 text-xs"><span className="text-muted">Goals: </span>{a.goals}</p>}
      <p className="mt-1 text-[11px] text-muted">
        {[a.newSalary ? `New salary ${formatCurrency(a.newSalary)}` : null, a.reviewedBy ? `Reviewed by ${a.reviewedBy}` : null, a.completedBy ? `completed by ${a.completedBy}` : null]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {children}
    </li>
  );
}

function MyAppraisals() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const q = useQuery({ queryKey: ["hr-me", tenantId, "appraisals"], queryFn: () => api.get<Appraisal[]>("/hr/me/appraisals"), retry: 0 });
  return (
    <HrSection title="My appraisals">
      <QueryState q={q} empty={!q.data?.length} emptyText="No appraisals yet.">
        <ul className="space-y-2">
          {(q.data ?? []).map((a) => (
            <AppraisalCard key={a.id} a={a} />
          ))}
        </ul>
      </QueryState>
    </HrSection>
  );
}
