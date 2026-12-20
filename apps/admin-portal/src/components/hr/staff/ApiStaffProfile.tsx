"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fingerprint, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAccess } from "@/components/security/Can";
import { ComplianceDocumentRow } from "@/components/hr/staff/ComplianceDocumentRow";
import { LeaveList, OvertimeList } from "@/components/hr/staff/LeaveList";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { EditStaffModal } from "@/components/hr/staff/EditStaffModal";
import { useHrRecord } from "@/components/hr/staff/use-hr-record";
import { ConductPanel, ExitPanel, StaffDocumentsBar, TherapyPanel } from "@/components/hr/staff/StaffGovernancePanels";
import {
  StaffAppraisalsPanel,
  StaffHealthPanel,
  StaffLeaveBalancePanel,
  StaffLoginLink,
  StaffPayPanel,
  StaffSignedPoliciesPanel,
} from "@/components/hr/people/StaffPeoplePanels";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { useLeaveTypes } from "@/lib/hooks/use-leave-types";
import { ONBOARDING_DOCUMENTS, type ComplianceDocStatus } from "@/lib/hr-recruitment-api";
import {
  isExpired,
  SHIFT_LABEL,
  STAFF_POLICIES,
  STAFF_STATUS_LABEL,
  STAFF_STATUS_VARIANT,
  type HrStaffDetail,
} from "@/lib/hr-staff-api";
import { hrUrl, useHrList, type HrListKind } from "@/lib/hr-lists";
import { branchLabel, useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatCurrency, formatDate, getInitials } from "@/lib/utils";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-heading">{value || "—"}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <h2 className="font-heading text-base font-bold text-heading">{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}

const SHIFT_OPTIONS = Object.entries(SHIFT_LABEL).map(([id, label]) => ({ id, label }));

