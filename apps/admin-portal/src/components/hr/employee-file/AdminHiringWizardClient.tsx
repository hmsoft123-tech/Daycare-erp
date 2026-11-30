"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { StaffApplicationWizard } from "@/components/hr/employee-file/StaffApplicationWizard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { publicApi, useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { roleLabel, summarizeJobApplication } from "@/lib/staff-inquiries-api";
import {
  onboardingLink,
  type CreateJobInquiryBody,
  type HrJobInquiry,
  type HrStaffDetail,
  type StaffOnboardingSubmit,
} from "@/lib/hr-recruitment-api";
import { useHrInvalidate } from "@/lib/hr-lists";
import { useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";

type Hired = { staffId: number | null; inquiryId: number; name: string; token: string };

/**
 * Admin-only hiring wizard (walk-in / campus hires). There is no direct "create staff"
 * endpoint, so it runs the same path as a remote hire in one go:
 * `POST /hr/recruitment/inquiries` → `POST …/{id}/offer` (onboarding token) →
 * `POST /public/staff-onboarding/{token}/submit` with the details and e-signature →
 * reference checks on the new staff record. Compliance documents are then uploaded on
 * the onboarding link and verified by HR, which turns the record ACTIVE.
 */
export function AdminHiringWizardClient() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches, isLoading } = useBranches();
  const invalidate = useHrInvalidate();
  const [hired, setHired] = useState<Hired | null>(null);
  const [copied, setCopied] = useState(false);

  if (hired) {
    const link = onboardingLink(hired.token);
    return (
      <div className="mx-auto max-w-xl rounded-2xl bg-surface p-8 text-center shadow-card">
        <h2 className="font-heading text-xl font-bold text-heading">{hired.name} is on file</h2>
        <p className="mt-2 text-sm text-muted">
          The staff record is in <span className="font-semibold">Onboarding</span>. Upload the CNIC, degree,
          police verification and medical certificate on the onboarding link (with the new hire, or send it to
          them), then verify each one. The record turns Active once all are verified.
        </p>
        <div className="mt-5 flex gap-2 text-left">
          <Input readOnly value={link} onFocus={(e) => e.target.select()} className="font-mono text-xs" />
          <Button
            type="button"
            variant="outline"
            aria-label="Copy link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch {
                toast.error("Could not copy — select the link and copy it manually");
              }
            }}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <a href={link} target="_blank" rel="noopener noreferrer">Upload documents now</a>
          </Button>
          {hired.staffId != null && (
            <Button asChild variant="outline">
              <Link href={`/hr/staff/${hired.staffId}`}>Open staff profile</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href={`/hr/inquiries/${hired.inquiryId}`}>Verify documents</Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setHired(null);
              setCopied(false);
            }}
          >
            Hire another
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading branches…
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 rounded-2xl border border-brand-100 bg-brand-50/50 px-4 py-3 text-sm text-brand-900">
        <p className="font-semibold">Manual hiring in admin</p>
        <p className="mt-1 text-xs text-brand-800/90">
          For walk-in or campus hires completed in person. Saving creates the candidate, extends the offer and
          submits their onboarding details in one step. For remote candidates use Staff Inquiries → Offer Extended
          and send them the onboarding link instead.
        </p>
      </div>

      <StaffApplicationWizard
        mode="admin"
        branchOptions={branches.map((b) => ({ id: b.code, name: b.name }))}
        onAdminComplete={async ({ values, signature, jobApplication }) => {
          const role = values.role ?? "teacher";
          const summary = summarizeJobApplication(jobApplication);
          const position = jobApplication.designation || roleLabel(role);
          const notes = [
            "Hired in admin Hiring Wizard",
            values.joiningDate && `Joining ${values.joiningDate}`,
            values.offeredSalary != null && `Offered salary ${values.offeredSalary}`,
            values.employmentType && `Employment ${values.employmentType.replace("_", " ")}`,
            values.probationMonths && `Probation ${values.probationMonths} months`,
          ]
            .filter(Boolean)
            .join(" · ");

          const body: CreateJobInquiryBody = {
            applicantName: values.name,
            email: values.email,
            phone: values.phone,
            positionApplied: position,
            cnicOrPassport: jobApplication.cnic || undefined,
            address: jobApplication.homeAddress || undefined,
            highestQualification: summary.qualification,
            yearsOfExperience: summary.experienceYears != null ? `${summary.experienceYears} years` : undefined,
            expectedSalary: values.offeredSalary,
            source: "WALK_IN",
            notes,
            companyId: tenantId || undefined,
            branchId: values.branchId || undefined,
          };

          // Errors thrown here keep the wizard open with what was typed.
          let inquiry: HrJobInquiry;
          try {
            inquiry = await api.post<HrJobInquiry>("/hr/recruitment/inquiries", body);
          } catch (e) {
            throw new Error(apiErrorMessage(e, "Could not save the candidate."));
          }

          let token: string | null | undefined;
          try {
            token = (
              await api.post<HrJobInquiry>(`/hr/recruitment/inquiries/${inquiry.id}/offer`, {
                offeredSalary: values.offeredSalary,
                joiningDate: values.joiningDate || undefined,
                probationPeriodMonths: values.probationMonths,
                offerNotes: values.employmentType ? `Employment: ${values.employmentType.replace("_", " ")}` : undefined,
              })
            ).onboardingToken;
          } catch (e) {
            void queryClient.invalidateQueries({ queryKey: ["hr-recruitment", tenantId] });
            throw new Error(
              `${apiErrorMessage(e, "Could not extend the offer.")} The candidate was saved — finish from Staff Inquiries.`
            );
          }
          if (!token) {
            throw new Error("The API returned no onboarding token. The candidate was saved — finish from Staff Inquiries.");
          }

          const submit: StaffOnboardingSubmit = {
            fullName: jobApplication.fullName || values.name,
            cnicOrPassport: jobApplication.cnic,
            address: jobApplication.homeAddress || undefined,
            esignatureAccepted: !!signature,
          };
          let staff: HrStaffDetail | null = null;
          try {
            staff = await publicApi.post<HrStaffDetail>(`/staff-onboarding/${encodeURIComponent(token)}/submit`, submit);
          } catch (e) {
            toast.error(
              apiErrorMessage(e, "Offer extended, but the onboarding details were not saved — complete them on the onboarding link.")
            );
          }

          // Referees from the application form → reference checks on the staff record.
          if (staff?.id != null) {
            for (const ref of [jobApplication.reference1, jobApplication.reference2]) {
              if (!ref?.name.trim()) continue;
              try {
                await api.post(
                  `/hr/operations/staff/${staff.id}/reference-checks`,
                  {
                    refereeName: ref.name.trim(),
                    refereeDesignation: [ref.relation, ref.occupation].filter(Boolean).join(" · ") || undefined,
                    refereePhone: ref.contact || undefined,
                    notes: [ref.cnic && `CNIC ${ref.cnic}`, ref.duration && `Known for ${ref.duration}`].filter(Boolean).join(" · ") || undefined,
                  }
                );
              } catch {
                /* optional — references can be added on the profile */
              }
            }
          }

          void queryClient.invalidateQueries({ queryKey: ["hr-recruitment", tenantId] });
          invalidate();
          setHired({ staffId: staff?.id ?? null, inquiryId: inquiry.id, name: values.name, token });
          toast.success(`${values.name} saved — upload their documents to finish onboarding`);
        }}
      />
    </>
  );
}
