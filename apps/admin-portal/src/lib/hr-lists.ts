"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useApiClient } from "@/lib/api";
import { useTenantStore } from "@/lib/tenant-store";
import {
  stripNested,
  type BlacklistRecord,
  type DisciplinaryRecord,
  type ExitRecord,
  type GrievanceRecord,
  type IncidentRecord,
  type LeaveRecord,
  type OvertimeRecord,
  type PolicyAckRecord,
  type QualificationRecord,
  type ReferenceRecord,
  type ShiftRecord,
  type TherapistRecord,
  type TherapySessionRecord,
  type TrainingRecord,
} from "@/lib/hr-staff-api";

/**
 * HR records read back from the API's list endpoints (added Nov 2026). Every record is
 * normalised to { kind, staffId, staffName, record }: the API nests the whole staff entity
 * (`staffMember`, `reporterStaff`, `therapist.staffMember`) on each row, which is flattened here.
 */
export type HrListKinds = {
  leave: LeaveRecord;
  shift: ShiftRecord;
  qualification: QualificationRecord;
  training: TrainingRecord;
  reference: ReferenceRecord;
  policy: PolicyAckRecord;
  overtime: OvertimeRecord;
  incident: IncidentRecord;
  disciplinary: DisciplinaryRecord;
  grievance: GrievanceRecord;
  exit: ExitRecord;
  blacklist: BlacklistRecord;
  therapist: TherapistRecord;
  therapySession: TherapySessionRecord;
};

export type HrListKind = keyof HrListKinds;

export type HrEntry<K extends HrListKind = HrListKind> = {
  kind: K;
  /** 0 when the record has no staff member (e.g. an incident with no reporter) */
  staffId: number;
  staffName: string;
  designation?: string | null;
  record: HrListKinds[K];
};

type StaffRef = { id?: number; fullName?: string; designation?: string | null } | null | undefined;

/** Builds `/path?a=1&b=2`, skipping empty values. */
export function hrUrl(path: string, params: Record<string, string | number | boolean | null | undefined> = {}): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

export function toEntry<K extends HrListKind>(kind: K, raw: Record<string, unknown>): HrEntry<K> {
  const therapist = raw.therapist as { id?: number; staffMember?: StaffRef } | undefined;
  const staff = (raw.staffMember ?? raw.reporterStaff ?? therapist?.staffMember) as StaffRef;
  const record = stripNested({ ...raw }) as Record<string, unknown>;
  if (therapist?.id != null && record.therapistId == null) record.therapistId = therapist.id;
  return {
    kind,
    staffId: Number(staff?.id ?? raw.staffMemberId ?? 0),
    staffName: String(staff?.fullName ?? raw.staffName ?? raw.fullName ?? "—"),
    designation: staff?.designation ?? null,
    record: record as HrListKinds[K],
  };
}

const newestFirst = (a: HrEntry, b: HrEntry) => {
  const ta = String((a.record as { createdAt?: string }).createdAt ?? "");
  const tb = String((b.record as { createdAt?: string }).createdAt ?? "");
  return tb.localeCompare(ta) || (b.record as { id: number }).id - (a.record as { id: number }).id;
};

/**
 * One HR list endpoint as entries. `url` is relative to the BFF (`/hr/...`); pass
 * `staffId` to keep only that person's rows when the endpoint cannot filter by staff.
 */
export function useHrList<K extends HrListKind>(
  kind: K,
  url: string | null,
  opts: { staffId?: number; enabled?: boolean } = {}
) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const query = useQuery({
    queryKey: ["hr", tenantId, kind, url],
    queryFn: () => api.get<Record<string, unknown>[]>(url ?? ""),
    enabled: !!url && opts.enabled !== false,
  });
  const entries = useMemo(
    () =>
      (Array.isArray(query.data) ? query.data : [])
        .map((r) => toEntry(kind, r))
        .filter((e) => opts.staffId == null || e.staffId === opts.staffId)
        .sort(newestFirst),
    [query.data, kind, opts.staffId]
  );
  return { ...query, entries };
}

/** Reload every HR list and staff view after a write. */
export function useHrInvalidate() {
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  return () => {
    for (const key of ["hr", "hr-staff", "hr-staff-list", "hr-staff-summary", "hr-analytics", "hr-payroll", "hr-requisitions"]) {
      void queryClient.invalidateQueries({ queryKey: [key, tenantId] });
    }
  };
}