/** Staff profile on `GET /hr/staff/{id}` with the `/hr/operations/**` writes (modules 7.1 / 7.4). */
export function ApiStaffProfile({ id }: { id: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches } = useBranches();
  const access = useAccess();
  const canEdit = access("hr.staffEdit");
  /** Leave, shifts, training, conduct, exit and PDFs — a narrower role list than the profile itself */
  const canManage = access("hr.operations");
  /** Phase 5: pay set-up, health, appraisals, balances and the login link need HR_MANAGE */
  const canPeople = access("hr.people");
  const canPay = access("hr.payroll");
  const save = useHrRecord();
  const [editOpen, setEditOpen] = useState(false);
  const [biometric, setBiometric] = useState("");
  const [savingBio, setSavingBio] = useState(false);

  const queryKey = ["hr-staff", tenantId, Number(id)];
  const { data: m, isPending, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<HrStaffDetail>(`/hr/staff/${encodeURIComponent(id)}`),
  });

  const leaveTypes = useLeaveTypes(m?.branchId);
  const staffId = Number(id);
  const base = `/hr/operations/staff/${staffId}`;
  // Shifts cannot be filtered by staff on the API, so this person's rows are picked out here.
  const mine = {
    leave: useHrList("leave", hrUrl("/hr/operations/leaves", { staffMemberId: staffId }), { enabled: canManage }).entries,
    overtime: useHrList("overtime", hrUrl("/hr/operations/overtime", { staffMemberId: staffId }), { enabled: canManage }).entries,
    shift: useHrList("shift", hrUrl("/hr/operations/shifts", { branchId: m?.branchId }), { staffId, enabled: !!m && canManage }).entries,
    qualification: useHrList("qualification", `${base}/qualifications`, { enabled: canManage }).entries,
    training: useHrList("training", `${base}/training`, { enabled: canManage }).entries,
    reference: useHrList("reference", `${base}/reference-checks`, { enabled: canManage }).entries,
    policy: useHrList("policy", `${base}/policy-acknowledgements`, { enabled: canManage }).entries,
  };

  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: ["hr-staff", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["hr-staff-list", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["hr-staff-summary", tenantId] });
  };

  /** POSTs one operation record; the lists reload from the API afterwards. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const record = async (_kind: HrListKind, path: string, body: unknown, success: string): Promise<boolean> =>
    !!(await save(path, body, success));

  if (isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading staff profile…
      </div>
    );
  }

  if (isError || !m) {
    return (
      <div className="rounded-2xl bg-surface p-8 text-center shadow-card">
        <p className="text-sm font-medium text-danger">{apiErrorMessage(error, "Could not load this staff member.")}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          <Button asChild variant="outline"><Link href="/hr/staff">← Back to directory</Link></Button>
        </div>
      </div>
    );
  }

  const docs = m.documents ?? [];
  const missingDocs = ONBOARDING_DOCUMENTS.filter((d) => d.required && !docs.some((x) => x.documentType === d.type && x.status !== "REJECTED"));
  const signed = new Set(mine.policy.map((p) => p.record.policyName));

  const verify = async (docId: number, status: ComplianceDocStatus, rejectionReason?: string) => {
    try {
      await api.put(`/hr/staff/${m.id}/documents/${docId}/verify`, { status, rejectionReason });
      toast.success(status === "VERIFIED" ? "Document verified" : "Document rejected");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not update the document."));
    } finally {
      reload();
    }
  };

  const saveBiometric = async () => {
    const v = biometric.trim();
    if (!v) return;
    setSavingBio(true);
    try {
      await api.put(`/hr/operations/staff/${m.id}/biometric-id?biometricUserId=${encodeURIComponent(v)}`);
      toast.success("Biometric ID mapped");
      setBiometric("");
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the biometric ID."));
    } finally {
      setSavingBio(false);
    }
  };

  return (
    <>
      <PageHeader title={m.fullName} subtitle={m.designation || "Staff member"} />

      <Card className="mb-6">
        <CardContent className="flex flex-col gap-6 p-6 sm:flex-row">
          <Avatar className="h-20 w-20">
            <AvatarFallback className="text-xl">{getInitials(m.fullName || "?")}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant={STAFF_STATUS_VARIANT[m.status] ?? "secondary"}>{STAFF_STATUS_LABEL[m.status] ?? m.status}</Badge>
              {m.shiftType && <Badge variant="info">{SHIFT_LABEL[m.shiftType] ?? m.shiftType} shift</Badge>}
              {m.isSubstitutePool && <Badge variant="secondary">Substitute pool</Badge>}
              {m.degreeVerificationStatus && (
                <Badge variant={m.degreeVerificationStatus === "VERIFIED" ? "success" : m.degreeVerificationStatus === "REJECTED" ? "danger" : "warning"}>
                  Degree {m.degreeVerificationStatus.toLowerCase()}
                </Badge>
              )}
            </div>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Field label="Staff ID" value={String(m.id)} />
              <Field label="Branch" value={m.branchName || branchLabel(branches, m.branchId)} />
              <Field label="Classroom" value={m.classroomId} />
              <Field label="Joined" value={m.joiningDate ? formatDate(m.joiningDate) : null} />
              <Field label="Probation ends" value={m.probationEndDate ? formatDate(m.probationEndDate) : null} />
              <Field label="Salary" value={m.salary != null ? `${formatCurrency(m.salary)} / mo` : null} />
              <Field label="Phone" value={m.phone} />
              <Field label="Email" value={m.email} />
              <Field label="Biometric ID" value={m.biometricUserId} />
            </dl>
            {canManage && <StaffDocumentsBar m={m} />}
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <Button type="button" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-4 w-4" />
                  Edit employment details
                </Button>
              )}
              <Button variant="outline" asChild>
                <Link href="/hr/staff">← Back to directory</Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <EditStaffModal open={editOpen} staff={m} onClose={() => setEditOpen(false)} onSaved={reload} />

      <Tabs defaultValue="details">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="documents">Documents{missingDocs.length ? ` (${missingDocs.length} missing)` : ""}</TabsTrigger>
          {canManage && (
            <>
              <TabsTrigger value="leave">Leave &amp; overtime</TabsTrigger>
              <TabsTrigger value="shifts">Shifts</TabsTrigger>
              <TabsTrigger value="qualifications">Qualifications &amp; training</TabsTrigger>
              <TabsTrigger value="references">References &amp; policies</TabsTrigger>
              <TabsTrigger value="health">Health</TabsTrigger>
              <TabsTrigger value="therapy">Therapy</TabsTrigger>
              <TabsTrigger value="conduct">Conduct</TabsTrigger>
              <TabsTrigger value="exit">Exit</TabsTrigger>
            </>
          )}
          {(canPay || canPeople) && <TabsTrigger value="pay">Pay</TabsTrigger>}
          {canPeople && <TabsTrigger value="appraisals">Appraisals</TabsTrigger>}
        </TabsList>

        <TabsContent value="pay" className="mt-4">
          <StaffPayPanel m={m} />
        </TabsContent>
        <TabsContent value="appraisals" className="mt-4">
          <StaffAppraisalsPanel m={m} />
        </TabsContent>
        <TabsContent value="health" className="mt-4">
          <StaffHealthPanel m={m} />
        </TabsContent>
        <TabsContent value="therapy" className="mt-4">
          <TherapyPanel m={m} />
        </TabsContent>
        <TabsContent value="conduct" className="mt-4">
          <ConductPanel m={m} />
        </TabsContent>
        <TabsContent value="exit" className="mt-4">
          <ExitPanel m={m} />
        </TabsContent>

        <TabsContent value="details" className="mt-4 space-y-4">
          <Section title="Personal & bank">
            <dl className="grid gap-3 sm:grid-cols-3">
              <Field label="CNIC / passport" value={m.cnicOrPassport} />
              <Field label="Blood group" value={m.bloodGroup} />
              <Field label="Address" value={m.address} />
              <Field label="Emergency contact" value={m.emergencyContactName} />
              <Field label="Emergency phone" value={m.emergencyContactPhone} />
              <Field label="Bank" value={m.bankName} />
              <Field label="Account number" value={m.accountNumber} />
              <Field label="IBAN" value={m.iban} />
              <Field label="Record created" value={m.createdAt ? formatDate(m.createdAt) : null} />
            </dl>
          </Section>
          {canPeople && (
            <Section title="Login account">
              <StaffLoginLink m={m} />
            </Section>
          )}
          {canManage && (
            <Section title="Biometric attendance">
              <p className="text-sm text-muted">
                Map this person to their user ID on the attendance device so synced check-ins land on their record.
              </p>
              <div className="flex flex-wrap gap-2">
                <Input
                  className="max-w-xs"
                  placeholder={m.biometricUserId || "e.g. BIO-10023"}
                  value={biometric}
                  onChange={(e) => setBiometric(e.target.value)}
                />
                <Button type="button" onClick={() => void saveBiometric()} disabled={savingBio || !biometric.trim()}>
                  {savingBio ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />}
                  {m.biometricUserId ? "Change ID" : "Map ID"}
                </Button>
              </div>
            </Section>
          )}
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <Section title="Compliance documents">
            {docs.length === 0 ? (
              <p className="text-sm text-muted">No documents uploaded yet.</p>
            ) : (
              <ul className="space-y-2">
                {docs.map((d) => (
                  <ComplianceDocumentRow key={d.id} doc={d} canVerify={canEdit} onVerify={(s, r) => verify(d.id, s, r)} />
                ))}
              </ul>
            )}
            {missingDocs.length > 0 && (
              <p className="text-xs text-muted">Missing: {missingDocs.map((d) => d.label).join(", ")}</p>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="leave" className="mt-4 space-y-4">
          {canPeople && <StaffLeaveBalancePanel m={m} />}
          <Section title="Leave requests">
            {canManage && (
              <OpsForm
                key={leaveTypes.options.map((o) => o.id).join()}
                submitLabel="Apply for leave"
                fields={[
                  { name: "leaveType", label: "Leave type", type: "select", options: leaveTypes.options, required: true, defaultValue: leaveTypes.options[0]?.id ?? "" },
                  { name: "reason", label: "Reason", placeholder: "e.g. Family emergency" },
                  { name: "startDate", label: "From", type: "date", required: true },
                  { name: "endDate", label: "To", type: "date", required: true },
                ]}
                validate={(v) => (v.startDate && v.endDate && v.endDate < v.startDate ? { endDate: "Must be on or after the start date" } : {})}
                onSubmit={(v) =>
                  record("leave", `/hr/operations/staff/${m.id}/leave-requests`, {
                    leaveType: v.leaveType,
                    startDate: v.startDate,
                    endDate: v.endDate,
                    reason: v.reason || undefined,
                  }, "Leave request submitted")
                }
              />
            )}
            <LeaveList entries={mine.leave} canDecide={canManage} />
          </Section>
          <Section title="Overtime pre-approval">
            {canManage && (
              <OpsForm
                submitLabel="Request overtime"
                fields={[
                  { name: "overtimeDate", label: "Date", type: "date", required: true },
                  { name: "hoursRequested", label: "Hours", type: "number", required: true, min: 0.5, step: "0.5" },
                  { name: "reason", label: "Reason", type: "textarea" },
                ]}
                validate={(v) => (Number(v.hoursRequested) <= 0 ? { hoursRequested: "Must be more than 0" } : {})}
                onSubmit={(v) =>
                  record("overtime", `/hr/operations/staff/${m.id}/overtime`, {
                    overtimeDate: v.overtimeDate,
                    hoursRequested: Number(v.hoursRequested),
                    reason: v.reason || undefined,
                  }, "Overtime request submitted")
                }
              />
            )}
            <OvertimeList entries={mine.overtime} canDecide={canManage} />
          </Section>
        </TabsContent>

        <TabsContent value="shifts" className="mt-4">
          <Section title="Shift roster">
            {canManage && (
              <OpsForm
                submitLabel="Assign shift"
                fields={[
                  { name: "shiftDate", label: "Date", type: "date", required: true },
                  { name: "shiftType", label: "Shift", type: "select", options: SHIFT_OPTIONS, required: true, defaultValue: m.shiftType ?? "MORNING" },
                  { name: "classroomId", label: "Classroom", placeholder: m.classroomId || "e.g. INFANT-1" },
                ]}
                onSubmit={(v) =>
                  record("shift", "/hr/operations/shifts", {
                    staffMemberId: m.id,
                    branchId: m.branchId || undefined,
                    classroomId: v.classroomId || m.classroomId || undefined,
                    shiftDate: v.shiftDate,
                    shiftType: v.shiftType,
                  }, "Shift assigned")
                }
              />
            )}
            {mine.shift.length === 0 ? (
              <p className="text-sm text-muted">No shifts assigned.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {[...mine.shift]
                  .sort((a, b) => b.record.shiftDate.localeCompare(a.record.shiftDate))
                  .map(({ record: s }) => (
                    <li key={s.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-border p-3">
                      <span className="font-medium text-heading">{formatDate(s.shiftDate)}</span>
                      <span className="text-muted">
                        {SHIFT_LABEL[s.shiftType] ?? s.shiftType}
                        {s.classroomId ? ` · ${s.classroomId}` : ""}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="qualifications" className="mt-4 space-y-4">
          <Section title="Qualifications">
            {canManage && (
              <OpsForm
                submitLabel="Add qualification"
                fields={[
                  { name: "degreeTitle", label: "Degree / certificate", required: true, placeholder: "BS Early Childhood Education" },
                  { name: "institution", label: "Institution", required: true },
                  { name: "yearOfCompletion", label: "Year completed", type: "number", min: 1950, max: 2100 },
                  { name: "documentUrl", label: "Document link", type: "url", placeholder: "https://…" },
                ]}
                onSubmit={(v) =>
                  record("qualification", `/hr/operations/staff/${m.id}/qualifications`, {
                    degreeTitle: v.degreeTitle,
                    institution: v.institution,
                    yearOfCompletion: v.yearOfCompletion ? Number(v.yearOfCompletion) : undefined,
                    documentUrl: v.documentUrl || undefined,
                  }, "Qualification added")
                }
              />
            )}
            {mine.qualification.length === 0 ? (
              <p className="text-sm text-muted">None recorded.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {mine.qualification.map(({ record: q }) => (
                  <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                    <span>
                      <span className="font-medium text-heading">{q.degreeTitle}</span> · {q.institution}
                      {q.yearOfCompletion ? ` (${q.yearOfCompletion})` : ""}
                    </span>
                    <span className="flex items-center gap-2">
                      {q.verificationStatus && <Badge variant="secondary" className="capitalize">{q.verificationStatus.toLowerCase()}</Badge>}
                      {q.documentUrl && (
                        <a href={q.documentUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-600 hover:underline">
                          Document
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Professional training">
            {canManage && (
              <OpsForm
                submitLabel="Add training"
                fields={[
                  { name: "trainingName", label: "Training", required: true, placeholder: "Pediatric First Aid & CPR" },
                  { name: "provider", label: "Provider", placeholder: "Red Crescent" },
                  { name: "trainingDate", label: "Completed on", type: "date" },
                  { name: "expiryDate", label: "Expires on", type: "date" },
                  { name: "certificateUrl", label: "Certificate link", type: "url", wide: true, placeholder: "https://…" },
                ]}
                validate={(v) =>
                  v.trainingDate && v.expiryDate && v.expiryDate < v.trainingDate ? { expiryDate: "Must be after the training date" } : {}
                }
                onSubmit={(v) =>
                  record("training", `/hr/operations/staff/${m.id}/training`, {
                    trainingName: v.trainingName,
                    provider: v.provider || undefined,
                    trainingDate: v.trainingDate || undefined,
                    expiryDate: v.expiryDate || undefined,
                    certificateUrl: v.certificateUrl || undefined,
                  }, "Training recorded")
                }
              />
            )}
            {mine.training.length === 0 ? (
              <p className="text-sm text-muted">None recorded.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {mine.training.map(({ record: t }) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                    <span>
                      <span className="font-medium text-heading">{t.trainingName}</span>
                      {t.provider ? ` · ${t.provider}` : ""}
                      {t.trainingDate ? ` · ${formatDate(t.trainingDate)}` : ""}
                    </span>
                    <span className="flex items-center gap-2">
                      {t.expiryDate && (
                        <Badge variant={isExpired(t.expiryDate) ? "danger" : "success"}>
                          {isExpired(t.expiryDate) ? "Expired" : "Valid to"} {formatDate(t.expiryDate)}
                        </Badge>
                      )}
                      {t.certificateUrl && (
                        <a href={t.certificateUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-600 hover:underline">
                          Certificate
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="references" className="mt-4 space-y-4">
          <Section title="Reference checks">
            {canManage && (
              <OpsForm
                submitLabel="Add reference check"
                fields={[
                  { name: "refereeName", label: "Referee name", required: true },
                  { name: "refereeDesignation", label: "Designation", placeholder: "e.g. Principal, previous school" },
                  { name: "refereePhone", label: "Phone" },
                  { name: "refereeEmail", label: "Email", type: "email" },
                  { name: "notes", label: "Notes", type: "textarea" },
                ]}
                onSubmit={(v) =>
                  record("reference", `/hr/operations/staff/${m.id}/reference-checks`, {
                    refereeName: v.refereeName,
                    refereeDesignation: v.refereeDesignation || undefined,
                    refereePhone: v.refereePhone || undefined,
                    refereeEmail: v.refereeEmail || undefined,
                    notes: v.notes || undefined,
                  }, "Reference check saved")
                }
              />
            )}
            {mine.reference.length === 0 ? (
              <p className="text-sm text-muted">None recorded.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {mine.reference.map(({ record: r }) => (
                  <li key={r.id} className="rounded-xl border border-border p-3">
                    <p className="font-medium text-heading">
                      {r.refereeName}
                      {r.refereeDesignation ? ` · ${r.refereeDesignation}` : ""}
                    </p>
                    <p className="text-xs text-muted">{[r.refereePhone, r.refereeEmail, r.status?.toLowerCase()].filter(Boolean).join(" · ")}</p>
                    {r.notes && <p className="mt-1 text-xs text-heading">{r.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {canPeople && <StaffSignedPoliciesPanel m={m} />}
          <Section title="Policy acknowledgements">
            <p className="text-sm text-muted">
              Record that this staff member has read and e-signed each policy (signed in person with HR).
            </p>
            <ul className="space-y-2 text-sm">
              {STAFF_POLICIES.map((policy) => {
                const ack = mine.policy.find((p) => p.record.policyName === policy)?.record;
                return (
                  <li key={policy} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                    <span className="font-medium text-heading">{policy}</span>
                    {ack ? (
                      <Badge variant="success">
                        Signed {ack.acknowledgedAt ? formatDate(ack.acknowledgedAt) : ""}
                      </Badge>
                    ) : canManage ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={signed.has(policy)}
                        onClick={() =>
                          void record("policy", `/hr/operations/staff/${m.id}/policy-acknowledgements`, { policyName: policy }, "Acknowledgement recorded")
                        }
                      >
                        Record signature
                      </Button>
                    ) : (
                      <span className="text-xs text-muted">Not recorded here</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
        </TabsContent>
      </Tabs>
    </>
  );
}
