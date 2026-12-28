"use client";

import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "@/lib/api";
import type { ApiClassroom } from "@/lib/students-api";
import { useTenantStore } from "@/lib/tenant-store";

/**
 * Classrooms (`/hierarchy/branches/{branchId}/classrooms`, `/hierarchy/classrooms/{id}`)
 * and their teachers, daily summary and ratio (`/classrooms/{id}/*`), through `/api/bff`.
 * A classroom belongs to a program: the program sets the price, the room only the seats.
 */

export type { ApiClassroom };

/** `ClassroomCreateRequest` */
export type ClassroomCreateRequest = {
  name: string;
  code: string;
  roomNumber?: string;
  capacity?: number;
  /** From `GET /programs` (preferred) */
  programId?: number;
  /** Name of an existing program, if programId is not sent */
  ageGroupOrGrade?: string;
};

/** `LinkedUserResponse` from `GET /classrooms/{id}/teachers` */
export type ClassroomTeacher = {
  userId: number;
  fullName?: string | null;
  email?: string | null;
  relationship?: string | null;
};

/** `Ratio` */
export type ClassroomRatio = {
  children?: number | null;
  teachers?: number | null;
  childrenPerTeacher?: number | null;
  exceeded?: boolean | null;
};

/** `SummaryResponse` from `GET /classrooms/{id}/summary?date=` */
export type ClassroomSummary = {
  classroomId?: number | null;
  name?: string | null;
  date?: string | null;
  capacity?: number | null;
  enrolled?: number | null;
  vacancies?: number | null;
  present?: number | null;
  insideNow?: number | null;
  absent?: number | null;
  onLeave?: number | null;
  notArrived?: number | null;
  joined?: number | null;
  left?: number | null;
  ratio?: ClassroomRatio | null;
};

/** The path takes the branch's numeric id (not its code). */
export const branchClassroomsPath = (branchNumericId: string) =>
  `/hierarchy/branches/${encodeURIComponent(branchNumericId)}/classrooms`;


export function useBranchClassrooms(branchNumericId: string | null | undefined) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  return useQuery({
    queryKey: ["classrooms", branchNumericId, tenantId],
    queryFn: () => api.get<ApiClassroom[]>(branchClassroomsPath(branchNumericId ?? "")),
    enabled: !!branchNumericId && !!tenantId,
  });
}

export type ClassroomForm = {
  name: string;
  code: string;
  roomNumber: string;
  capacity: string;
  programId: string;
};

export const EMPTY_CLASSROOM: ClassroomForm = { name: "", code: "", roomNumber: "", capacity: "", programId: "" };

export function validateClassroom(f: ClassroomForm, programsAvailable: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!f.name.trim()) errors.name = "Required";
  if (!f.code.trim()) errors.code = "Required";
  if (f.capacity.trim() && !(Number.isInteger(Number(f.capacity)) && Number(f.capacity) > 0)) {
    errors.capacity = "A whole number above 0";
  }
  if (!f.programId) errors.programId = programsAvailable ? "Choose a program" : "Add a program first (Settings → Programs)";
  return errors;
}

export function classroomBody(f: ClassroomForm): ClassroomCreateRequest {
  return {
    name: f.name.trim(),
    code: f.code.trim().toUpperCase(),
    roomNumber: f.roomNumber.trim() || undefined,
    capacity: f.capacity.trim() ? Number(f.capacity) : undefined,
    programId: Number(f.programId),
  };
}

/** Today's date (yyyy-MM-dd) in the browser's time zone, for `?date=`. */
export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
