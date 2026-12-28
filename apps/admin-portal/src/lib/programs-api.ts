"use client";

import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "@/lib/api";
import { useHolds } from "@/components/security/Can";
import { useTenantStore } from "@/lib/tenant-store";

/**
 * Programs (grades) for the whole company (`/api/v1/programs`), such as Nursery or
 * Playgroup. Classrooms and fees pick one from this list instead of typing a grade
 * name, so "Nursery", "nursery" and "Nursury" cannot become three grades.
 */

/** `ProgramResponse` */
export type Program = {
  id: number;
  name: string;
  code: string | null;
  ageFromMonths: number | null;
  ageToMonths: number | null;
  displayOrder: number;
  active: boolean;
  createdAt: string;
};

/** `ProgramRequest` — body of `POST /programs` and `PUT /programs/{id}` */
export type ProgramRequest = {
  name: string;
  code?: string;
  ageFromMonths?: number;
  ageToMonths?: number;
  displayOrder?: number;
};

/** Name the backend keeps for fees that are for every program; no program may use it. */
export const ALL_PROGRAMS_NAME = "ALL";

export const programsKey = (tenantId: string, includeInactive: boolean) => ["programs", tenantId, includeInactive];

/**
 * The company's programs for dropdowns, sorted by `displayOrder` then name (the
 * server's order). Skipped when the login may not read them (FEE_READ, BRANCH_READ
 * or INQUIRY_READ), so callers fall back to their old program lists.
 */
export function usePrograms(includeInactive = false) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canRead = useHolds("programs.read");
  return useQuery({
    queryKey: programsKey(tenantId, includeInactive),
    queryFn: () => api.get<Program[]>(`/programs?includeInactive=${includeInactive}`),
    enabled: !!tenantId && canRead,
    staleTime: 5 * 60_000,
    retry: 0,
  });
}

/** "36–48 months" / "3–4 years" style age band, or null when no ages are set. */
export function programAgeLabel(p: Pick<Program, "ageFromMonths" | "ageToMonths">): string | null {
  const { ageFromMonths: from, ageToMonths: to } = p;
  if (from == null && to == null) return null;
  const fmt = (m: number) => (m % 12 === 0 && m >= 12 ? `${m / 12} yr` : `${m} mo`);
  if (from != null && to != null) return `${fmt(from)} – ${fmt(to)}`;
  return from != null ? `From ${fmt(from)}` : `Up to ${fmt(to as number)}`;
}

export type ProgramForm = {
  name: string;
  code: string;
  ageFromMonths: string;
  ageToMonths: string;
  displayOrder: string;
};

export const EMPTY_PROGRAM: ProgramForm = { name: "", code: "", ageFromMonths: "", ageToMonths: "", displayOrder: "" };

export function programForm(p: Program): ProgramForm {
  return {
    name: p.name,
    code: p.code ?? "",
    ageFromMonths: p.ageFromMonths != null ? String(p.ageFromMonths) : "",
    ageToMonths: p.ageToMonths != null ? String(p.ageToMonths) : "",
    displayOrder: p.displayOrder ? String(p.displayOrder) : "",
  };
}

/** Same rules the backend checks, so most mistakes are caught before the request. */
export function validateProgram(f: ProgramForm): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = f.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = "Required";
  else if (name.length > 100) errors.name = "At most 100 characters";
  else if (name.toUpperCase() === ALL_PROGRAMS_NAME) errors.name = "“ALL” is kept for fees that are for every program";
  if (f.code.trim().length > 30) errors.code = "At most 30 characters";
  const whole = (v: string) => v.trim() === "" || (Number.isInteger(Number(v)) && Number(v) >= 0);
  if (!whole(f.ageFromMonths)) errors.ageFromMonths = "0 or more, whole months";
  if (!whole(f.ageToMonths)) errors.ageToMonths = "0 or more, whole months";
  if (
    !errors.ageFromMonths &&
    !errors.ageToMonths &&
    f.ageFromMonths.trim() &&
    f.ageToMonths.trim() &&
    Number(f.ageToMonths) < Number(f.ageFromMonths)
  ) {
    errors.ageToMonths = "Not less than the starting age";
  }
  if (f.displayOrder.trim() && !Number.isInteger(Number(f.displayOrder))) errors.displayOrder = "Whole number";
  return errors;
}

export function programBody(f: ProgramForm): ProgramRequest {
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));
  return {
    name: f.name.trim().replace(/\s+/g, " "),
    code: f.code.trim() ? f.code.trim().toUpperCase() : undefined,
    ageFromMonths: num(f.ageFromMonths),
    ageToMonths: num(f.ageToMonths),
    displayOrder: num(f.displayOrder),
  };
}
