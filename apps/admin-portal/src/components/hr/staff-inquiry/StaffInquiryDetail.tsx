"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Link2, Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScheduleInterviewModal } from "@/components/hr/staff-inquiry/ScheduleInterviewModal";
import { HiringChecklist, InterviewPanel } from "@/components/hr/people/HiringPanels";
import { OfferLinkModal } from "@/components/hr/staff-inquiry/OfferLinkModal";
import { ComplianceDocumentRow as DocumentRow } from "@/components/hr/staff/ComplianceDocumentRow";
import { useAccess } from "@/components/security/Can";
import { publicApi, useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  formatLocalTime,
  interviewTypeLabel,
  ONBOARDING_DOCUMENTS,
  stageLabel,
  type ComplianceDoc,
  type ComplianceDocStatus,
  type HrInterview,
  type HrJobInquiry,
  type HrStaffDetail,
  type StaffOnboardingData,
} from "@/lib/hr-recruitment-api";
import { branchLabel, useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatCurrency, formatDate } from "@/lib/utils";

const INTERVIEW_STATUSES = ["COMPLETED", "PASSED", "FAILED", "NO_SHOW"];


function Field({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium text-heading">{value || "—"}</dd>
    </div>
  );
}

function ScoreForm({ interview, onSave }: { interview: HrInterview; onSave: (score: number, notes: string, status: string) => Promise<void> }) {
  const [score, setScore] = useState(interview.score != null ? String(interview.score) : "");
  const [notes, setNotes] = useState(interview.feedbackNotes ?? "");
  const [status, setStatus] = useState(interview.status && INTERVIEW_STATUSES.includes(interview.status) ? interview.status : "COMPLETED");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    const n = Number(score);
    if (!score || Number.isNaN(n) || n < 0 || n > 100) {
      setError("Score must be 0–100");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await onSave(Math.round(n), notes.trim(), status);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 space-y-3 rounded-xl bg-bg p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`score-${interview.id}`}>Score (0–100)</Label>
          <Input id={`score-${interview.id}`} type="number" min={0} max={100} className="mt-1" value={score} onChange={(e) => setScore(e.target.value)} />
          {error && <p className="mt-1 text-xs text-danger">{error}</p>}
        </div>
        <div>
          <Label>Result</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              {INTERVIEW_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{s.replace(/_/g, " ").toLowerCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor={`fb-${interview.id}`}>Feedback</Label>
        <Textarea id={`fb-${interview.id}`} className="mt-1" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <Button type="button" size="sm" onClick={() => void save()} disabled={saving}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Star className="h-4 w-4" />}
        Save score
      </Button>
    </div>
  );
}

