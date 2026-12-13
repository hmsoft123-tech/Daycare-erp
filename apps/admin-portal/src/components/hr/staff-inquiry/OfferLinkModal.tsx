"use client";

import { useEffect, useState } from "react";
import { Briefcase, Check, Copy, Link2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import { onboardingLink } from "@/lib/hr-recruitment-api";

/** Body for `POST /hr/recruitment/inquiries/{id}/offer` (GenerateOfferRequest). */
export type OfferTerms = {
  offeredSalary?: number;
  joiningDate?: string;
  probationPeriodMonths?: number;
  offerNotes?: string;
};

type Props = {
  open: boolean;
  candidateName: string | null;
  /** Token already issued for this candidate, if any — the link is shown straight away */
  existingToken?: string | null;
  /** Pre-fills the salary (e.g. the candidate's expected salary) */
  suggestedSalary?: number | null;
  onCancel: () => void;
  /** Calls `POST …/offer` with the terms; resolves to the onboarding token */
  onExtend: (terms: OfferTerms) => Promise<string | null>;
};

/** Extends the offer with its terms and shows the candidate's 7-day onboarding link. */
export function OfferLinkModal({ open, candidateName, existingToken, suggestedSalary, onCancel, onExtend }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [salary, setSalary] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [probation, setProbation] = useState("3");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setToken(existingToken ?? null);
    setCopied(false);
    setSalary(suggestedSalary ? String(suggestedSalary) : "");
    setJoiningDate("");
    setProbation("3");
    setNotes("");
    setErrors({});
  }, [open, existingToken, suggestedSalary]);

  const link = token ? onboardingLink(token) : "";

  const extend = async () => {
    const next: Record<string, string> = {};
    if (!salary || Number.isNaN(Number(salary)) || Number(salary) <= 0) next.salary = "Enter the monthly salary";
    if (!joiningDate) next.joiningDate = "Pick a joining date";
    if (probation && (Number.isNaN(Number(probation)) || Number(probation) < 0)) next.probation = "Enter months";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const t = await onExtend({
        offeredSalary: Number(salary),
        joiningDate,
        probationPeriodMonths: probation ? Number(probation) : undefined,
        // The API stores only the salary and notes, so the other terms go in the notes too.
        offerNotes: [
          `Joining ${joiningDate}`,
          probation && `Probation ${probation} months`,
          notes.trim(),
        ]
          .filter(Boolean)
          .join(" · "),
      });
      if (t) setToken(t);
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Onboarding link copied");
    } catch {
      toast.error("Could not copy — select the link and copy it manually");
    }
  };

  return (
    <ModalPortal open={open && !!candidateName} onClose={saving ? () => undefined : onCancel} maxWidth="max-w-lg">
      <div className="flex shrink-0 items-start justify-between border-b border-[#F1F3F5] px-6 py-5">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-heading">
            <Briefcase className="h-5 w-5 text-brand-500" />
            {token ? "Onboarding link" : "Extend job offer"}
          </h2>
          {candidateName && (
            <p className="mt-1 text-sm text-muted">
              For <span className="font-semibold text-heading">{candidateName}</span>
            </p>
          )}
        </div>
        <button type="button" onClick={onCancel} disabled={saving} className="rounded-full p-2 text-muted hover:bg-bg" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm">
        {token ? (
          <>
            <p className="text-muted">
              Send this link to the candidate. They upload their CNIC, degree, police verification and
              medical certificate, then sign the policies. The link expires 7 days after the offer.
            </p>
            <div className="flex gap-2">
              <Input readOnly value={link} onFocus={(e) => e.target.select()} className="font-mono text-xs" />
              <Button type="button" variant="outline" onClick={() => void copy()} aria-label="Copy link">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted">
              Verify each document on the candidate&apos;s page. Once every required document is verified,
              the candidate becomes an active staff member.
            </p>
          </>
        ) : (
          <>
            <p className="text-muted">
              Moves the candidate to <span className="font-semibold text-heading">Offer Extended</span> and creates a secure
              onboarding link. The joining date and probation are kept in the candidate&apos;s notes.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="offerSalary">Monthly salary</Label>
                <Input id="offerSalary" inputMode="numeric" className="mt-1" value={salary} onChange={(e) => setSalary(e.target.value)} />
                {errors.salary && <p className="mt-1 text-xs text-danger">{errors.salary}</p>}
              </div>
              <div>
                <Label htmlFor="offerJoining">Joining date</Label>
                <Input id="offerJoining" type="date" className="mt-1" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
                {errors.joiningDate && <p className="mt-1 text-xs text-danger">{errors.joiningDate}</p>}
              </div>
              <div>
                <Label htmlFor="offerProbation">Probation (months)</Label>
                <Input id="offerProbation" type="number" min={0} className="mt-1" value={probation} onChange={(e) => setProbation(e.target.value)} />
                {errors.probation && <p className="mt-1 text-xs text-danger">{errors.probation}</p>}
              </div>
            </div>
            <div>
              <Label htmlFor="offerNotes">Notes on the offer (optional)</Label>
              <Textarea id="offerNotes" className="mt-1" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </>
        )}
      </div>

      <div className="flex shrink-0 justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        {token ? (
          <Button type="button" onClick={onCancel}>Done</Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
            <Button type="button" onClick={() => void extend()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              Extend offer
            </Button>
          </>
        )}
      </div>
    </ModalPortal>
  );
}
