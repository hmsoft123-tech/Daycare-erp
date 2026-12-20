/**
 * KinderPilot billing and payments (phase 3), reached through `/api/bff`:
 * part payments with receipts, challans, extra charges, fee adjustments that a
 * second person approves, expenses, finance reports and billing settings.
 * Shapes copied from `kinderpilot-api-types.ts` (namespace `Billing`, `BillingSettings`).
 * Responses: any field can be null except ids, counts and booleans.
 */

import { formatCurrency } from "@/lib/utils";

/* ── Payment methods ── */

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "ONLINE_GATEWAY", label: "Online payment" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];
export const paymentMethodLabel = (v: string | null | undefined) =>
  PAYMENT_METHODS.find((m) => m.value === v)?.label ?? v ?? "—";
/** Every method except cash needs a reference (cheque number, transfer id…). */
export const needsReference = (m: string) => m !== "CASH";

/** Money in its own currency; amounts in different currencies are never added up. */
export const money = (n: number | null | undefined, currency?: string | null) =>
  n == null ? "—" : formatCurrency(n, currency || undefined);

/** Adds amounts per currency: `{ PKR: 5000, USD: 20 }` → "PKR 5,000 · USD 20". */
export function moneyByCurrency(rows: { amount: number | null | undefined; currency?: string | null }[]): string {
  const by = new Map<string, number>();
  for (const r of rows) {
    if (r.amount == null) continue;
    const key = r.currency ?? "";
    by.set(key, (by.get(key) ?? 0) + r.amount);
  }
  if (!by.size) return money(0);
  return [...by.entries()].map(([c, n]) => money(n, c)).join(" · ");
}

/* ── Payments and challans ── */

/** With challanNumbers those are paid in that order; with only studentId the oldest open challans first. The rest becomes credit. */
export type PaymentRequest = {
  studentId?: number;
  challanNumbers?: string[];
  amount: number;
  currency?: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
};

export type ApiPayment = {
  id: number;
  receiptNumber?: string | null;
  studentId: number;
  amount: number;
  currency?: string | null;
  method?: PaymentMethod | null;
  reference?: string | null;
  notes?: string | null;
  receivedAt?: string | null;
  receivedBy?: string | null;
  reversed: boolean;
  allocations?: { challanId: number; amount: number }[] | null;
  credited?: number | null;
};

export type ChallanStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";

export type ApiChallan = {
  id: number;
  challanNumber: string;
  month?: string | null;
  gross?: number | null;
  discount?: number | null;
  net?: number | null;
  credited?: number | null;
  paid?: number | null;
  /** What is left to pay: show this, not `net` */
  outstanding?: number | null;
  currency?: string | null;
  dueDate?: string | null;
  status?: ChallanStatus | null;
  overdue: boolean;
};

export const CHALLAN_STATUS_LABEL: Record<ChallanStatus, string> = {
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partly paid",
  PAID: "Paid",
  CANCELLED: "Cancelled",
};

export const isOpenChallan = (c: ApiChallan) =>
  (c.status === "UNPAID" || c.status === "PARTIALLY_PAID") && (c.outstanding ?? 0) > 0;

/** A new key per payment attempt; reuse it when the same payment is sent again. */
export const newIdempotencyKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/* ── Extra charges ── */

export type ApiCharge = {
  id: number;
  type?: "LATE_FEE" | "LATE_PICKUP" | "CUSTOM" | null;
  description?: string | null;
  amount: number;
  currency?: string | null;
  /** Set once the charge is on a challan: it can then no longer be cancelled */
  challanId?: number | null;
  cancelled: boolean;
  createdBy?: string | null;
};

export const CHARGE_TYPE_LABEL: Record<string, string> = {
  LATE_FEE: "Late fee",
  LATE_PICKUP: "Late pickup",
  CUSTOM: "Extra charge",
};

/* ── Adjustments ── */

export type AdjustmentType = "CREDIT_NOTE" | "REFUND" | "CORRECTION" | "REVERSAL";
export type AdjustmentStatus = "PENDING" | "APPROVED" | "REJECTED";

