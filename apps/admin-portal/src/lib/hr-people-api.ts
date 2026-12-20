/**
 * Phase 5 HR types: own HR page (`/hr/me/**`), payslips, salary components and tax,
 * final settlements, leave setup and balances, substitutes, health records, policies,
 * appraisals, interview panels, hiring checklists, therapy plans, incident steps,
 * HR reports and HR settings. Shapes follow the `Payroll`, `People` and `HrSettings`
 * namespaces of the backend's type file.
 */

export type StaffLeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

/** `Hr.StaffLeaveRequest` */
export type ApiStaffLeave = {
  id: number;
  staffMember?: { id?: number } | null;
  branchId?: string | null;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  status: StaffLeaveStatus;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
};

/** `People.LeaveBalance`: entitled and remaining are empty when the type's days are not counted. */
export type LeaveBalance = {
  code: string;
  name: string;
  paid: boolean;
  entitled?: number | null;
  used: number;
  waiting: number;
  remaining?: number | null;
};

/** `People.LeaveTypeResponse` */
export type LeaveTypeResponse = {
  code: string;
  branchId?: number | null;
  name: string;
  paid: boolean;
  daysPerYear?: number | null;
  carryOverMax?: number | null;
  encashable: boolean;
  active?: boolean;
};

export type LeaveTypeRequest = {
  name: string;
  paid?: boolean;
  daysPerYear?: number;
  carryOverMax?: number;
  encashable?: boolean;
  /** Always send true: without it the type is switched off. */
  active: boolean;
};

export type PayLineKind = "EARNING" | "DEDUCTION" | "TAX" | "LOAN" | "EMPLOYER_COST";

export const PAY_LINE_LABEL: Record<PayLineKind, string> = {
  EARNING: "Earning",
  DEDUCTION: "Deduction",
  TAX: "Tax",
  LOAN: "Loan instalment",
  EMPLOYER_COST: "Paid by the school",
};

export type PayLine = { kind: PayLineKind; description: string; amount: number };

/** `Payroll.PayslipResponse` */
export type Payslip = {
  id: number;
  staffMemberId: number;
  month: number;
  year: number;
  status: string;
  currency: string;
  workingDays: number;
  paidDays: number;
  gross: number;
  net: number;
  lines: PayLine[];
};

export type ComponentKind = "EARNING" | "DEDUCTION" | "EMPLOYER_COST";

export const COMPONENT_KIND_LABEL: Record<ComponentKind, string> = {
  EARNING: "Allowance (paid to staff)",
  DEDUCTION: "Deduction",
  EMPLOYER_COST: "Paid by the school (e.g. pension)",
};

/** `Payroll.ComponentRequest`: with percent, value is a % of the basic salary. */
export type ComponentRequest = {
  name: string;
  kind: ComponentKind;
  percent?: boolean;
  value: number;
  affectsTax?: boolean;
  forEveryone?: boolean;
};

export type SalaryComponent = ComponentRequest & {
  id: number;
  /** Empty: a company component. */
  branchId?: number | string | null;
  percent: boolean;
  affectsTax: boolean;
  forEveryone: boolean;
};

export type StaffSalary = {
  taxExempt?: boolean;
  components: { componentId: number; value?: number }[];
};

export type TaxBand = { from: number; rate: number };
export type TaxRule = { branchId?: number | string | null; effectiveFrom: string; bands: TaxBand[] };

export type SettlementStatus = "DRAFT" | "APPROVED" | "PAID";

/** `Payroll.SettlementResponse`: a negative net means the person still owes the school. */
export type Settlement = {
  id: number;
  exitId: number;
  staffMemberId: number;
  currency: string;
  gross: number;
  net: number;
  status: SettlementStatus;
  createdBy?: string | null;
  approvedBy?: string | null;
  paidAt?: string | null;
  lines: PayLine[];
};

export type ExtraLine = { description: string; amount: number; deduction?: boolean };

/** `People.Person` and `People.SubstituteOverview` */
export type SubPerson = { staffMemberId: number; name: string; designation?: string | null; classroomId?: string | null };
export type Absence = { absent: SubPerson; reason: string; substitute?: SubPerson | null };
export type SubstituteOverview = { date: string; absences: Absence[]; available: SubPerson[] };

export type HealthType = "VACCINATION" | "MEDICAL_FITNESS";
export const HEALTH_TYPE_LABEL: Record<HealthType, string> = {
  VACCINATION: "Vaccination",
  MEDICAL_FITNESS: "Medical fitness",
};
export type HealthRecord = {
  id: number;
  type: HealthType;
  name: string;
  doneOn: string;
  validUntil?: string | null;
  notes?: string | null;
};

