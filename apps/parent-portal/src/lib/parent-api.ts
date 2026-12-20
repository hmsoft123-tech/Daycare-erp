/**
 * What a parent reads and sends on the KinderPilot API (through `/api/bff`). Shapes follow
 * the backend's type file (Parents, Students, Policies, Attendance, Billing, Notifications,
 * Messages). The backend limits every call to the parent's own children.
 */

export type ChildStatus = "ENROLLED" | "ACTIVE" | "ON_HOLD" | "WITHDRAWN" | "ALUMNI" | "INACTIVE" | "SUSPENDED" | "GDPR_ANONYMIZED";
export type Messaging = "OFF" | "OFFICE" | "OFFICE_AND_TEACHER";

/** `Parents.Child`: today is empty when the child has not arrived. */
export type HomeChild = {
  studentId: number;
  studentCode?: string | null;
  name: string;
  status?: ChildStatus | null;
  classroom?: string | null;
  today?: "PRESENT" | "ABSENT" | "LEAVE" | null;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  /** currency → amount; never added up across currencies */
  outstanding?: Record<string, number> | null;
  nextDueDate?: string | null;
  policiesToAnswer?: number[] | null;
  unreadConversations?: number | null;
  messaging?: Messaging | null;
};

export type HomeResponse = {
  name?: string | null;
  email?: string | null;
  unreadNotifications?: number | null;
  children?: HomeChild[] | null;
};

export const STATUS_LABEL: Record<string, string> = {
  ENROLLED: "Enrolled",
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  WITHDRAWN: "Withdrawn",
  ALUMNI: "Alumni",
  INACTIVE: "Inactive",
  SUSPENDED: "Suspended",
};

/* ── Care ── */

export type Severity = "LOW" | "MEDIUM" | "HIGH";
export const SEVERITY_LABEL: Record<Severity, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };

export type CareNeed = {
  id: number;
  type: "ALLERGY" | "DIET" | "CONDITION";
  name: string;
  severity: Severity;
  instructions?: string | null;
};
export const CARE_NEED_LABEL = { ALLERGY: "Allergy", DIET: "Diet", CONDITION: "Condition" } as const;

export type CareLogType = "HEALTH" | "HYGIENE" | "MEAL" | "SLEEP" | "OTHER";
export const CARE_LOG_LABEL: Record<CareLogType, string> = {
  HEALTH: "Health",
  HYGIENE: "Hygiene",
  MEAL: "Meal",
  SLEEP: "Sleep",
  OTHER: "Other",
};
export type CareLog = {
  id: number;
  type: CareLogType;
  details: string;
  occurredAt?: string | null;
  /** A correction of an earlier entry */
  amendsId?: number | null;
  recordedBy?: string | null;
};

export type ChildIncident = {
  id: number;
  type: "INJURY" | "ILLNESS" | "BEHAVIOUR" | "SAFETY" | "OTHER";
  severity: Severity;
  description: string;
  actionTaken?: string | null;
  occurredAt?: string | null;
  amendsId?: number | null;
  recordedBy?: string | null;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | null;
};
export const INCIDENT_LABEL = { INJURY: "Injury", ILLNESS: "Illness", BEHAVIOUR: "Behaviour", SAFETY: "Safety", OTHER: "Other" } as const;

export type Medication = {
  id: number;
  medicine: string;
  dose: string;
  instructions?: string | null;
  startDate: string;
  endDate: string;
  maxPerDay: number;
  /** Medicine added by staff waits for the parent (PENDING). */
  status: "PENDING" | "APPROVED" | "STOPPED";
  permittedBy?: string | null;
  permittedOnPaper?: boolean | null;
  permittedAt?: string | null;
};
export type MedicationRequest = {
  medicine: string;
  dose: string;
  instructions?: string;
  startDate: string;
  endDate: string;
  maxPerDay: number;
};
export type Dose = { id: number; givenAt: string; givenBy?: string | null; notes?: string | null };

/* ── Progress and documents ── */

export type Milestone = { id: number; area: string; title: string; ageFromMonths?: number | null; ageToMonths?: number | null };
export type ChildMilestone = { milestoneId: number; achievedOn?: string | null; notes?: string | null };

export type ProgressReport = {
  id: number;
  period: string;
  summary?: string | null;
  items?: { area: string; rating: string; comment?: string | null }[] | null;
  /** Parents only get published reports. */
  publishedAt?: string | null;
};

