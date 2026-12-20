/**
 * HR staff profiles & operations on the KinderPilot API (modules 7.1 / 7.4).
 * Staff records: `GET /hr/staff`, `/hr/staff/{id}`, `/hr/staff/summary`.
 * Operations (`/hr/operations/**`) and governance records are read back through
 * the list hooks in `hr-lists.ts`.
 */
import type { HrStaffDetail, StaffStatus } from "@/lib/hr-recruitment-api";

export type { HrStaffDetail, StaffStatus };

export type StaffHeadcountSummary = {
  totalActiveStaff?: number;
  totalSubstitutePool?: number;
  unverifiedDocumentsCount?: number;
  staffCountByBranch?: Record<string, number>;
};

export const STAFF_STATUS_LABEL: Record<StaffStatus, string> = {
  ONBOARDING: "Onboarding",
  ACTIVE: "Active",
  PROBATION: "Probation",
  SUSPENDED: "Suspended",
  TERMINATED: "Terminated",
  RESIGNED: "Resigned",
};

export const STAFF_STATUS_VARIANT: Record<StaffStatus, "success" | "warning" | "danger" | "info" | "secondary"> = {
  ONBOARDING: "info",
  ACTIVE: "success",
  PROBATION: "warning",
  SUSPENDED: "danger",
  TERMINATED: "danger",
  RESIGNED: "secondary",
};

export const SHIFT_LABEL: Record<string, string> = {
  MORNING: "Morning",
  EVENING: "Evening",
  FULL_DAY: "Full day",
};

export const LEAVE_TYPES = [
  { id: "CASUAL", label: "Casual" },
  { id: "SICK", label: "Sick" },
  { id: "ANNUAL", label: "Annual" },
  { id: "MATERNITY", label: "Maternity" },
  { id: "PATERNITY", label: "Paternity" },
  { id: "UNPAID", label: "Unpaid" },
];

export function leaveTypeLabel(type: string | null | undefined): string {
  return LEAVE_TYPES.find((t) => t.id === type)?.label ?? String(type ?? "Leave").replace(/_/g, " ").toLowerCase();
}

/** Inclusive day count between two ISO dates. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000) + 1);
}

/** Staff ids from the API are numeric; anything else is a local demo record. */
export function isApiStaffId(id: string): boolean {
  return /^\d{1,12}$/.test(id);
}

/** Policies staff sign on joining (`POST …/policy-acknowledgements`). */
export const STAFF_POLICIES = [
  "Child Protection & Safeguarding Policy",
  "Anti-Harassment & Code of Conduct",
  "Staff Handbook & Leave Policy",
  "Confidentiality & Data Protection",
];

// ── Operation records (responses carry a nested `staffMember`, which we drop) ──

type Audit = { id: number; createdAt?: string | null };

export type LeaveRecord = Audit & {
  branchId?: string | null;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  status?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
};

export type ShiftRecord = Audit & {
  branchId?: string | null;
  classroomId?: string | null;
  shiftDate: string;
  shiftType: string;
};

export type QualificationRecord = Audit & {
  degreeTitle: string;
  institution: string;
  yearOfCompletion?: number | null;
  verificationStatus?: string | null;
  documentUrl?: string | null;
};

export type TrainingRecord = Audit & {
  trainingName: string;
  provider?: string | null;
  trainingDate?: string | null;
  certificateUrl?: string | null;
  expiryDate?: string | null;
};

export type ReferenceRecord = Audit & {
  refereeName: string;
  refereeDesignation?: string | null;
  refereePhone?: string | null;
  refereeEmail?: string | null;
  status?: string | null;
  notes?: string | null;
};

export type PolicyAckRecord = Audit & {
  policyName: string;
  acknowledgedAt?: string | null;
  esignedIp?: string | null;
};

export type OvertimeRecord = Audit & {
  overtimeDate: string;
  hoursRequested: number;
  reason?: string | null;
  status?: string | null;
};

export type RequisitionRecord = Audit & {
  companyId?: string | null;
  branchId?: string | null;
  branch?: { code?: string | null; name?: string | null } | null;
  title: string;
  requiredHeadcount?: number | null;
  description?: string | null;
  /** DRAFT, APPROVED, OPEN, FILLED or CLOSED */
  status?: string | null;
  /** Last day applications are taken (phase 5) */
  closesOn?: string | null;
  filledAt?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
};

/** Drops the nested staff member (and its branch) the API echoes back on every record. */
export function stripStaff<T extends object>(record: T): Omit<T, "staffMember"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { staffMember, ...rest } = record as T & { staffMember?: unknown };
  return rest;
}

export function isExpired(date: string | null | undefined, today = new Date().toISOString().slice(0, 10)): boolean {
  return !!date && date < today;
}

// ── Governance (modules 7.5, 7.8, 7.9) ────────────────────────────────

