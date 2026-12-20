"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { useBranches } from "@/lib/hooks/use-branches";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";
import type { CreateJobInquiryBody, HrJobInquiry } from "@/lib/hr-recruitment-api";
import type { RequisitionRecord } from "@/lib/hr-staff-api";

const NO_VACANCY = "__none";
const OPEN_VACANCY = ["APPROVED", "OPEN"];

type Props = {
  open: boolean;
  onClose: () => void;
  /** Called after the candidate is stored, so the board can reload */
  onSaved: () => void;
};

const SOURCES = [
  { id: "WALK_IN", label: "Walk-in" },
  { id: "REFERRAL", label: "Referral" },
  { id: "WEBSITE_CAREERS", label: "Website / careers page" },
  { id: "JOB_PORTAL", label: "Job portal" },
  { id: "CAMPUS_POSTING", label: "Campus posting" },
  { id: "AGENCY", label: "Agency" },
];

const PRIORITIES = ["Normal", "High Priority", "Urgent"];

const EMPTY = {
  name: "",
  email: "",
  phone: "",
  position: "",
  cnic: "",
  city: "",
  qualification: "",
  experience: "",
  expectedSalary: "",
  noticeDays: "",
  resumeUrl: "",
  notes: "",
};

/** Staff-side create: `POST /hr/recruitment/inquiries` (walk-ins, referrals, CVs received by email). */
export function AddStaffInquiryModal({ open, onClose, onSaved }: Props) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches } = useBranches();
  const selectedBranch = useBranchFilter();
  const [v, setV] = useState(EMPTY);
  const [branchId, setBranchId] = useState("");
  const [source, setSource] = useState("WALK_IN");
  const [priority, setPriority] = useState("Normal");
  const [vacancy, setVacancy] = useState(NO_VACANCY);
  const [saving, setSaving] = useState(false);

  /** Open vacancies of the chosen branch. Users without HR operations rights get 403: the picker then stays hidden. */
  const vacancies = useQuery({
    queryKey: ["hr-requisitions", tenantId, "open", branchId || null],
    queryFn: () => {
      const qs = new URLSearchParams({ companyId: tenantId });
      if (branchId) qs.set("branchId", branchId);
      return api.get<RequisitionRecord[]>(`/hr/operations/requisitions?${qs}`);
    },
    enabled: open && !!tenantId,
    retry: 0,
    select: (rows) => rows.filter((r) => OPEN_VACANCY.includes((r.status ?? "").toUpperCase())),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setV(EMPTY);
    setBranchId(selectedBranch ?? branches[0]?.code ?? "");
    setSource("WALK_IN");
    setPriority("Normal");
    setVacancy(NO_VACANCY);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setV((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = async () => {
    const next: Record<string, string> = {};
    if (v.name.trim().length < 2) next.name = "Name required";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) next.email = "Valid email required";
    if (v.phone.trim().length < 10) next.phone = "Valid phone required";
    if (!v.position.trim()) next.position = "Position required";
    if (v.expectedSalary && Number.isNaN(Number(v.expectedSalary))) next.expectedSalary = "Enter a number";
    if (v.resumeUrl && !/^https?:\/\//i.test(v.resumeUrl.trim())) next.resumeUrl = "Must start with http(s)://";
    setErrors(next);
    if (Object.keys(next).length) return;

    const body: CreateJobInquiryBody = {
      applicantName: v.name.trim(),
      email: v.email.trim().toLowerCase(),
      phone: v.phone.trim(),
      positionApplied: v.position.trim(),
      cnicOrPassport: v.cnic.trim() || undefined,
      city: v.city.trim() || undefined,
      highestQualification: v.qualification.trim() || undefined,
      yearsOfExperience: v.experience.trim() || undefined,
      expectedSalary: v.expectedSalary ? Number(v.expectedSalary) : undefined,
      noticePeriodDays: v.noticeDays ? Number(v.noticeDays) : undefined,
      resumeUrl: v.resumeUrl.trim() || undefined,
      notes: v.notes.trim() || undefined,
      source,
      priorityBadge: priority === "Normal" ? undefined : priority,
      companyId: tenantId || undefined,
      branchId: branchId || undefined,
      requisitionId: vacancy === NO_VACANCY ? undefined : Number(vacancy),
    };

    setSaving(true);
    try {
      await api.post<HrJobInquiry>("/hr/recruitment/inquiries", body);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not add the candidate."));
      return;
    } finally {
      setSaving(false);
    }
    onSaved();
    toast.success("Candidate added to the pipeline");
    onClose();
  };

  return (
    <ModalPortal open={open} onClose={saving ? () => undefined : onClose} maxWidth="max-w-xl">
      <div className="flex shrink-0 items-start justify-between border-b border-[#F1F3F5] px-6 py-5">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-heading">
            <UserPlus className="h-5 w-5 text-brand-500" />
            Add candidate
          </h2>
          <p className="mt-1 text-sm text-muted">Log a walk-in, referral or emailed CV into the pipeline.</p>
        </div>
        <button type="button" onClick={onClose} disabled={saving} className="rounded-full p-2 text-muted hover:bg-bg" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cName">Full name</Label>
            <Input id="cName" className="mt-1" value={v.name} onChange={set("name")} />
            {errors.name && <p className="mt-1 text-xs text-danger">{errors.name}</p>}
          </div>
          <div>
            <Label htmlFor="cPosition">Position applied for</Label>
            <Input id="cPosition" className="mt-1" placeholder="e.g. Lead Montessori Teacher" value={v.position} onChange={set("position")} />
            {errors.position && <p className="mt-1 text-xs text-danger">{errors.position}</p>}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cEmail">Email</Label>
            <Input id="cEmail" type="email" className="mt-1" value={v.email} onChange={set("email")} />
            {errors.email && <p className="mt-1 text-xs text-danger">{errors.email}</p>}
          </div>
          <div>
            <Label htmlFor="cPhone">Phone</Label>
            <Input id="cPhone" className="mt-1" placeholder="+92…" value={v.phone} onChange={set("phone")} />
            {errors.phone && <p className="mt-1 text-xs text-danger">{errors.phone}</p>}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Branch</Label>
            <Select
              value={branchId}
              onValueChange={(b) => {
                setBranchId(b);
                setVacancy(NO_VACANCY);
              }}
            >
              <SelectTrigger className="mt-1"><SelectValue placeholder="Select branch" /></SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="cCnic">CNIC / passport (optional)</Label>
            <Input id="cCnic" className="mt-1" placeholder="42101-1234567-8" value={v.cnic} onChange={set("cnic")} />
          </div>
        </div>
        {!!vacancies.data?.length && (
          <div>
            <Label>Vacancy (optional)</Label>
            <Select
              value={vacancy}
              onValueChange={(id) => {
                setVacancy(id);
                const picked = vacancies.data?.find((r) => String(r.id) === id);
                if (picked && !v.position.trim()) setV((prev) => ({ ...prev, position: picked.title }));
              }}
            >
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_VACANCY}>Not for a specific vacancy</SelectItem>
                {vacancies.data.map((r) => (
                  <SelectItem key={r.id} value={String(r.id)}>
                    {r.title}
                    {r.closesOn ? ` · closes ${r.closesOn}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cQual">Highest qualification</Label>
            <Input id="cQual" className="mt-1" placeholder="e.g. M.Ed Early Childhood" value={v.qualification} onChange={set("qualification")} />
          </div>
          <div>
            <Label htmlFor="cExp">Experience</Label>
            <Input id="cExp" className="mt-1" placeholder="e.g. 4 years" value={v.experience} onChange={set("experience")} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="cCity">City</Label>
            <Input id="cCity" className="mt-1" value={v.city} onChange={set("city")} />
          </div>
          <div>
            <Label htmlFor="cSalary">Expected salary</Label>
            <Input id="cSalary" inputMode="numeric" className="mt-1" value={v.expectedSalary} onChange={set("expectedSalary")} />
            {errors.expectedSalary && <p className="mt-1 text-xs text-danger">{errors.expectedSalary}</p>}
          </div>
          <div>
            <Label htmlFor="cNotice">Notice (days)</Label>
            <Input id="cNotice" type="number" min={0} className="mt-1" value={v.noticeDays} onChange={set("noticeDays")} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Source</Label>
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SOURCES.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Priority</Label>
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p} value={p}>{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="cResume">CV link (optional)</Label>
          <Input id="cResume" className="mt-1" placeholder="https://…" value={v.resumeUrl} onChange={set("resumeUrl")} />
          {errors.resumeUrl && <p className="mt-1 text-xs text-danger">{errors.resumeUrl}</p>}
        </div>
        <div>
          <Label htmlFor="cNotes">Notes</Label>
          <Textarea id="cNotes" className="mt-1" rows={3} value={v.notes} onChange={set("notes")} />
        </div>
      </div>

      <div className="flex shrink-0 justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button type="button" onClick={() => void submit()} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          Add to pipeline
        </Button>
      </div>
    </ModalPortal>
  );
}
