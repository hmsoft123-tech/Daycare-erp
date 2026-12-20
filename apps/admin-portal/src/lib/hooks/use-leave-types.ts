"use client";

import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "@/lib/api";
import { LEAVE_TYPES } from "@/lib/hr-staff-api";
import { useTenantStore } from "@/lib/tenant-store";

/** `People.LeaveTypeResponse` from `GET /hr/leave-types?branchId=`. */
export type ApiLeaveType = {
  code: string;
  branchId?: number | null;
  name?: string | null;
  paid?: boolean | null;
  daysPerYear?: number | null;
  carryOverMax?: number | null;
  encashable?: boolean | null;
};

/**
 * The school's leave types for a leave request. Since phase 5 the backend refuses a
 * `leaveType` that is not in this list, so the built-in list is only a fallback while
 * the API cannot be reached.
 */
export function useLeaveTypes(branchId?: string | null) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const query = useQuery({
    queryKey: ["hr-leave-types", tenantId, branchId ?? null],
    queryFn: () =>
      api.get<ApiLeaveType[]>(`/hr/leave-types${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`),
    staleTime: 5 * 60_000,
  });
  const fromApi = (query.data ?? []).map((t) => ({
    id: t.code,
    label: `${t.name || t.code}${t.paid === false ? " (unpaid)" : ""}`,
  }));
  const options = fromApi.length ? fromApi : query.isError ? LEAVE_TYPES : [];
  return { options, isPending: query.isPending, fromApi: fromApi.length > 0 };
}
