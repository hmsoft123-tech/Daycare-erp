/**
 * Payroll & HR analytics on the KinderPilot API (modules 7.6 / 7.10):
 * `GET /hr/governance/payroll`, `POST …/generate`, `PUT …/{id}/workflow`, advance loans.
 */

export type PayrollStatus = "DRAFT" | "REVIEW" | "LOCKED" | "DISBURSED";

export const PAYROLL_FLOW: PayrollStatus[] = ["DRAFT", "REVIEW", "LOCKED", "DISBURSED"];

export const PAYROLL_STATUS_LABEL: Record<PayrollStatus, string> = {
  DRAFT: "Draft",
  REVIEW: "In review",
  LOCKED: "Locked",
  DISBURSED: "Disbursed",
};

/** Verb for moving a record to this status. */
export const PAYROLL_ACTION: Record<PayrollStatus, string> = {
  DRAFT: "Draft",
  REVIEW: "Send to review",
  LOCKED: "Lock",
  DISBURSED: "Mark disbursed",
};

export function nextPayrollStatus(status: string | null | undefined): PayrollStatus | null {
  const i = PAYROLL_FLOW.indexOf((status ?? "DRAFT").toUpperCase() as PayrollStatus);
  return i >= 0 && i < PAYROLL_FLOW.length - 1 ? PAYROLL_FLOW[i + 1] : null;
}

type ApiStaffRef = { id?: number; fullName?: string; designation?: string | null; branchId?: string | null } | null;

/** `StaffPayrollRecord` as the API returns it (with the nested staff member). */
export type ApiPayrollRecord = {
  id: number;
  staffMember?: ApiStaffRef;
  branchId?: string | null;
  payrollMonth: number;
  payrollYear: number;
  /** Phase 5: currency, working / paid days and the employer's extra cost */
  currency?: string | null;
  workingDays?: number | null;
  paidDays?: number | null;
  employerCost?: number | null;
  baseSalary?: number | null;
  overtimeHours?: number | null;
  overtimeAmount?: number | null;
  advancesDeducted?: number | null;
  otherDeductions?: number | null;
  taxDeducted?: number | null;
  grossPayable?: number | null;
  netPayable?: number | null;
  payrollStatus?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  lockedBy?: string | null;
  lockedAt?: string | null;
  disbursedBy?: string | null;
  disbursedAt?: string | null;
  notes?: string | null;
};

/** Stored form: the nested staff member flattened to what the sheet shows. */
export type PayrollRow = Omit<ApiPayrollRecord, "staffMember"> & {
  staffId: number | null;
  staffName: string;
  designation?: string | null;
};

export function toPayrollRow(r: ApiPayrollRecord, fallback?: PayrollRow): PayrollRow {
  const { staffMember, ...rest } = r;
  return {
    ...rest,
    staffId: staffMember?.id ?? fallback?.staffId ?? null,
    staffName: staffMember?.fullName ?? fallback?.staffName ?? "Staff member",
    designation: staffMember?.designation ?? fallback?.designation ?? null,
    branchId: r.branchId ?? staffMember?.branchId ?? fallback?.branchId ?? null,
  };
}

export type ApiAdvanceLoan = {
  id: number;
  staffMember?: ApiStaffRef;
  branchId?: string | null;
  amount: number;
  reason?: string | null;
  disbursedAt?: string | null;
  monthlyDeduction?: number | null;
  balanceRemaining?: number | null;
  isSettled?: boolean | null;
};

export type HrAnalyticsSummary = {
  totalActiveStaff?: number;
  totalSubstitutes?: number;
  monthlyTurnoverRate?: number;
  absenteeismRate?: number;
  expiredCertificationsCount?: number;
  pendingDocVerificationsCount?: number;
  /** Empty when branches pay in different currencies: use `GET /hr/reports/payroll-cost`. */
  totalMonthlyPayrollCost?: number | null;
  totalIncidentsOpen?: number;
  childSafetyAlertsCount?: number;
};

/** "2026-11" key for a payroll period. */
export function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function periodLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** `Payroll.CostRow` from `GET /hr/reports/payroll-cost?branchId=&year=`. */
export type PayrollCostRow = {
  branchId?: string | null;
  designation?: string | null;
  currency?: string | null;
  month?: number | null;
  people?: number | null;
  gross?: number | null;
  employerCost?: number | null;
};
