/**
 * HR recruitment & onboarding on the KinderPilot API (modules 7.2 / 7.3).
 * Shapes follow the live Swagger spec (`/v3/api-docs`), which differs from the
 * pasted "Teacher & Staff Management" doc in places — e.g. the offer endpoint is
 * `POST /hr/recruitment/inquiries/{id}/offer` with no body, interviews are
 * `…/schedule-interview`, and document verify is `/hr/staff/{staffId}/documents/{docId}/verify`.
 */

export type HrPipelineStage =
  | "NEW_APPLICANT"
  | "CONTACTED"
  | "INTERVIEW_SCHEDULED"
  | "DEMO_ASSESSMENT"
  | "OFFER_EXTENDED"
  | "HIRED"
  | "WAITLIST"
  | "REJECTED";

export type ComplianceDocStatus = "PENDING" | "VERIFIED" | "REJECTED";

export type StaffStatus = "ONBOARDING" | "ACTIVE" | "PROBATION" | "SUSPENDED" | "TERMINATED" | "RESIGNED";

export type StaffShiftType = "MORNING" | "EVENING" | "FULL_DAY";

export type HrInterview = {
  id: number;
  inquiryId: number;
  interviewType: string;
  scheduledDate?: string | null;
  /** Spring LocalTime — serialised as "HH:mm:ss" */
  scheduledTime?: string | null;
  interviewerNames?: string | null;
  classroomId?: string | null;
  score?: number | null;
  feedbackNotes?: string | null;
  status?: string | null;
  createdAt?: string | null;
};