export const ADJUSTMENT_LABELS: Record<AdjustmentType, string> = {
  CREDIT_NOTE: "Credit note",
  REFUND: "Refund",
  CORRECTION: "Correction",
  REVERSAL: "Payment reversal",
};

/** CREDIT_NOTE needs challanNumber, REVERSAL needs paymentId; REFUND takes challanNumber to pay back a paid challan. */
export type AdjustmentRequest = {
  type: AdjustmentType;
  studentId: number;
  challanNumber?: string;
  paymentId?: number;
  amount?: number;
  currency?: string;
  method?: PaymentMethod;
  reason: string;
};

export type ApiAdjustment = {
  id: number;
  adjustmentNumber?: string | null;
  type?: AdjustmentType | null;
  studentId?: number | null;
  challanId?: number | null;
  paymentId?: number | null;
  amount?: number | null;
  currency?: string | null;
  method?: PaymentMethod | null;
  reason?: string | null;
  status?: AdjustmentStatus | null;
  requestedBy?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  decisionNote?: string | null;
};

/* ── Expenses ── */

export type ExpenseRequest = {
  branchId?: string;
  category: string;
  description?: string;
  vendor?: string;
  amount: number;
  currency?: string;
  expenseDate: string;
};

export type ApiExpense = {
  id: number;
  /** The branch's number, not its code */
  branchId?: number | null;
  category?: string | null;
  description?: string | null;
  vendor?: string | null;
  amount: number;
  currency?: string | null;
  expenseDate?: string | null;
  createdBy?: string | null;
  voided: boolean;
  voidReason?: string | null;
};

/* ── Reports ── */

/** `branch` is empty in the total rows: one total per currency. */
export type ProfitRow = {
  branch?: string | null;
  currency?: string | null;
  received?: number | null;
  refunded?: number | null;
  expenses?: number | null;
  salaries?: number | null;
  profit?: number | null;
};

export type OutstandingRow = {
  studentId: number;
  studentName?: string | null;
  currency?: string | null;
  notDue?: number | null;
  days1To30?: number | null;
  days31To60?: number | null;
  over60?: number | null;
  total?: number | null;
};

/* ── Billing settings ── */

export type BillingValues = {
  currency?: string | null;
  lateFeeType?: "NONE" | "FIXED" | "PERCENT" | null;
  lateFeeValue?: number | null;
  lateFeeAfterDays?: number | null;
  lateFeeRepeatDays?: number | null;
  latePickupFee?: number | null;
  latePickupBlockMinutes?: number | null;
  siblingSecondPercent?: number | null;
  siblingThirdPercent?: number | null;
  autoChallanDay?: number | null;
  challanHeader?: string | null;
  challanFooter?: string | null;
  challanColor?: string | null;
};

/** `own`: what was saved here (empty = same as the company). `effective`: what applies. */
export type BillingSettingsResponse = {
  branchId?: string | null;
  own?: BillingValues | null;
  effective?: (BillingValues & { lateFeeSince?: string | null }) | null;
};

/* ── Paging and PDFs ── */

export const PAGE_SIZE = 50;

/** `?a=1&b=2` from the defined values only. */
export function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `?${s}` : "";
}

/**
 * Downloads a PDF from the BFF (`/api/bff/<path>`). The JSON API client cannot
 * read binary bodies, so this uses fetch directly; the session cookie carries the login.
 */
export async function downloadPdf(path: string, fileName: string) {
  const res = await fetch(`/api/bff${path}`, {
    credentials: "same-origin",
    headers: { Accept: "application/pdf, application/json", "X-Requested-With": "XMLHttpRequest" },
  });
  if (!res.ok) {
    let message = `Could not load the PDF (HTTP ${res.status})`;
    try {
      const body = (await res.json()) as { message?: string; error?: string };
      message = body.message || body.error || message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName.replace(/[^\w.-]+/g, "-")}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const receiptPdfPath = (paymentId: number) => `/payments/${paymentId}/receipt`;
export const challanPdfPath = (challanNumber: string) => `/challans/${encodeURIComponent(challanNumber)}/pdf`;
