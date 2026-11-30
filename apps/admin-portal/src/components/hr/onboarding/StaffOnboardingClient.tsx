"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileUp, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { publicApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { compressForUpload, MAX_DOCUMENT_BYTES } from "@/lib/enrollment-api";
import {
  ONBOARDING_DOCUMENTS,
  type ComplianceDoc,
  type HrStaffDetail,
  type StaffOnboardingData,
  type StaffOnboardingSubmit,
} from "@/lib/hr-recruitment-api";

const POLICIES = [
  "Child Protection & Safeguarding Policy",
  "Anti-Harassment & Code of Conduct",
  "Staff Handbook & Leave Policy",
  "Confidentiality & Data Protection",
];

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-soft-yellow text-[#B76E00]",
  VERIFIED: "bg-soft-green text-brand-700",
  REJECTED: "bg-soft-red text-danger",
};

function DocumentUpload({
  token,
  type,
  label,
  required,
  current,
  disabled,
  onUploaded,
}: {
  token: string;
  type: string;
  label: string;
  required: boolean;
  current?: ComplianceDoc;
  disabled: boolean;
  onUploaded: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_DOCUMENT_BYTES) {
      toast.error("File is larger than 10 MB");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", await compressForUpload(file));
      await publicApi.upload(
        `/staff-onboarding/${encodeURIComponent(token)}/documents?documentType=${encodeURIComponent(type)}`,
        form
      );
      toast.success(`${label} uploaded`);
      onUploaded();
    } catch (e) {
      toast.error(apiErrorMessage(e, `Could not upload ${label.toLowerCase()}.`));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const locked = current?.status === "VERIFIED";

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-heading">
          {label}
          {required && <span className="text-danger"> *</span>}
        </p>
        <p className="truncate text-xs text-muted">
          {current ? current.documentName || "Uploaded" : "Not uploaded yet"}
        </p>
        {current?.status === "REJECTED" && (
          <p className="text-xs text-danger">
            Rejected{current.rejectionReason ? `: ${current.rejectionReason}` : ""}. Please upload it again.
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        {current && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[current.status] ?? ""}`}>
            {current.status === "PENDING" ? "Under review" : current.status}
          </span>
        )}
        {!locked && (
          <>
            <input
              ref={input}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
            <Button
              type="button"
              size="sm"
              variant={current ? "outline" : "default"}
              disabled={disabled || uploading}
              onClick={() => input.current?.click()}
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
              {current ? "Replace" : "Upload"}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * Candidate onboarding portal (module 7.3): `GET /public/staff-onboarding/{token}`,
 * document uploads, then `POST …/submit` with profile, bank details and e-signature.
 */
export function StaffOnboardingClient({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["staff-onboarding", token];
  const { data, isPending, isError, error } = useQuery({
    queryKey,
    queryFn: () => publicApi.get<StaffOnboardingData>(`/staff-onboarding/${encodeURIComponent(token)}`),
    retry: false,
  });

  const [form, setForm] = useState<Omit<StaffOnboardingSubmit, "esignatureAccepted">>({
    fullName: "",
    cnicOrPassport: "",
  });
  const [prefilled, setPrefilled] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (data && !prefilled) {
    setPrefilled(true);
    setForm((f) => ({ ...f, fullName: f.fullName || data.applicantName || "" }));
  }

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  if (isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Opening your onboarding file…
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-soft-red text-danger">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="mt-6 font-heading text-2xl font-bold text-heading">Link not available</h1>
        <p className="mt-3 text-sm text-muted">
          {apiErrorMessage(error, "This onboarding link is invalid or has expired.")}
        </p>
        <p className="mt-2 text-xs text-muted">Onboarding links last 7 days. Ask HR to send you a new one.</p>
        <Button asChild className="mt-8" variant="outline">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    );
  }

  const docs = data.uploadedDocuments ?? [];
  // Latest upload per type wins (a re-upload after rejection adds a new row).
  const byType = new Map<string, ComplianceDoc>();
  for (const d of [...docs].sort((a, b) => a.id - b.id)) byType.set(d.documentType, d);
  const missing = ONBOARDING_DOCUMENTS.filter(
    (d) => d.required && (!byType.has(d.type) || byType.get(d.type)?.status === "REJECTED")
  );

  if (data.isCompleted || done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-soft-green text-brand-600">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h1 className="mt-6 font-heading text-2xl font-bold text-heading">Onboarding submitted</h1>
          <p className="mt-3 text-sm text-muted">
            Thank you{data.applicantName ? `, ${data.applicantName}` : ""}. HR is reviewing your documents
            {data.branchName ? ` for ${data.branchName}` : ""}. You can come back to this link to replace any
            document HR rejects.
          </p>
        </div>
        {docs.length > 0 && (
          <ul className="mt-8 space-y-2">
            {ONBOARDING_DOCUMENTS.map((d) => (
              <DocumentUpload
                key={d.type}
                token={token}
                type={d.type}
                label={d.label}
                required={d.required}
                current={byType.get(d.type)}
                disabled={false}
                onUploaded={() => void queryClient.invalidateQueries({ queryKey })}
              />
            ))}
          </ul>
        )}
      </div>
    );
  }

  const submit = async () => {
    const next: Record<string, string> = {};
    if (form.fullName.trim().length < 2) next.fullName = "Full name required";
    if (form.cnicOrPassport.trim().length < 5) next.cnicOrPassport = "CNIC or passport number required";
    if (!agreed) next.agreed = "Please accept the policies to sign";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (missing.length) {
      toast.error(`Upload first: ${missing.map((d) => d.label).join(", ")}`);
      return;
    }
    const body: StaffOnboardingSubmit = {
      fullName: form.fullName.trim(),
      cnicOrPassport: form.cnicOrPassport.trim(),
      address: form.address?.trim() || undefined,
      bloodGroup: form.bloodGroup?.trim() || undefined,
      emergencyContactName: form.emergencyContactName?.trim() || undefined,
      emergencyContactPhone: form.emergencyContactPhone?.trim() || undefined,
      bankName: form.bankName?.trim() || undefined,
      accountNumber: form.accountNumber?.trim() || undefined,
      iban: form.iban?.trim().replace(/\s+/g, "").toUpperCase() || undefined,
      esignatureAccepted: true,
    };
    setSaving(true);
    try {
      await publicApi.post<HrStaffDetail>(`/staff-onboarding/${encodeURIComponent(token)}/submit`, body);
      setDone(true);
      void queryClient.invalidateQueries({ queryKey });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not submit your onboarding."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-8">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-600">
          <ShieldCheck className="h-4 w-4" />
          Secure staff onboarding
        </p>
        <h1 className="mt-2 font-heading text-3xl font-bold text-heading">
          Welcome{data.applicantName ? `, ${data.applicantName}` : ""}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {data.positionApplied ? `${data.positionApplied}` : "Your new role"}
          {data.branchName ? ` · ${data.branchName}` : ""}. Upload your documents, complete your profile and
          sign the staff policies.
        </p>
      </div>

      <Card className="mb-6">
        <CardContent className="p-6">
          <h2 className="font-heading text-lg font-bold text-heading">1. Compliance documents</h2>
          <p className="mt-1 text-sm text-muted">Clear photos or PDF scans, up to 10 MB each.</p>
          <ul className="mt-4 space-y-2">
            {ONBOARDING_DOCUMENTS.map((d) => (
              <DocumentUpload
                key={d.type}
                token={token}
                type={d.type}
                label={d.label}
                required={d.required}
                current={byType.get(d.type)}
                disabled={saving}
                onUploaded={() => void queryClient.invalidateQueries({ queryKey })}
              />
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardContent className="space-y-4 p-6">
          <h2 className="font-heading text-lg font-bold text-heading">2. Your details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="obName">Full name (as on CNIC)</Label>
              <Input id="obName" className="mt-1" value={form.fullName} onChange={set("fullName")} />
              {errors.fullName && <p className="mt-1 text-xs text-danger">{errors.fullName}</p>}
            </div>
            <div>
              <Label htmlFor="obCnic">CNIC / passport number</Label>
              <Input id="obCnic" className="mt-1" placeholder="42101-1234567-8" value={form.cnicOrPassport} onChange={set("cnicOrPassport")} />
              {errors.cnicOrPassport && <p className="mt-1 text-xs text-danger">{errors.cnicOrPassport}</p>}
            </div>
          </div>
          <div>
            <Label htmlFor="obAddress">Home address</Label>
            <Input id="obAddress" className="mt-1" value={form.address ?? ""} onChange={set("address")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="obBlood">Blood group</Label>
              <Input id="obBlood" className="mt-1" placeholder="e.g. B+" value={form.bloodGroup ?? ""} onChange={set("bloodGroup")} />
            </div>
            <div>
              <Label htmlFor="obEcName">Emergency contact</Label>
              <Input id="obEcName" className="mt-1" value={form.emergencyContactName ?? ""} onChange={set("emergencyContactName")} />
            </div>
            <div>
              <Label htmlFor="obEcPhone">Emergency phone</Label>
              <Input id="obEcPhone" className="mt-1" value={form.emergencyContactPhone ?? ""} onChange={set("emergencyContactPhone")} />
            </div>
          </div>
          <h3 className="pt-2 text-sm font-semibold text-heading">Salary account</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="obBank">Bank</Label>
              <Input id="obBank" className="mt-1" value={form.bankName ?? ""} onChange={set("bankName")} />
            </div>
            <div>
              <Label htmlFor="obAcc">Account number</Label>
              <Input id="obAcc" className="mt-1" value={form.accountNumber ?? ""} onChange={set("accountNumber")} />
            </div>
            <div>
              <Label htmlFor="obIban">IBAN</Label>
              <Input id="obIban" className="mt-1" placeholder="PK36…" value={form.iban ?? ""} onChange={set("iban")} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardContent className="space-y-4 p-6">
          <h2 className="font-heading text-lg font-bold text-heading">3. Policies &amp; e-signature</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-heading">
            {POLICIES.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
            <span>
              I have read and accept these policies. Ticking this box is my electronic signature.
            </span>
          </label>
          {errors.agreed && <p className="text-xs text-danger">{errors.agreed}</p>}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {missing.length > 0 && (
          <p className="text-xs text-muted">Still to upload: {missing.map((d) => d.label).join(", ")}</p>
        )}
        <Button type="button" size="lg" onClick={() => void submit()} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Sign &amp; submit
        </Button>
      </div>
    </div>
  );
}
