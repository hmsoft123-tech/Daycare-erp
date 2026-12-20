"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HrSection, QueryState, when } from "@/components/hr/people/shared";
import { useApiClient } from "@/lib/api";
import { query } from "@/lib/billing-api";
import { DEADLINE_KIND_LABEL, type Deadline, type VacancyRow, type WorkforceReport } from "@/lib/hr-people-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";

const pct = (v?: number | null) => (v == null ? "—" : `${Number(v).toFixed(1)}%`);

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-bold text-heading">{value}</p>
      {hint && <p className="text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

function Counts({ title, data, label }: { title: string; data: Record<string, number>; label?: (k: string) => string }) {
  const rows = Object.entries(data ?? {}).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-muted">{title}</p>
      <ul className="space-y-1 text-sm">
        {rows.map(([k, v]) => (
          <li key={k} className="flex justify-between rounded-lg bg-bg px-3 py-1.5">
            <span className="text-heading">{label ? label(k) : k || "—"}</span>
            <span className="font-semibold text-heading">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Workforce, vacancies and deadlines (`/hr/reports/*`). Follows the branch switcher. */
export function HrReportsClient() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter();
  const { branches } = useBranches();
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10));

  const workforce = useQuery({
    queryKey: ["hr-report", tenantId, "workforce", branchId ?? null],
    queryFn: () => api.get<WorkforceReport>(`/hr/reports/workforce${query({ branchId })}`),
  });
  const vacancies = useQuery({
    queryKey: ["hr-report", tenantId, "vacancies", branchId ?? null],
    queryFn: () => api.get<VacancyRow[]>(`/hr/reports/vacancies${query({ branchId })}`),
  });
  const deadlines = useQuery({
    queryKey: ["hr-report", tenantId, "deadlines", branchId ?? null, from, to],
    queryFn: () => api.get<Deadline[]>(`/hr/reports/deadlines${query({ branchId, from, to })}`),
    enabled: !!from && !!to && from <= to,
  });
  const w = workforce.data;

  return (
    <div className="space-y-6">
      <HrSection title="Workforce" hint="Absence counts working days without attendance and without approved leave.">
        <QueryState q={workforce}>
          {w && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Stat label="Headcount" value={w.headcount} />
                <Stat label="Absent" value={pct(w.absentPercent)} hint={w.absentPercent == null ? "No attendance yet" : undefined} />
                <Stat label="On leave" value={pct(w.leavePercent)} />
                <Stat label="Trainings this year" value={w.trainingsThisYear} />
                <Stat label="Per person" value={Number(w.trainingsPerPerson ?? 0).toFixed(1)} />
                <Stat label="Trainings overdue" value={w.lateTrainings} />
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                <Counts title="By branch" data={w.byBranch} label={(k) => branchLabel(branches, k)} />
                <Counts title="By role" data={w.byDesignation} />
              </div>
              {w.months?.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted">
                        <th className="pb-2">Month</th>
                        <th className="pb-2 text-right">Joined</th>
                        <th className="pb-2 text-right">Left</th>
                        <th className="pb-2 text-right">Headcount</th>
                        <th className="pb-2 text-right">Turnover</th>
                      </tr>
                    </thead>
                    <tbody>
                      {w.months.map((m) => (
                        <tr key={m.month} className="border-b border-[#F1F3F5]">
                          <td className="py-1.5">{m.month}</td>
                          <td className="py-1.5 text-right">{m.joined}</td>
                          <td className="py-1.5 text-right">{m.left}</td>
                          <td className="py-1.5 text-right">{m.headcount}</td>
                          <td className="py-1.5 text-right">{pct(m.turnoverPercent)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </QueryState>
      </HrSection>

      <HrSection title="Vacancies" hint="From open vacancy to hire, per branch.">
        <QueryState q={vacancies} empty={!vacancies.data?.length} emptyText="No vacancies.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted">
                  <th className="pb-2">Branch</th>
                  <th className="pb-2 text-right">Open vacancies</th>
                  <th className="pb-2 text-right">Seats</th>
                  <th className="pb-2 text-right">Applicants</th>
                  <th className="pb-2 text-right">Interviews</th>
                  <th className="pb-2 text-right">Offers</th>
                  <th className="pb-2 text-right">Hired</th>
                  <th className="pb-2 text-right">Days to fill</th>
                </tr>
              </thead>
              <tbody>
                {(vacancies.data ?? []).map((v) => (
                  <tr key={v.branchId} className="border-b border-[#F1F3F5]">
                    <td className="py-1.5">{branchLabel(branches, v.branchId)}</td>
                    <td className="py-1.5 text-right">{v.openVacancies}</td>
                    <td className="py-1.5 text-right">{v.openSeats}</td>
                    <td className="py-1.5 text-right">{v.applicants}</td>
                    <td className="py-1.5 text-right">{v.interviews}</td>
                    <td className="py-1.5 text-right">{v.offers}</td>
                    <td className="py-1.5 text-right">{v.hired}</td>
                    <td className="py-1.5 text-right">{v.averageDaysToFill != null ? Number(v.averageDaysToFill).toFixed(0) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </QueryState>
      </HrSection>

      <HrSection title="Coming deadlines" hint="Probation ends, and certificates, licences and health records that expire.">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="dlFrom">From</Label>
            <Input id="dlFrom" type="date" className="mt-1 w-44" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="dlTo">To</Label>
            <Input id="dlTo" type="date" className="mt-1 w-44" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        {from > to ? (
          <p className="text-xs text-danger">The end is before the start.</p>
        ) : (
          <QueryState q={deadlines} empty={!deadlines.data?.length} emptyText="Nothing due in this period.">
            <ul className="space-y-1.5 text-sm">
              {[...(deadlines.data ?? [])]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((d, i) => (
                  <li key={`${d.staffMemberId}-${d.kind}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                    <span>
                      <Link href={`/hr/staff/${d.staffMemberId}`} className="font-medium text-heading hover:text-brand-600">
                        {d.name}
                      </Link>
                      <span className="ml-2 text-xs text-muted">
                        {d.what}
                        {!branchId ? ` · ${branchLabel(branches, d.branchId)}` : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge variant={d.date < today ? "danger" : "warning"}>{DEADLINE_KIND_LABEL[d.kind] ?? d.kind}</Badge>
                      <span className="text-xs font-semibold text-heading">{when(d.date)}</span>
                    </span>
                  </li>
                ))}
            </ul>
          </QueryState>
        )}
      </HrSection>
    </div>
  );
}