export type HrJobInquiry = {
  id: number;
  companyId?: string | null;
  branchId?: string | null;
  branchRefId?: number | null;
  branchName?: string | null;
  applicantName: string;
  email?: string | null;
  phone?: string | null;
  cnicOrPassport?: string | null;
  city?: string | null;
  address?: string | null;
  positionApplied?: string | null;
  highestQualification?: string | null;
  yearsOfExperience?: string | null;
  resumeUrl?: string | null;
  expectedSalary?: number | null;
  noticePeriodDays?: number | null;
  stage: HrPipelineStage;
  priorityBadge?: string | null;
  source?: string | null;
  notes?: string | null;
  hiredStaffId?: number | null;
  onboardingToken?: string | null;
  onboardingUrl?: string | null;
  interviews?: HrInterview[] | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type HrKanbanCard = {
  id: number;
  applicantName: string;
  positionApplied?: string | null;
  highestQualification?: string | null;
  yearsOfExperience?: string | null;
  priorityBadge?: string | null;
  daysInStage?: number | null;
  resumeUrl?: string | null;
  email?: string | null;
  phone?: string | null;
  branchId?: string | null;
  stage: HrPipelineStage;
};

export type HrKanbanBoard = {
  totalCandidates?: number;
  urgentOpenings?: number;
  substitutePoolCount?: number;
  newApplicants?: HrKanbanCard[];
  contacted?: HrKanbanCard[];
  interviewScheduled?: HrKanbanCard[];
  demoAssessment?: HrKanbanCard[];
  offerExtended?: HrKanbanCard[];
  hired?: HrKanbanCard[];
  waitlist?: HrKanbanCard[];
  rejected?: HrKanbanCard[];
};

export type ComplianceDoc = {
  id: number;
  staffMemberId?: number | null;
  inquiryId?: number | null;
  documentType: string;
  documentName?: string | null;
  documentUrl?: string | null;
  status: ComplianceDocStatus;
  rejectionReason?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  createdAt?: string | null;
};

export type HrStaffDetail = {
  id: number;
  companyId?: string | null;
  branchId?: string | null;
  branchRefId?: number | null;
  branchName?: string | null;
  classroomId?: string | null;
  biometricUserId?: string | null;
  /** Linked login (phase 5, `PUT /hr/staff/{id}/login`); read defensively */
  userId?: number | null;
  fullName: string;
  cnicOrPassport?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  designation?: string | null;
  shiftType?: StaffShiftType | null;
  isSubstitutePool?: boolean | null;
  bloodGroup?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  salary?: number | null;
  joiningDate?: string | null;
  probationEndDate?: string | null;
  status: StaffStatus;
  degreeVerificationStatus?: ComplianceDocStatus | null;
  documents?: ComplianceDoc[] | null;
  createdAt?: string | null;
};

export type StaffOnboardingData = {
  token: string;
  inquiryId?: number | null;
  staffMemberId?: number | null;
  applicantName?: string | null;
  email?: string | null;
  phone?: string | null;
  positionApplied?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  isCompleted?: boolean | null;
  uploadedDocuments?: ComplianceDoc[] | null;
};

export type StaffOnboardingSubmit = {
  fullName: string;
  cnicOrPassport: string;
  address?: string;
  bloodGroup?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bankName?: string;
  accountNumber?: string;
  iban?: string;
  esignatureAccepted: boolean;
};

export type CreateJobInquiryBody = {
  applicantName: string;
  email: string;
  phone: string;
  positionApplied: string;
  cnicOrPassport?: string;
  city?: string;
  address?: string;
  highestQualification?: string;
  yearsOfExperience?: string;
  resumeUrl?: string;
  expectedSalary?: number;
  noticePeriodDays?: number;
  source?: string;
  priorityBadge?: string;
  notes?: string;
  companyId?: string;
  branchId?: string;
  /** The vacancy this application is for (phase 5) */
  requisitionId?: number;
};

/** Board columns, left to right, with the kanban response field each one reads. */
export const HR_STAGES: {
  id: HrPipelineStage;
  label: string;
  column: keyof HrKanbanBoard;
  color: string;
}[] = [
  { id: "NEW_APPLICANT", label: "New Applicant", column: "newApplicants", color: "border-blue-400" },
  { id: "CONTACTED", label: "Contacted", column: "contacted", color: "border-sky-400" },
  { id: "INTERVIEW_SCHEDULED", label: "Interview Scheduled", column: "interviewScheduled", color: "border-purple-400" },
  { id: "DEMO_ASSESSMENT", label: "Demo / Assessment", column: "demoAssessment", color: "border-fuchsia-400" },
  { id: "OFFER_EXTENDED", label: "Offer Extended", column: "offerExtended", color: "border-orange-400" },
  { id: "HIRED", label: "Hired", column: "hired", color: "border-emerald-400" },
  { id: "WAITLIST", label: "Talent Pool", column: "waitlist", color: "border-amber-400" },
  { id: "REJECTED", label: "Rejected", column: "rejected", color: "border-red-400" },
];

export function stageLabel(stage: HrPipelineStage | string | null | undefined): string {
  return HR_STAGES.find((s) => s.id === stage)?.label ?? String(stage ?? "—").replace(/_/g, " ");
}

export function kanbanCards(board: HrKanbanBoard | undefined): HrKanbanCard[] {
  if (!board) return [];
  const seen = new Set<number>();
  const cards: HrKanbanCard[] = [];
  for (const s of HR_STAGES) {
    const list = board[s.column];
    if (!Array.isArray(list)) continue;
    for (const card of list) {
      if (seen.has(card.id)) continue;
      seen.add(card.id);
      // Trust the column the backend put it in over a missing / stale `stage` field.
      cards.push({ ...card, stage: card.stage ?? s.id });
    }
  }
  return cards;
}

/**
 * Backend `InterviewType` values. `CLASSROOM_DEMO` is the one the backend checks to move
 * a candidate to Demo / Assessment, so it is sent instead of `PEDAGOGICAL_DEMO`.
 */
export type InterviewType = "SCREENING" | "TECHNICAL" | "MANAGEMENT" | "PANEL" | "CLASSROOM_DEMO";

export const INTERVIEW_TYPES: { id: InterviewType; label: string }[] = [
  { id: "SCREENING", label: "Screening call" },
  { id: "TECHNICAL", label: "Subject / skills interview" },
  { id: "MANAGEMENT", label: "Management interview" },
  { id: "PANEL", label: "Panel interview" },
  { id: "CLASSROOM_DEMO", label: "Classroom demo lesson" },
];

export function interviewTypeLabel(type: string | null | undefined): string {
  return INTERVIEW_TYPES.find((t) => t.id === type)?.label ?? String(type ?? "Interview").replace(/_/g, " ");
}

/** "HH:mm" or "HH:mm:ss" → "HH:mm:ss" for Spring's LocalTime. */
export function toLocalTime(value: string): string {
  return value.length === 5 ? `${value}:00` : value;
}

/** LocalTime may come back as "HH:mm:ss" or (rarely) as an object — show "HH:mm". */
export function formatLocalTime(value: unknown): string {
  if (typeof value === "string") return value.slice(0, 5);
  if (value && typeof value === "object" && "hour" in value) {
    const t = value as { hour: number; minute?: number };
    return `${String(t.hour).padStart(2, "0")}:${String(t.minute ?? 0).padStart(2, "0")}`;
  }
  return "";
}

/** Compliance documents the onboarding portal asks for (upload `documentType` values). */
export const ONBOARDING_DOCUMENTS: { type: string; label: string; required: boolean }[] = [
  { type: "CNIC_FRONT", label: "CNIC — front", required: true },
  { type: "CNIC_BACK", label: "CNIC — back", required: true },
  { type: "DEGREE_TRANSCRIPT", label: "Degree / transcript", required: true },
  { type: "POLICE_CLEARANCE", label: "Police verification certificate", required: true },
  { type: "MEDICAL_FITNESS", label: "Medical fitness certificate", required: true },
];

export function documentLabel(type: string): string {
  return ONBOARDING_DOCUMENTS.find((d) => d.type === type)?.label ?? type.replace(/_/g, " ").toLowerCase();
}

/**
 * Link candidates open to complete onboarding. Built on this site's origin rather than
 * the backend's `onboardingUrl`, so the page resolves the school's tenant from the host.
 */
export function onboardingLink(token: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/staff-onboarding/${encodeURIComponent(token)}`;
}

export const ONBOARDING_TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;
