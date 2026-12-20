"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccess } from "@/components/security/Can";
import { LeaveList, OvertimeList } from "@/components/hr/staff/LeaveList";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { useHrRecord } from "@/components/hr/staff/use-hr-record";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import type { HrStaffDetail } from "@/lib/hr-staff-api";
import { useLeaveTypes } from "@/lib/hooks/use-leave-types";
import { hrUrl, useHrList } from "@/lib/hr-lists";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";

const FILTERS = [
  { id: "PENDING", label: "Pending" },
  { id: "APPROVED", label: "Approved" },
  { id: "REJECTED", label: "Rejected" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "ALL", label: "All" },
];

function Tabs({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-1 rounded-xl bg-bg p-1">
      {FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onChange(f.id)}
          className={`rounded-lg px-3 py-1 text-xs font-semibold ${value === f.id ? "bg-surface text-heading shadow-sm" : "text-muted"}`}
        >
          {f.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Leave & overtime on the HR API (module 7.4): apply, list (`GET /hr/operations/leaves`,
 * `/overtime`) and approve / reject. Follows the branch switcher.
 */
export function LeaveHub() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const access = useAccess();
  const canManage = access("hr.operations");
  const record = useHrRecord();
  const [filter, setFilter] = useState("PENDING");
  const [otFilter, setOtFilter] = useState("PENDING");
  const [staffId, setStaffId] = useState("");
  const leaveTypes = useLeaveTypes(branchId);

  const staff = useQuery({
    queryKey: ["hr-staff-list", tenantId, null],
    queryFn: () => api.get<HrStaffDetail[]>("/hr/staff"),
    enabled: canManage,
  });
  const options = useMemo(
    () =>
      (staff.data ?? [])
        .filter((s) => !["RESIGNED", "TERMINATED"].includes(s.status))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [staff.data]
  );

  const leaves = useHrList("leave", hrUrl("/hr/operations/leaves", { branchId, status: filter === "ALL" ? undefined : filter }));
  const overtime = useHrList("overtime", hrUrl("/hr/operations/overtime", { branchId }));
  const overtimeShown = overtime.entries.filter(
    (e) => otFilter === "ALL" || (e.record.status ?? "PENDING").toUpperCase() === otFilter
  );

  return (
    <div className="space-y-6">
      {canManage && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-heading text-base font-bold text-heading">Apply for leave</h2>
            <div className="max-w-sm">
              <Label>Staff member</Label>
              <Select value={staffId} onValueChange={setStaffId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder={staff.isPending ? "Loading staff…" : "Select staff member"} />
                </SelectTrigger>
                <SelectContent>
                  {options.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.fullName}
                      {s.designation ? ` · ${s.designation}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {staff.isError && <p className="mt-1 text-xs text-danger">{apiErrorMessage(staff.error, "Could not load staff.")}</p>}
            </div>
            <OpsForm
              key={leaveTypes.options.map((o) => o.id).join()}
              submitLabel="Submit leave request"
              disabled={!staffId}
              fields={[
                { name: "leaveType", label: "Leave type", type: "select", options: leaveTypes.options, required: true, defaultValue: leaveTypes.options[0]?.id ?? "" },
                { name: "reason", label: "Reason" },
                { name: "startDate", label: "From", type: "date", required: true },
                { name: "endDate", label: "To", type: "date", required: true },
              ]}
              validate={(v) => (v.startDate && v.endDate && v.endDate < v.startDate ? { endDate: "Must be on or after the start date" } : {})}
              onSubmit={async (v) => {
                const member = options.find((s) => String(s.id) === staffId);
                if (!member) return false;
                const ok = await record(
                  `/hr/operations/staff/${member.id}/leave-requests`,
                  { leaveType: v.leaveType, startDate: v.startDate, endDate: v.endDate, reason: v.reason || undefined },
                  `Leave request submitted for ${member.fullName}`
                );
                if (ok) setFilter("PENDING");
                return !!ok;
              }}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-base font-bold text-heading">Leave requests</h2>
            <Tabs value={filter} onChange={setFilter} />
          </div>
          {leaves.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
          ) : leaves.isError ? (
            <p className="text-sm text-danger">{apiErrorMessage(leaves.error, "Could not load leave requests.")}</p>
          ) : (
            <LeaveList entries={leaves.entries} canDecide={canManage} showStaff empty="No leave requests here." />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-bold text-heading">Overtime requests</h2>
              <p className="text-xs text-muted">Approved hours are paid on the next salary sheet. Request overtime from the staff profile.</p>
            </div>
            <Tabs value={otFilter} onChange={setOtFilter} />
          </div>
          {overtime.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
          ) : overtime.isError ? (
            <p className="text-sm text-danger">{apiErrorMessage(overtime.error, "Could not load overtime requests.")}</p>
          ) : (
            <OvertimeList entries={overtimeShown} canDecide={canManage} showStaff empty="No overtime requests here." />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