/** Candidate detail from `GET /hr/recruitment/inquiries/{id}` (modules 7.2 / 7.3). */
export function StaffInquiryDetail({ id }: { id: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches } = useBranches();
  const access = useAccess();
  const canManage = access("hr.recruitmentWrite");
  const canOffer = access("hr.offer");
  const canVerify = access("hr.staffEdit");
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);

  const inquiryKey = ["hr-inquiry", tenantId, id] as const;
  const { data: inquiry, isPending, isError, error, refetch } = useQuery({
    queryKey: inquiryKey,
    queryFn: () => api.get<HrJobInquiry>(`/hr/recruitment/inquiries/${encodeURIComponent(id)}`),
  });

  const token = inquiry?.onboardingToken ?? null;
  const onboarding = useQuery({
    queryKey: ["hr-onboarding", tenantId, token],
    queryFn: () => publicApi.get<StaffOnboardingData>(`/staff-onboarding/${encodeURIComponent(token ?? "")}`),
    enabled: !!token,
    retry: false,
  });

  const staffId = inquiry?.hiredStaffId ?? onboarding.data?.staffMemberId ?? null;
  const staff = useQuery({
    queryKey: ["hr-staff", tenantId, staffId],
    queryFn: () => api.get<HrStaffDetail>(`/hr/staff/${staffId}`),
    enabled: staffId != null,
    retry: false,
  });

  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: ["hr-inquiry", tenantId, id] });
    void queryClient.invalidateQueries({ queryKey: ["hr-onboarding", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["hr-staff", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["hr-recruitment", tenantId] });
  };

  const back = (
    <Button asChild variant="outline">
      <Link href="/hr/inquiries">← Back to pipeline</Link>
    </Button>
  );

  if (isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading candidate…
      </div>
    );
  }

  if (isError || !inquiry) {
    return (
      <div className="rounded-2xl bg-surface p-8 text-center shadow-card">
        <p className="text-sm font-medium text-danger">{apiErrorMessage(error, "Could not load this candidate.")}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
          {back}
        </div>
      </div>
    );
  }

  const interviews = [...(inquiry.interviews ?? [])].sort((a, b) =>
    `${b.scheduledDate ?? ""}${b.id}`.localeCompare(`${a.scheduledDate ?? ""}${a.id}`)
  );
  const documents = staff.data?.documents ?? onboarding.data?.uploadedDocuments ?? [];
  const uploadedTypes = new Set(documents.map((d) => d.documentType));
  const missing = token ? ONBOARDING_DOCUMENTS.filter((d) => d.required && !uploadedTypes.has(d.type)) : [];
  const closed = inquiry.stage === "HIRED" || inquiry.stage === "REJECTED";

  const verify = async (doc: ComplianceDoc, status: ComplianceDocStatus, rejectionReason?: string) => {
    const owner = doc.staffMemberId ?? staffId;
    if (owner == null) {
      toast.error("This document is not linked to a staff record yet.");
      return;
    }
    try {
      await api.put(`/hr/staff/${owner}/documents/${doc.id}/verify`, { status, rejectionReason });
      toast.success(status === "VERIFIED" ? "Document verified" : "Document rejected");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not update the document."));
    } finally {
      reload();
    }
  };

  return (
    <>
      <PageHeader title={inquiry.applicantName} subtitle={`Candidate · ${inquiry.positionApplied || "Staff role"}`}>
        {canManage && !closed && (
          <>
            <Button type="button" variant="outline" onClick={() => setInterviewOpen(true)}>
              <CalendarClock className="h-4 w-4" />
              Schedule interview
            </Button>
            {canOffer && (
              <Button type="button" onClick={() => setOfferOpen(true)}>
                <Link2 className="h-4 w-4" />
                {token ? "Onboarding link" : "Extend offer"}
              </Button>
            )}
          </>
        )}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{stageLabel(inquiry.stage)}</Badge>
              {inquiry.priorityBadge && <Badge variant="secondary">{inquiry.priorityBadge}</Badge>}
              {inquiry.source && <span className="text-xs text-muted">via {inquiry.source.replace(/_/g, " ").toLowerCase()}</span>}
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <Field label="Email" value={inquiry.email} />
              <Field label="Phone" value={inquiry.phone} />
              <Field label="CNIC / passport" value={inquiry.cnicOrPassport} />
              <Field label="Branch" value={inquiry.branchName || branchLabel(branches, inquiry.branchId)} />
              <Field label="Qualification" value={inquiry.highestQualification} />
              <Field label="Experience" value={inquiry.yearsOfExperience} />
              <Field label="Expected salary" value={inquiry.expectedSalary != null ? `${formatCurrency(inquiry.expectedSalary)} / mo` : null} />
              <Field label="Notice period" value={inquiry.noticePeriodDays != null ? `${inquiry.noticePeriodDays} days` : null} />
              <Field label="City" value={inquiry.city} />
              <Field label="Applied" value={inquiry.createdAt ? formatDate(inquiry.createdAt) : null} />
              <Field label="Address" value={inquiry.address} wide />
              <Field
                label="CV"
                wide
                value={
                  inquiry.resumeUrl ? (
                    <a href={inquiry.resumeUrl} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">
                      Open CV
                    </a>
                  ) : null
                }
              />
              <Field label="Notes" value={inquiry.notes} wide />
            </dl>
            {back}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardContent className="p-6">
              <h2 className="font-heading text-base font-bold text-heading">Interviews &amp; demos</h2>
              {interviews.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No interview scheduled yet.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {interviews.map((iv) => (
                    <li key={iv.id} className="rounded-xl border border-border p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-heading">{interviewTypeLabel(iv.interviewType)}</p>
                        <div className="flex items-center gap-2">
                          {iv.score != null && <Badge variant="secondary">Score {iv.score}</Badge>}
                          {iv.status && <span className="text-xs capitalize text-muted">{iv.status.replace(/_/g, " ").toLowerCase()}</span>}
                        </div>
                      </div>
                      <p className="text-xs text-muted">
                        {iv.scheduledDate ? formatDate(iv.scheduledDate) : "Date not set"}
                        {iv.scheduledTime ? ` · ${formatLocalTime(iv.scheduledTime)}` : ""}
                        {iv.classroomId ? ` · ${iv.classroomId}` : ""}
                      </p>
                      {iv.interviewerNames && <p className="mt-1 text-xs text-heading">Panel: {iv.interviewerNames}</p>}
                      {iv.feedbackNotes && <p className="mt-1 text-xs text-muted">“{iv.feedbackNotes}”</p>}
                      {canManage && (
                        <ScoreForm
                          interview={iv}
                          onSave={async (score, feedbackNotes, status) => {
                            try {
                              await api.put(`/hr/recruitment/inquiries/${inquiry.id}/interviews/${iv.id}/score`, {
                                score,
                                feedbackNotes: feedbackNotes || undefined,
                                status,
                              });
                              toast.success("Score saved");
                            } catch (e) {
                              toast.error(apiErrorMessage(e, "Could not save the score."));
                            } finally {
                              reload();
                            }
                          }}
                        />
                      )}
                      <InterviewPanel interviewId={iv.id} branchId={inquiry.branchId} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {access("hr.recruitmentManage") && (
            <Card>
              <CardContent className="p-6">
                <HiringChecklist inquiryId={inquiry.id} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-base font-bold text-heading">Onboarding documents</h2>
                {onboarding.data?.isCompleted && <Badge variant="secondary">Candidate submitted</Badge>}
                {staff.data && <Badge variant="secondary">Staff status: {staff.data.status.toLowerCase()}</Badge>}
              </div>
              {!token ? (
                <p className="mt-2 text-sm text-muted">Documents are collected after an offer is extended.</p>
              ) : onboarding.isPending || (staffId != null && staff.isPending) ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading documents…
                </p>
              ) : (
                <>
                  {onboarding.isError && !staff.data && (
                    <p className="mt-2 text-sm text-danger">
                      {apiErrorMessage(onboarding.error, "Could not load the onboarding record (the link may have expired).")}
                    </p>
                  )}
                  {documents.length === 0 && !onboarding.isError && (
                    <p className="mt-2 text-sm text-muted">The candidate has not uploaded anything yet.</p>
                  )}
                  {documents.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {documents.map((doc) => (
                        <DocumentRow
                          key={doc.id}
                          doc={doc}
                          canVerify={canVerify}
                          onVerify={(status, reason) => verify(doc, status, reason)}
                        />
                      ))}
                    </ul>
                  )}
                  {missing.length > 0 && (
                    <p className="mt-3 text-xs text-muted">
                      Still missing: {missing.map((d) => d.label).join(", ")}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ScheduleInterviewModal
        open={interviewOpen}
        candidateName={inquiry.applicantName}
        onCancel={() => setInterviewOpen(false)}
        onConfirm={async (body) => {
          try {
            await api.post(`/hr/recruitment/inquiries/${inquiry.id}/schedule-interview`, body);
            toast.success("Interview scheduled");
            setInterviewOpen(false);
          } catch (e) {
            toast.error(apiErrorMessage(e, "Could not schedule the interview."));
          } finally {
            reload();
          }
        }}
      />

      <OfferLinkModal
        open={offerOpen}
        candidateName={inquiry.applicantName}
        existingToken={token}
        onCancel={() => {
          setOfferOpen(false);
          reload();
        }}
        suggestedSalary={inquiry.expectedSalary}
        onExtend={async (terms) => {
          try {
            const res = await api.post<HrJobInquiry>(`/hr/recruitment/inquiries/${inquiry.id}/offer`, terms);
            if (!res.onboardingToken) {
              toast.error("Offer saved, but the API returned no onboarding token.");
              return null;
            }
            toast.success("Offer extended — onboarding link ready");
            return res.onboardingToken;
          } catch (e) {
            toast.error(apiErrorMessage(e, "Could not extend the offer."));
            return null;
          }
        }}
      />
    </>
  );
}