/** `People.StaffPolicy`: signedAt is empty while this version is not signed. */
export type StaffPolicy = {
  policyVersionId: number;
  title: string;
  version: number;
  body: string;
  signedAt?: string | null;
};

export type AppraisalRequest = {
  period: string;
  score: number;
  strengths?: string;
  improvements?: string;
  goals?: string;
  newSalary?: number;
};

export type Appraisal = {
  id: number;
  staffMemberId: number;
  period: string;
  score: number;
  strengths?: string | null;
  improvements?: string | null;
  goals?: string | null;
  newSalary?: number | null;
  reviewedBy?: string | null;
  completedBy?: string | null;
  completedAt?: string | null;
};

export type StepResponse = { id: number; note: string; createdBy?: string | null; createdAt?: string | null };

export type PanelScore = { criterion: string; score: number; comment?: string | null };
export type PanelScores = { userId: number; name: string; scores: PanelScore[]; average?: number | null };

export type ChecklistItem = { id: number; name: string; done: boolean; doneBy?: string | null; doneAt?: string | null };

export type SessionStatus = "PLANNED" | "DONE" | "CANCELLED" | "MISSED";
export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  PLANNED: "Planned",
  DONE: "Done",
  CANCELLED: "Cancelled",
  MISSED: "Missed",
};

export type PlanRequest = {
  studentId: number;
  therapistId: number;
  goal: string;
  startDate: string;
  endDate?: string;
  sessionsPerWeek: number;
};

export type TherapyPlan = {
  id: number;
  studentId: number;
  therapistId: number;
  goal: string;
  startDate: string;
  endDate?: string | null;
  sessionsPerWeek: number;
  closedOn?: string | null;
  planned: number;
  done: number;
  missed: number;
  hoursDone: number;
  firstProgress?: number | null;
  lastProgress?: number | null;
};

export type TherapySession = {
  id: number;
  planId: number;
  studentId: number;
  therapistId: number;
  startsAt: string;
  minutes: number;
  status: SessionStatus;
  progress?: number | null;
  notes?: string | null;
};

/** `People.WorkforceReport` */
export type WorkforceReport = {
  headcount: number;
  byBranch: Record<string, number>;
  byDesignation: Record<string, number>;
  months: { month: string; joined: number; left: number; headcount: number; turnoverPercent: number }[];
  absentPercent?: number | null;
  leavePercent?: number | null;
  lateTrainings: number;
  trainingsThisYear: number;
  trainingsPerPerson: number;
};

export type VacancyRow = {
  branchId: string;
  openVacancies: number;
  openSeats: number;
  applicants: number;
  interviews: number;
  offers: number;
  hired: number;
  averageDaysToFill?: number | null;
};

/** kind: PROBATION, CERTIFICATE, LICENSE or HEALTH. */
export type Deadline = {
  staffMemberId: number;
  name: string;
  branchId: string;
  kind: string;
  what: string;
  date: string;
};

export const DEADLINE_KIND_LABEL: Record<string, string> = {
  PROBATION: "Probation ends",
  CERTIFICATE: "Certificate expires",
  LICENSE: "Licence expires",
  HEALTH: "Health record expires",
};

export const WEEK_DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export type HrSettingsValues = { workDays?: WeekDay[]; payrollTwoPerson?: boolean };
export type HrSettingsResponse = {
  branchId?: string | null;
  own: HrSettingsValues;
  effective: { workDays: WeekDay[]; payrollTwoPerson: boolean; timeZone?: string };
};

/** "+05:00" in a URL query must be written as %2B (encodeURIComponent does that). */
export function isoWithZone(local: string): string {
  // `local` is a datetime-local value: "2026-12-20T09:30". The browser's offset is appended.
  const d = new Date(local);
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const hh = String(Math.floor(Math.abs(off) / 60)).padStart(2, "0");
  const mm = String(Math.abs(off) % 60).padStart(2, "0");
  return `${local.length === 16 ? `${local}:00` : local}${sign}${hh}:${mm}`;
}

export function monthName(month: number, year?: number): string {
  return new Date(year ?? 2000, month - 1, 1).toLocaleDateString(undefined, year ? { month: "long", year: "numeric" } : { month: "long" });
}

/** True for a 404, which on `/hr/me/**` means HR has not linked this login to a staff record. */
export function isNotFound(e: unknown): boolean {
  return (e as { status?: number } | null)?.status === 404;
}