export type IssuedDocument = {
  id: number;
  type: "ID_CARD" | "ENROLLMENT_LETTER" | "FEE_NOTICE" | "REPORT_CARD" | "TRANSFER_CERTIFICATE" | "LEAVING_CERTIFICATE";
  documentNumber?: string | null;
  issuedAt?: string | null;
  issuedBy?: string | null;
};
export const DOCUMENT_LABEL: Record<IssuedDocument["type"], string> = {
  ID_CARD: "ID card",
  ENROLLMENT_LETTER: "Enrollment letter",
  FEE_NOTICE: "Fee notice",
  REPORT_CARD: "Report card",
  TRANSFER_CERTIFICATE: "Transfer certificate",
  LEAVING_CERTIFICATE: "Leaving certificate",
};

/* ── Policies and consents ── */

export type PolicyType = "POLICY" | "AGREEMENT" | "MEDIA_CONSENT" | "MEDICAL_CONSENT" | "TRIP_CONSENT" | "OTHER";
export const POLICY_TYPE_LABEL: Record<PolicyType, string> = {
  POLICY: "Policy",
  AGREEMENT: "Agreement",
  MEDIA_CONSENT: "Photos and media",
  MEDICAL_CONSENT: "Medical care",
  TRIP_CONSENT: "Trips",
  OTHER: "Other",
};
export type Policy = {
  policyId: number;
  title: string;
  type: PolicyType;
  audience?: "PARENTS" | "STAFF" | "EVERYONE" | null;
  versionId: number;
  version: number;
  body: string;
  publishedAt?: string | null;
};
/** The newest consent per version counts. */
export type Consent = {
  id: number;
  policyVersionId: number;
  granted: boolean;
  signedName?: string | null;
  onPaper?: boolean | null;
  signedAt?: string | null;
  recordedBy?: string | null;
};

/* ── Leave and pickup ── */

export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type ChildLeave = {
  id: number;
  studentId: number;
  studentName?: string | null;
  from: string;
  to: string;
  reason?: string | null;
  status: LeaveStatus;
  decidedBy?: string | null;
  note?: string | null;
  createdAt?: string | null;
};
export const LEAVE_LABEL: Record<LeaveStatus, string> = {
  PENDING: "Waiting",
  APPROVED: "Approved",
  REJECTED: "Not approved",
  CANCELLED: "Cancelled",
};

/** `Attendance.AttendanceResponse`. An empty status means the child has not arrived yet. */
export type AttendanceStatus = "PRESENT" | "ABSENT" | "LEAVE";
export type AttendanceDay = {
  studentId: number;
  studentName?: string | null;
  classroomId?: number | null;
  date: string;
  status?: AttendanceStatus | null;
  note?: string | null;
  checkedInAt?: string | null;
  checkInMethod?: "MANUAL" | "PIN" | "QR" | null;
  broughtBy?: string | null;
  lateArrivalMinutes?: number | null;
  checkedOutAt?: string | null;
  checkOutMethod?: "MANUAL" | "PIN" | "QR" | null;
  collectedBy?: string | null;
  latePickupMinutes?: number | null;
};
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { PRESENT: "Present", ABSENT: "Absent", LEAVE: "On leave" };

/** `Students.ContactResponse`: people the school may call, and who may collect the child. */
export type Contact = {
  id: number;
  fullName: string;
  relationship?: string | null;
  phone?: string | null;
  cnic?: string | null;
  emergencyContact?: boolean | null;
  pickupAllowed?: boolean | null;
  validUntil?: string | null;
};

export const WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export const WEEKDAY_LABEL: Record<Weekday, string> = {
  MONDAY: "Monday",
  TUESDAY: "Tuesday",
  WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday",
  FRIDAY: "Friday",
  SATURDAY: "Saturday",
  SUNDAY: "Sunday",
};
/** `Students.ScheduleDay`: the usual drop-off and pickup of one weekday. */
export type ScheduleDay = { weekday: Weekday; dropOffTime?: string | null; pickupTime?: string | null; contactId?: number | null };

/** Works once and for 5 minutes. */
export type PickupCode = { code: string; expiresAt: string };

/* ── Fees ── */

export type Challan = {
  id: number;
  challanNumber: string;
  month?: string | null;
  gross: number;
  discount: number;
  net: number;
  credited: number;
  paid: number;
  outstanding: number;
  currency?: string | null;
  dueDate?: string | null;
  status: "UNPAID" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
  overdue: boolean;
};
export const CHALLAN_LABEL: Record<Challan["status"], string> = {
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partly paid",
  PAID: "Paid",
  CANCELLED: "Cancelled",
};

export type Payment = {
  id: number;
  receiptNumber?: string | null;
  studentId: number;
  amount: number;
  currency?: string | null;
  method: "CASH" | "CHEQUE" | "BANK_TRANSFER" | "ONLINE_GATEWAY";
  reference?: string | null;
  receivedAt?: string | null;
  reversed: boolean;
  credited?: number | null;
};
export const METHOD_LABEL: Record<Payment["method"], string> = {
  CASH: "Cash",
  CHEQUE: "Cheque",
  BANK_TRANSFER: "Bank transfer",
  ONLINE_GATEWAY: "Online",
};

