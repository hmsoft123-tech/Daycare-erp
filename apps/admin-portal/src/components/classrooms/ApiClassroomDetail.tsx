"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Loader2, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCan } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { branchStaffPath, type ApiBranchStaff } from "@/lib/branch-staff-api";
import { todayIso, type ApiClassroom, type ClassroomSummary, type ClassroomTeacher } from "@/lib/classrooms-api";
import { useBranches } from "@/lib/hooks/use-branches";
import type { ApiStudent } from "@/lib/students-api";
import { useTenantStore } from "@/lib/tenant-store";

/**
 * One classroom from the API (`GET /hierarchy/classrooms/{id}`): today's summary and
 * ratio, its teachers (`/classrooms/{id}/teachers`) and the children placed in it.
 */
export function ApiClassroomDetail({ id }: { id: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canManage = useCan("classroom.manage");
  const canStudents = useCan("students.read");
  const { branches } = useBranches();

  const roomQuery = useQuery({
    queryKey: ["classroom", tenantId, id],
    queryFn: () => api.get<ApiClassroom>(`/hierarchy/classrooms/${id}`),
    enabled: !!tenantId,
  });
  const room = roomQuery.data;
  const branch = branches.find((b) => b.id === String(room?.branchId ?? ""));

  const today = todayIso();
  const summaryQuery = useQuery({
    queryKey: ["classroom-summary", tenantId, id, today],
    queryFn: () => api.get<ClassroomSummary>(`/classrooms/${id}/summary?date=${today}`),
    enabled: !!tenantId,
    retry: 0,
  });
  const teachersKey = ["classroom-teachers", tenantId, id];
  const teachersQuery = useQuery({
    queryKey: teachersKey,
    queryFn: () => api.get<ClassroomTeacher[]>(`/classrooms/${id}/teachers`),
    enabled: !!tenantId,
    retry: 0,
  });
  const teachers = teachersQuery.data ?? [];

  // Teacher logins of the room's branch, for the assign dropdown.
  const branchKey = branch?.code ?? (room?.branchId != null ? String(room.branchId) : "");
  const staffQuery = useQuery({
    queryKey: ["branch-staff", tenantId, branchKey],
    queryFn: () => api.get<ApiBranchStaff[]>(branchStaffPath(branchKey)),
    enabled: canManage && !!branchKey,
    retry: 0,
  });
  const teacherOptions = useMemo(
    () =>
      (staffQuery.data ?? [])
        .filter((u) => /TEACHER/i.test(u.role ?? "") && u.active !== false)
        .filter((u) => !teachers.some((t) => t.userId === u.id)),
    [staffQuery.data, teachers]
  );

  // GET /students has no classroom filter: the branch's list is filtered here.
  const rosterQuery = useQuery({
    queryKey: ["students", tenantId, "branch", branchKey],
    queryFn: () => api.get<ApiStudent[]>(`/students?branchId=${encodeURIComponent(branchKey)}`),
    enabled: canStudents && !!branchKey,
    retry: 0,
  });
  const roster = (rosterQuery.data ?? []).filter((s) => s.classroomId === id);

  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);

  const refreshTeachers = () => {
    void queryClient.invalidateQueries({ queryKey: teachersKey });
    void queryClient.invalidateQueries({ queryKey: ["classroom-summary", tenantId, id] });
  };

  const assign = async () => {
    if (!pick || busy) return;
    setBusy(true);
    try {
      await api.post(`/classrooms/${id}/teachers`, { userId: Number(pick) });
      toast.success("Teacher assigned");
      setPick("");
      refreshTeachers();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not assign the teacher."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (t: ClassroomTeacher) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.delete(`/classrooms/${id}/teachers/${t.userId}`);
      toast.success(`${t.fullName || "Teacher"} removed`);
      refreshTeachers();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not remove the teacher."));
    } finally {
      setBusy(false);
    }
  };

  if (roomQuery.isPending) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading classroom…
      </div>
    );
  }
  if (roomQuery.isError || !room) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-danger">{apiErrorMessage(roomQuery.error, "Could not load the classroom.")}</p>
        <Button variant="outline" asChild>
          <Link href="/classrooms">Back to classrooms</Link>
        </Button>
      </div>
    );
  }

  const s = summaryQuery.data;
  const ratio = s?.ratio;
  const stat = (label: string, value: number | null | undefined) => (
    <div className="rounded-xl bg-bg px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-heading text-xl font-bold text-heading">{value ?? "—"}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/classrooms" className="inline-flex items-center gap-1 text-xs text-muted hover:text-heading">
            <ArrowLeft className="h-3.5 w-3.5" />
            All classrooms
          </Link>
          <h1 className="mt-1 font-heading text-2xl font-bold text-heading">{room.name || room.code}</h1>
          <p className="text-sm text-muted">
            {[branch?.name, room.code, room.roomNumber && `Room ${room.roomNumber}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {room.ageGroupOrGrade && <Badge variant="info">{room.ageGroupOrGrade}</Badge>}
          {room.active === false && <Badge variant="secondary">Inactive</Badge>}
          {room.hasVacancy === false && <Badge variant="warning">Full</Badge>}
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="font-semibold text-heading">Today</h2>
          {summaryQuery.isError ? (
            <p className="text-sm text-muted">{apiErrorMessage(summaryQuery.error, "Today's summary could not be loaded.")}</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stat("Seats", s?.capacity ?? room.capacity)}
              {stat("Enrolled", s?.enrolled ?? room.currentEnrolledCount)}
              {stat("Free seats", s?.vacancies ?? room.availableSeats)}
              {stat("Present", s?.present)}
              {stat("Inside now", s?.insideNow)}
              {stat("Absent", s?.absent)}
              {stat("On leave", s?.onLeave)}
              {stat("Not arrived", s?.notArrived)}
            </div>
          )}
          {ratio && (
            <p className={ratio.exceeded ? "flex items-center gap-2 text-sm font-medium text-danger" : "text-sm text-muted"}>
              {ratio.exceeded && <AlertTriangle className="h-4 w-4" />}
              {/* The API counts who is checked in right now, not who is assigned. */}
              Ratio now: {ratio.children ?? 0} children present · {ratio.teachers ?? 0} teacher(s) present
              {ratio.childrenPerTeacher != null
                ? ` · limit ${ratio.childrenPerTeacher} children per teacher`
                : (ratio.children ?? 0) > 0
                  ? " · no ratio rule fits these ages"
                  : ""}
              {ratio.exceeded ? " · over the limit" : ""}
            </p>
          )}
          <p className="text-[11px] text-muted">
            Counts children and teachers checked in to this room today and not yet checked out. Assigned teachers are not
            counted until they check in.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-heading">Assigned teachers</h2>
            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                <Select value={pick} onValueChange={setPick} disabled={staffQuery.isPending || teacherOptions.length === 0}>
                  <SelectTrigger className="w-64">
                    <SelectValue
                      placeholder={
                        staffQuery.isPending ? "Loading teachers…" : teacherOptions.length ? "Choose a teacher" : "No other teacher logins"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {teacherOptions.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.fullName || [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || `User ${u.id}`}
                        {u.email ? ` · ${u.email}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" disabled={!pick || busy} onClick={() => void assign()}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  Assign
                </Button>
              </div>
            )}
          </div>
          {canManage && staffQuery.isError && (
            <p className="text-xs text-muted">The branch&apos;s login accounts could not be listed.</p>
          )}
          {canManage && !staffQuery.isPending && !staffQuery.isError && (staffQuery.data ?? []).every((u) => !/TEACHER/i.test(u.role ?? "")) && (
            <p className="text-xs text-muted">
              No teacher logins in this branch yet: create one under{" "}
              <Link href="/hr/users" className="text-brand-600 hover:underline">
                User Accounts
              </Link>
              .
            </p>
          )}
          {teachersQuery.isPending ? (
            <p className="text-sm text-muted">Loading teachers…</p>
          ) : teachersQuery.isError ? (
            <p className="text-sm text-danger">{apiErrorMessage(teachersQuery.error, "Could not load the teachers.")}</p>
          ) : teachers.length === 0 ? (
            <p className="text-sm text-muted">No teacher assigned yet.</p>
          ) : (
            <ul className="divide-y divide-[#F1F3F5]">
              {teachers.map((t) => (
                <li key={t.userId} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <p className="text-sm font-medium text-heading">{t.fullName || `User ${t.userId}`}</p>
                    {t.email && <p className="text-xs text-muted">{t.email}</p>}
                  </div>
                  {canManage && (
                    <Button size="sm" variant="ghost" disabled={busy} aria-label={`Remove ${t.fullName ?? "teacher"}`} onClick={() => void remove(t)}>
                      <UserMinus className="h-4 w-4 text-danger" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canStudents && (
        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="font-semibold text-heading">Children ({rosterQuery.isPending ? "…" : roster.length})</h2>
            {rosterQuery.isError ? (
              <p className="text-sm text-danger">{apiErrorMessage(rosterQuery.error, "Could not load the children.")}</p>
            ) : roster.length === 0 && !rosterQuery.isPending ? (
              <p className="text-sm text-muted">No child is placed in this classroom yet.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {roster.map((c) => (
                  <li key={c.id}>
                    <Link href={`/students/${c.id}`} className="block rounded-xl border border-[#F1F3F5] px-3 py-2 hover:bg-bg">
                      <p className="text-sm font-medium text-heading">
                        {[c.firstName, c.lastName].filter(Boolean).join(" ") || c.studentCode || `Student ${c.id}`}
                      </p>
                      <p className="text-xs text-muted">{[c.studentCode, c.program].filter(Boolean).join(" · ")}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
