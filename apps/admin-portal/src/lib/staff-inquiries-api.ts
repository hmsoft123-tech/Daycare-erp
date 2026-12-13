import type { EducationRow, JobApplicationForm, StaffInquiryTag, StaffRole } from "@/types";
import type { ApiClient } from "@kinder-pilot/api-client";
import { COMPANY_ID } from "@/lib/enrollment-api";

/**
 * Helpers for the website employment form (`POST /public/forms/employment-application`),
 * which still files candidates as admissions inquiries — the HR API has no public apply
 * endpoint yet. The HR recruitment pipeline itself lives in `hr-recruitment-api.ts`.
 */

const ROLE_LABELS: Record<StaffRole, string> = {
  teacher: "Teacher",
  therapist: "Therapist",
  admin: "Admin",
  support: "Support",
  accountant: "Accountant",
  executive: "Executive",
};

const TAG_LABELS: Record<StaffInquiryTag, string> = {
  hot_lead: "Hot lead",
  referral: "Referral",
  walk_in: "Walk-in",
  online: "Online",
  campus_posting: "Campus posting",
  agency: "Agency",
};

export function roleLabel(role: StaffRole): string {
  return ROLE_LABELS[role];
}

export function roleFromPosition(position: string | null | undefined): StaffRole {
  const p = (position ?? "").toLowerCase();
  if (p.includes("teach") || p.includes("educator") || p.includes("assistant")) return "teacher";
  if (p.includes("therap") || p.includes("speech") || p.includes("occupational")) return "therapist";
  if (p.includes("account") || p.includes("finance")) return "accountant";
  if (p.includes("admin") || p.includes("front desk") || p.includes("reception")) return "admin";
  if (p.includes("principal") || p.includes("director") || p.includes("manager")) return "executive";
  return "support";
}

/** Body for `POST /public/forms/employment-application` (public form and HR's manual add). */
export function employmentApplicationBody(values: {
  name: string;
  email: string;
  phone: string;
  position: string;
  branchId?: string;
  experienceYears?: number;
  qualification?: string;
  tag?: StaffInquiryTag;
  notes?: string;
}) {
  // The backend joins note fields with " | " — keep pipes out of free text so they parse back.
  const extra = [
    values.tag && `Source: ${TAG_LABELS[values.tag]}`,
    values.notes?.replace(/\|/g, "/").trim(),
  ]
    .filter(Boolean)
    .join(" | ");
  return {
    companyId: COMPANY_ID,
    branchId: values.branchId || undefined,
    applicantName: values.name,
    email: values.email,
    phone: values.phone,
    positionApplied: values.position,
    highestQualification: values.qualification?.trim() || undefined,
    yearsOfExperience:
      values.experienceYears !== undefined ? String(values.experienceYears) : undefined,
    resumeUrlOrNotes: extra || undefined,
  };
}

const EDUCATION_RANK: { level: EducationRow["level"]; label: string }[] = [
  { level: "masters", label: "Masters" },
  { level: "bachelors", label: "Bachelors" },
  { level: "diploma", label: "Diploma" },
  { level: "hsc", label: "HSC / Intermediate" },
  { level: "ssc", label: "SSC / Matric" },
];

/** Highest completed education and total years from "2019 - 2023" style work rows. */
export function summarizeJobApplication(app: JobApplicationForm): {
  qualification?: string;
  experienceYears?: number;
} {
  const filled = app.education.filter((e) => e.institute.trim());
  const top = EDUCATION_RANK.find((r) => filled.some((e) => e.level === r.level));
  const row = top && filled.find((e) => e.level === top.level);
  const qualification = top
    ? [top.label, row?.subject.trim()].filter(Boolean).join(" — ")
    : undefined;

  const thisYear = new Date().getFullYear();
  let years = 0;
  let any = false;
  for (const w of app.workExperience) {
    if (!w.company.trim()) continue;
    any = true;
    const found = (w.joiningLeaving.match(/(19|20)\d{2}/g) ?? []).map(Number);
    if (found.length) {
      const ongoing = found.length === 1 || /present|current|till|now/i.test(w.joiningLeaving);
      const end = ongoing ? thisYear : found[found.length - 1];
      years += Math.max(0, end - found[0]);
    }
  }
  return { qualification, experienceYears: any ? years : undefined };
}

type JobApplicationValues = Parameters<typeof employmentApplicationBody>[0];

/**
 * Sends a website job application to the HR recruitment board: the careers widget when
 * the link carries the school's key, otherwise `POST /public/forms/teacher-application`.
 * If the HR service fails (5xx), it is filed through the older admissions form instead, so
 * the applicant is not lost.
 */
export async function submitJobApplication(
  publicApi: ApiClient,
  values: JobApplicationValues,
  widgetKey?: string | null
): Promise<void> {
  const common = {
    applicantName: values.name,
    email: values.email,
    phone: values.phone,
    positionApplied: values.position,
    highestQualification: values.qualification?.trim() || undefined,
    notes: values.notes?.trim() || undefined,
  };
  const years =
    values.experienceYears != null && Number.isFinite(values.experienceYears) ? Math.round(values.experienceYears) : undefined;
  try {
    if (widgetKey) {
      // Never send `website`: it is the backend's spam trap, and a filled one is dropped silently.
      await publicApi.post(`/widget/${widgetKey}/careers/inquiries`, {
        ...common,
        branchCode: values.branchId || undefined,
        yearsOfExperience: years,
      });
    } else {
      await publicApi.post("/forms/teacher-application", {
        ...common,
        branchId: values.branchId || undefined,
        yearsOfExperience: years != null ? `${years} years` : undefined,
      });
    }
  } catch (e) {
    if (((e as { status?: number }).status ?? 0) < 500) throw e;
    await publicApi.post("/forms/employment-application", employmentApplicationBody(values));
  }
}