export type Charge = {
  id: number;
  type: "LATE_FEE" | "LATE_PICKUP" | "CUSTOM";
  description: string;
  amount: number;
  currency?: string | null;
  challanId?: number | null;
  cancelled: boolean;
};
export const CHARGE_LABEL: Record<Charge["type"], string> = {
  LATE_FEE: "Late fee",
  LATE_PICKUP: "Late pickup",
  CUSTOM: "Extra charge",
};

/* ── Notifications ── */

export const NOTIFICATION_TYPES = [
  "ANNOUNCEMENT",
  "MESSAGE",
  "FEES",
  "ABSENCE",
  "HEALTH",
  "PROGRESS",
  "OFFICE",
  "ATTENDANCE",
  "EMERGENCY",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const NOTIFICATION_LABEL: Record<NotificationType, string> = {
  ANNOUNCEMENT: "Announcements",
  MESSAGE: "Messages",
  FEES: "Fees",
  ABSENCE: "Absence and leave",
  HEALTH: "Health",
  PROGRESS: "Progress reports",
  OFFICE: "From the office",
  ATTENDANCE: "Check-in and check-out",
  EMERGENCY: "Emergencies",
};
/** Where a parent goes from a notification of this type. */
export function notificationHref(type: NotificationType | null | undefined, studentId?: number | null): string {
  const child = studentId ? `/children/${studentId}` : "/children";
  switch (type) {
    case "MESSAGE":
    case "OFFICE":
      return "/messages";
    case "FEES":
      return "/billing";
    case "ABSENCE":
      return "/requests";
    case "HEALTH":
      return `${child}?tab=health`;
    case "PROGRESS":
      return `${child}?tab=progress`;
    case "ATTENDANCE":
      return studentId ? `/school/attendance?child=${studentId}` : "/school/attendance";
    case "ANNOUNCEMENT":
    case "EMERGENCY":
      return "/school/notices";
    default:
      return "/home";
  }
}
export type AppNotification = {
  id: number;
  type?: NotificationType | null;
  title?: string | null;
  body?: string | null;
  studentId?: number | null;
  read: boolean;
  createdAt?: string | null;
};
export type NotificationPreference = { type: NotificationType; email?: boolean | null; sms?: boolean | null; whatsapp?: boolean | null };
export type PreferencesResponse = { email?: string | null; phone?: string | null; preferences?: NotificationPreference[] | null };
export const UNREAD_POLL_MS = 60_000;

/* ── Messages ── */

export type Recipient = "OFFICE" | "TEACHER";
export const TOPICS = [
  { value: "GENERAL", label: "General" },
  { value: "FEES", label: "Fees" },
  { value: "HEALTH", label: "Health" },
  { value: "SUPPORT", label: "Support" },
  { value: "COMPLAINT", label: "Complaint" },
  { value: "SUGGESTION", label: "Suggestion" },
  { value: "PRAISE", label: "Praise" },
] as const;
export type Topic = (typeof TOPICS)[number]["value"];
/** These only go to the office. */
export const OFFICE_ONLY_TOPICS: Topic[] = ["COMPLAINT", "SUGGESTION", "PRAISE"];
export const topicLabel = (t: string | null | undefined) => TOPICS.find((x) => x.value === t)?.label ?? t ?? "—";

export type Conversation = {
  id: number;
  studentId?: number | null;
  studentName?: string | null;
  recipient?: Recipient | null;
  topic?: Topic | null;
  subject?: string | null;
  closed: boolean;
  unread: boolean;
  lastMessageAt?: string | null;
};
/** Newest first from the API. Reading them marks them as read. */
export type Message = { id: number; fromParent: boolean; senderName?: string | null; text?: string | null; sentAt?: string | null };

/* ── Helpers ── */

export function formatMoney(amount: number | null | undefined, currency?: string | null): string {
  const value = Number(amount ?? 0);
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "PKR", maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency ?? ""} ${value.toLocaleString()}`.trim();
  }
}

/** "PKR 5,000 · USD 20": one amount per currency, never added together. */
export function moneyByCurrency(map: Record<string, number> | null | undefined): string {
  const rows = Object.entries(map ?? {}).filter(([, v]) => Number(v) > 0);
  return rows.length ? rows.map(([c, v]) => formatMoney(v, c)).join(" · ") : "";
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return "—";
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function formatTime(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";
}

/** A stable colour per child, for the avatar circle. */
export function childColor(id: number): string {
  const colors = ["#FF6A3D", "#22A06B", "#1D7AFC", "#8F7EE7", "#E2B203", "#E774BB", "#2898BD"];
  return colors[Math.abs(id) % colors.length];
}