export const INCIDENT_TYPES = [
  { id: "CHILD_SAFETY", label: "Child safety / supervision" },
  { id: "INJURY_ACCIDENT", label: "Injury or accident" },
  { id: "STAFF_MISCONDUCT", label: "Staff misconduct" },
  { id: "POLICY_BREACH", label: "Policy breach" },
  { id: "ATTENDANCE_BREACH", label: "Tardiness / absence" },
];

export const SEVERITIES = [
  { id: "LOW", label: "Low" },
  { id: "MEDIUM", label: "Medium" },
  { id: "HIGH", label: "High" },
  { id: "CRITICAL", label: "Critical" },
];

export const DISCIPLINARY_ACTIONS = [
  { id: "VERBAL_WARNING", label: "Verbal warning" },
  { id: "WRITTEN_WARNING", label: "Written warning" },
  { id: "FINAL_WARNING", label: "Final warning" },
  { id: "SUSPENSION", label: "Suspension" },
  { id: "TERMINATION", label: "Termination" },
];

export const THERAPY_SPECIALTIES = [
  { id: "SPEECH_THERAPY", label: "Speech & language" },
  { id: "OCCUPATIONAL_THERAPY", label: "Occupational therapy" },
  { id: "ABA_BEHAVIORAL", label: "Behavioural (ABA)" },
  { id: "PHYSIOTHERAPY", label: "Physiotherapy" },
  { id: "CLINICAL_PSYCHOLOGY", label: "Clinical psychology" },
];

export function optionLabel(options: { id: string; label: string }[], id: string | null | undefined): string {
  return options.find((o) => o.id === id)?.label ?? String(id ?? "—").replace(/_/g, " ").toLowerCase();
}

export type IncidentRecord = Audit & {
  reporterUsername?: string | null;
  branchId?: string | null;
  incidentType: string;
  severity?: string | null;
  description: string;
  childInvolvedId?: number | null;
  isChildSafetyViolation?: boolean | null;
  /** OPEN, INVESTIGATING (phase 5) or RESOLVED */
  status?: string | null;
  resolutionNotes?: string | null;
};

export type DisciplinaryRecord = Audit & {
  incidentLogId?: number | null;
  actionType: string;
  issuedBy?: string | null;
  issuedAt?: string | null;
  details?: string | null;
  documentUrl?: string | null;
  appealStatus?: string | null;
};

export type GrievanceRecord = Audit & {
  grievanceText: string;
  status?: string | null;
  reviewedBy?: string | null;
  resolutionNotes?: string | null;
};

export type ClearanceItem = {
  id: number;
  department: string;
  isCleared?: boolean | null;
  clearedBy?: string | null;
  clearedAt?: string | null;
  notes?: string | null;
};

export type ExitRecord = Audit & {
  branchId?: string | null;
  resignationDate: string;
  effectiveDate?: string | null;
  reason?: string | null;
  status?: string | null;
  processedBy?: string | null;
  /** Phase 5: `PUT /hr/governance/exits/{id}/interview` */
  exitInterviewNotes?: string | null;
  /** Not in the spec's StaffExitRequest — read defensively in case the backend returns the provisioned items */
  clearanceItems?: ClearanceItem[] | null;
};

export type BlacklistRecord = Audit & {
  cnicOrPassport?: string | null;
  fullName?: string | null;
  reason: string;
  blacklistedBy?: string | null;
  blacklistedAt?: string | null;
  isGlobal?: boolean | null;
};

export type TherapistRecord = Audit & {
  specialty: string;
  clinicalLicenseNumber?: string | null;
  licenseExpiryDate?: string | null;
  licenseIssuingAuthority?: string | null;
};

export type TherapySessionRecord = Audit & {
  therapistId?: number | null;
  childId?: number | null;
  branchId?: string | null;
  sessionDate: string;
  hoursDelivered?: number | null;
  goalMetricsJson?: string | null;
  iepReference?: string | null;
  sessionNotes?: string | null;
};

/** Removes nested objects the API echoes on governance records (staff, reporter, therapist, incident). */
export function stripNested<T extends object>(record: T): T {
  const out = { ...record } as Record<string, unknown>;
  for (const key of ["staffMember", "reporterStaff", "therapist", "exitRequest"]) delete out[key];
  if (out.incidentLog && typeof out.incidentLog === "object") {
    out.incidentLogId = (out.incidentLog as { id?: number }).id ?? out.incidentLogId;
    delete out.incidentLog;
  }
  if (Array.isArray(out.clearanceItems)) {
    out.clearanceItems = (out.clearanceItems as Record<string, unknown>[]).map((i) => {
      const { exitRequest: _drop, ...rest } = i; // eslint-disable-line @typescript-eslint/no-unused-vars
      return rest;
    });
  }
  return out as T;
}
