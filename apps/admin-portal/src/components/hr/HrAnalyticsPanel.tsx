"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAccess } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import type { HrAnalyticsSummary, PayrollCostRow } from "@/lib/hr-payroll-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";
import { cn, formatCurrency } from "@/lib/utils";

type Tile = {
  label: string;
  value: string;
  hint?: string;
  href?: string;
  /** Highlight when it needs attention */
  alert?: boolean;
};

const pct = (v: number | undefined) => `${(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
const count = (v: number | undefined) => (v ?? 0).toLocaleString();

/** Executive HR dashboard: `GET /hr/governance/analytics/dashboard` (module 7.10). */
export function HrAnalyticsPanel({ compact = false }: { compact?: boolean }) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const access = useAccess();
  const allowed = access("hr.analytics");

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["hr-analytics", tenantId, branchId],
    queryFn: () =>
      api.get<HrAnalyticsSummary>(
        `/hr/governance/analytics/dashboard${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`
      ),
    enabled: allowed,
  });

  /** The dashboard leaves the payroll cost empty when branches pay in different currencies. */
  const year = new Date().getFullYear();
  const costQuery = useQuery({
    queryKey: ["hr-payroll-cost", tenantId, branchId, year],
    queryFn: () =>
      api.get<PayrollCostRow[]>(
        `/hr/reports/payroll-cost?year=${year}${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}`
      ),
    enabled: allowed && !!data && data.totalMonthlyPayrollCost == null,
    retry: 0,
  });

  if (!allowed) return null;

  if (isPending) {
    return (
      <p className="flex items-center gap-2 py-6 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading HR analytics…
      </p>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl bg-surface p-5 text-sm shadow-card">
        <p className="text-danger">{apiErrorMessage(error, "Could not load HR analytics.")}</p>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  /** Latest month in the cost report, one amount per currency (never added across currencies). */
  const payrollCost = (() => {
    if (data.totalMonthlyPayrollCost != null) return formatCurrency(data.totalMonthlyPayrollCost);
    const rows = costQuery.data ?? [];
    const latest = Math.max(0, ...rows.map((c) => c.month ?? 0));
    const byCurrency = new Map<string, number>();
    for (const c of rows) {
      if ((c.month ?? 0) !== latest) continue;
      const key = c.currency ?? "";
      byCurrency.set(key, (byCurrency.get(key) ?? 0) + (c.gross ?? 0) + (c.employerCost ?? 0));
    }
    if (!byCurrency.size) return costQuery.isPending ? "…" : "—";
    return [...byCurrency.entries()].map(([c, v]) => formatCurrency(v, c || undefined)).join(" · ");
  })();

  const safety = data.childSafetyAlertsCount ?? 0;
  const tiles: Tile[] = [
    { label: "Active staff", value: count(data.totalActiveStaff), href: "/hr/staff" },
    { label: "Substitutes", value: count(data.totalSubstitutes), href: "/hr/staff" },
    { label: "Monthly turnover", value: pct(data.monthlyTurnoverRate), alert: (data.monthlyTurnoverRate ?? 0) > 5 },
    { label: "Absenteeism", value: pct(data.absenteeismRate), alert: (data.absenteeismRate ?? 0) > 5 },
    { label: "Monthly payroll cost", value: payrollCost, href: "/hr/payroll" },
    {
      label: "Documents to verify",
      value: count(data.pendingDocVerificationsCount),
      href: "/hr/staff",
      alert: (data.pendingDocVerificationsCount ?? 0) > 0,
    },
    { label: "Expired certifications", value: count(data.expiredCertificationsCount), alert: (data.expiredCertificationsCount ?? 0) > 0 },
    { label: "Open incidents", value: count(data.totalIncidentsOpen), alert: (data.totalIncidentsOpen ?? 0) > 0 },
    { label: "Child-safety alerts", value: count(safety), alert: safety > 0 },
  ];

  return (
    <div className="space-y-3">
      {safety > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-soft-red px-4 py-3 text-sm font-semibold text-danger">
          <AlertTriangle className="h-4 w-4" />
          {safety} child-safety alert{safety === 1 ? "" : "s"} need attention
        </div>
      )}
      <div className={cn("grid gap-3", compact ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-2 sm:grid-cols-3")}>
        {tiles.map((t) => {
          const body = (
            <>
              <p className="text-xs text-muted">{t.label}</p>
              <p className={cn("font-heading font-bold", compact ? "text-xl" : "text-2xl", t.alert ? "text-danger" : "text-heading")}>
                {t.value}
              </p>
            </>
          );
          const cls = cn(
            "block rounded-2xl bg-surface px-4 py-3 shadow-card",
            t.alert && "ring-1 ring-danger/30",
            t.href && "transition-shadow hover:shadow-card-hover"
          );
          return t.href ? (
            <Link key={t.label} href={t.href} className={cls}>
              {body}
            </Link>
          ) : (
            <div key={t.label} className={cls}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
