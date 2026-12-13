"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { StaffInquiryBoard } from "@/components/hr/staff-inquiry/StaffInquiryBoard";
import { AddStaffInquiryModal } from "@/components/hr/staff-inquiry/AddStaffInquiryModal";
import type { ScheduleInterviewBody } from "@/components/hr/staff-inquiry/ScheduleInterviewModal";
import type { OfferTerms } from "@/components/hr/staff-inquiry/OfferLinkModal";
import { PublicInquiryLinkBanner } from "@/components/admissions/PublicInquiryLinkBanner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  kanbanCards,
  type HrInterview,
  type HrJobInquiry,
  type HrKanbanBoard,
  type HrKanbanCard,
  type HrPipelineStage,
} from "@/lib/hr-recruitment-api";
import { useTenantStore } from "@/lib/tenant-store";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches, useInBranchView } from "@/lib/hooks/use-branches";
import { useAccess } from "@/components/security/Can";

/** Recruitment pipeline on `GET /hr/recruitment/kanban` (module 7.2). */
export function StaffInquiryPageClient() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const { branches } = useBranches();
  const inView = useInBranchView(branchId);
  const access = useAccess();
  const canManage = access("hr.recruitmentWrite");
  const canOffer = access("hr.offer");
  const [addOpen, setAddOpen] = useState(false);

  const queryKey = useMemo(() => ["hr-recruitment", tenantId, branchId] as const, [tenantId, branchId]);

  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () =>
      api.get<HrKanbanBoard>(
        `/hr/recruitment/kanban${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`
      ),
  });

  // The backend scopes branch admins itself; this also hides other branches when one is picked.
  const cards = useMemo(() => kanbanCards(data).filter((c) => !c.branchId || inView(c.branchId)), [data, inView]);

  const reload = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: ["hr-recruitment", tenantId] }),
    [queryClient, tenantId]
  );

  const guard = (action: string, allowed = canManage): boolean => {
    if (allowed) return true;
    toast.error(`Your role cannot ${action}`);
    reload(); // undo the optimistic move
    return false;
  };

  const onMoveStage = async (card: HrKanbanCard, to: HrPipelineStage, notes?: string) => {
    if (!guard("move candidates")) return;
    try {
      await api.put<HrJobInquiry>(`/hr/recruitment/inquiries/${card.id}/stage`, { stage: to, notes });
      toast.success(`${card.applicantName} moved`);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not move the candidate."));
    } finally {
      reload();
    }
  };

  const onScheduleInterview = async (
    card: HrKanbanCard,
    body: ScheduleInterviewBody,
    to: HrPipelineStage
  ): Promise<boolean> => {
    if (!guard("schedule interviews")) return false;
    try {
      await api.post<HrInterview>(`/hr/recruitment/inquiries/${card.id}/schedule-interview`, body);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not schedule the interview."));
      return false;
    }
    // Scheduling may or may not advance the stage itself — make sure it lands where it was dropped.
    try {
      const after = await api.get<HrJobInquiry>(`/hr/recruitment/inquiries/${card.id}`);
      if (after.stage !== to) await api.put(`/hr/recruitment/inquiries/${card.id}/stage`, { stage: to });
    } catch {
      /* the interview is saved; the reload shows the real stage */
    }
    toast.success("Interview scheduled");
    return true;
  };

  const onExtendOffer = async (card: HrKanbanCard, terms: OfferTerms): Promise<string | null> => {
    if (!guard("extend offers", canOffer)) return null;
    try {
      const res = await api.post<HrJobInquiry>(`/hr/recruitment/inquiries/${card.id}/offer`, terms);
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
  };

  return (
    <>
      <PageHeader
        title="Staff Inquiries"
        subtitle="Recruitment pipeline: applicant → interview → demo → offer → onboarding → hired"
      >
        {canManage && (
          <Button type="button" onClick={() => setAddOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Add candidate
          </Button>
        )}
      </PageHeader>
      <PublicInquiryLinkBanner
        title="Public employment inquiry link"
        description="Candidates open this link and choose Employment to send an application."
        inquiryType="employment"
      />

      {data && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          {[
            { label: "Candidates", value: data.totalCandidates ?? cards.length },
            { label: "Urgent openings", value: data.urgentOpenings ?? 0 },
            { label: "Substitute pool", value: data.substitutePoolCount ?? 0 },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-surface px-4 py-3 shadow-card">
              <p className="text-xs text-muted">{s.label}</p>
              <p className="font-heading text-2xl font-bold text-heading">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {isPending ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading candidates…
        </div>
      ) : isError ? (
        <div className="rounded-2xl bg-surface p-8 text-center shadow-card">
          <p className="text-sm font-medium text-danger">{apiErrorMessage(error, "Could not load candidates.")}</p>
          <Button variant="outline" className="mt-4" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          {isFetching && (
            <p className="mb-2 flex items-center gap-2 text-xs text-muted">
              <Loader2 className="h-3 w-3 animate-spin" />
              Syncing…
            </p>
          )}
          <StaffInquiryBoard
            cards={cards}
            branchName={(id) => (id ? branchLabel(branches, id) : undefined)}
            onMoveStage={onMoveStage}
            onScheduleInterview={onScheduleInterview}
            onExtendOffer={onExtendOffer}
            onSettled={reload}
          />
        </>
      )}

      <AddStaffInquiryModal open={addOpen} onClose={() => setAddOpen(false)} onSaved={reload} />
    </>
  );
}
