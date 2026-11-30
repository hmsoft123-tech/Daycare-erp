"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Mail, Phone, Search } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  SHIFT_LABEL,
  STAFF_STATUS_LABEL,
  STAFF_STATUS_VARIANT,
  type HrStaffDetail,
  type StaffHeadcountSummary,
  type StaffStatus,
} from "@/lib/hr-staff-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches, useInBranchView } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatDate, getInitials } from "@/lib/utils";

const STATUS_FILTERS: ("ALL" | StaffStatus)[] = ["ALL", "ACTIVE", "PROBATION", "ONBOARDING", "SUSPENDED", "RESIGNED", "TERMINATED"];

/** Staff directory on `GET /hr/staff` + `GET /hr/staff/summary` (module 7.1). */
export function ApiStaffDirectory() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const { branches } = useBranches();
  const inView = useInBranchView(branchId);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("ALL");

  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  const list = useQuery({
    queryKey: ["hr-staff-list", tenantId, branchId],
    queryFn: () => api.get<HrStaffDetail[]>(`/hr/staff${qs}`),
  });
  const summary = useQuery({
    queryKey: ["hr-staff-summary", tenantId, branchId],
    queryFn: () => api.get<StaffHeadcountSummary>(`/hr/staff/summary${qs}`),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (list.data ?? [])
      .filter((s) => !s.branchId || inView(s.branchId))
      .filter((s) => status === "ALL" || s.status === status)
      .filter(
        (s) =>
          !q ||
          [s.fullName, s.designation, s.email, s.phone, s.cnicOrPassport, s.biometricUserId]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [list.data, inView, status, search]);

  const tiles = [
    { label: "Active staff", value: summary.data?.totalActiveStaff },
    { label: "Substitute pool", value: summary.data?.totalSubstitutePool },
    { label: "Documents to verify", value: summary.data?.unverifiedDocumentsCount },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl bg-surface px-4 py-3 shadow-card">
            <p className="text-xs text-muted">{t.label}</p>
            <p className="font-heading text-2xl font-bold text-heading">
              {summary.isPending ? "…" : t.value ?? 0}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            className="pl-9"
            placeholder="Search name, designation, CNIC, biometric ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((s) => (
              <SelectItem key={s} value={s}>{s === "ALL" ? "All statuses" : STAFF_STATUS_LABEL[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.isPending ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading staff…
        </div>
      ) : list.isError ? (
        <div className="rounded-2xl bg-surface p-8 text-center shadow-card">
          <p className="text-sm font-medium text-danger">{apiErrorMessage(list.error, "Could not load staff.")}</p>
          <Button variant="outline" className="mt-4" onClick={() => void list.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl bg-surface p-8 text-center text-sm text-muted shadow-card">
          {list.data?.length
            ? "No staff match these filters."
            : "No staff yet. Candidates become staff once their onboarding documents are verified (Staff Inquiries), or use the Hiring Wizard."}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((m) => (
            <Card key={m.id} className="h-full transition-shadow hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-start gap-4">
                  <Avatar className="h-12 w-12">
                    <AvatarFallback>{getInitials(m.fullName || "?")}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <Link href={`/hr/staff/${m.id}`} className="font-medium text-brand-900 hover:underline">
                      {m.fullName}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {m.designation && <Badge variant="info">{m.designation}</Badge>}
                      <Badge variant={STAFF_STATUS_VARIANT[m.status] ?? "secondary"}>
                        {STAFF_STATUS_LABEL[m.status] ?? m.status}
                      </Badge>
                      {m.isSubstitutePool && <Badge variant="secondary">Substitute</Badge>}
                    </div>
                    <p className="mt-2 text-xs text-muted">{m.branchName || branchLabel(branches, m.branchId)}</p>
                    {m.shiftType && <p className="text-xs text-muted">{SHIFT_LABEL[m.shiftType] ?? m.shiftType} shift</p>}
                    {m.joiningDate && <p className="text-xs text-muted">Joined {formatDate(m.joiningDate)}</p>}
                  </div>
                </div>
                <div className="mt-4 space-y-1 text-xs text-muted">
                  {m.phone && <p className="flex items-center gap-2"><Phone className="h-3 w-3" />{m.phone}</p>}
                  {m.email && <p className="flex items-center gap-2"><Mail className="h-3 w-3" />{m.email}</p>}
                </div>
                <Button asChild size="sm" variant="outline" className="mt-4 w-full">
                  <Link href={`/hr/staff/${m.id}`}>Open profile</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
