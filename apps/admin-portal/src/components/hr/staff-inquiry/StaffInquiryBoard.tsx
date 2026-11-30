"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Loader2, X } from "lucide-react";
import { StaffInquiryCardView } from "./StaffInquiryCard";
import { ScheduleInterviewModal, type ScheduleInterviewBody } from "./ScheduleInterviewModal";
import { OfferLinkModal, type OfferTerms } from "./OfferLinkModal";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import { HR_STAGES, stageLabel, type HrKanbanCard, type HrPipelineStage } from "@/lib/hr-recruitment-api";
import { cn } from "@/lib/utils";

type Pending =
  | { kind: "interview"; card: HrKanbanCard; to: HrPipelineStage }
  | { kind: "offer"; card: HrKanbanCard }
  | { kind: "confirm"; card: HrKanbanCard; to: HrPipelineStage };

function KanbanColumn({
  stage,
  cards,
  branchName,
}: {
  stage: (typeof HR_STAGES)[number];
  cards: HrKanbanCard[];
  branchName: (branchId: string | null | undefined) => string | undefined;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-w-[260px] flex-1 rounded-2xl border-t-4 bg-bg p-3",
        stage.color,
        isOver && "ring-2 ring-brand-500/40 bg-brand-50"
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-heading">{stage.label}</h3>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-muted">{cards.length}</span>
      </div>
      <div className="space-y-3">
        {cards.map((card) => (
          <StaffInquiryCardView key={card.id} card={card} branchName={branchName(card.branchId)} />
        ))}
      </div>
    </div>
  );
}

type BoardProps = {
  cards: HrKanbanCard[];
  branchName: (branchId: string | null | undefined) => string | undefined;
  /** `PUT …/stage` — plain moves, hire and reject */
  onMoveStage: (card: HrKanbanCard, to: HrPipelineStage, notes?: string) => Promise<void>;
  /** `POST …/schedule-interview`, then the stage the card was dropped on */
  onScheduleInterview: (card: HrKanbanCard, body: ScheduleInterviewBody, to: HrPipelineStage) => Promise<boolean>;
  /** `POST …/offer` — resolves to the onboarding token */
  onExtendOffer: (card: HrKanbanCard, terms: OfferTerms) => Promise<string | null>;
  /** Called when a modal closes, so the board reloads what the backend stored */
  onSettled: () => void;
};

export function StaffInquiryBoard({
  cards,
  branchName,
  onMoveStage,
  onScheduleInterview,
  onExtendOffer,
  onSettled,
}: BoardProps) {
  const [items, setItems] = useState<HrKanbanCard[]>(cards);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirmNotes, setConfirmNotes] = useState("");
  const [confirmSaving, setConfirmSaving] = useState(false);

  useEffect(() => {
    setItems(cards);
  }, [cards]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const moveLocally = (id: number, to: HrPipelineStage) =>
    setItems((prev) => prev.map((c) => (c.id === id ? { ...c, stage: to, daysInStage: 0 } : c)));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!over) return;
    const to = over.id as HrPipelineStage;
    if (!HR_STAGES.some((s) => s.id === to)) return;
    const card = items.find((c) => String(c.id) === active.id);
    if (!card || card.stage === to) return;

    switch (to) {
      case "INTERVIEW_SCHEDULED":
      case "DEMO_ASSESSMENT":
        setPending({ kind: "interview", card, to });
        return;
      case "OFFER_EXTENDED":
        setPending({ kind: "offer", card });
        return;
      case "HIRED":
      case "REJECTED":
        setConfirmNotes("");
        setPending({ kind: "confirm", card, to });
        return;
      default:
        moveLocally(card.id, to);
        void onMoveStage(card, to);
    }
  };

  const close = () => {
    setPending(null);
    onSettled();
  };

  const stageCounts = useMemo(
    () => HR_STAGES.map((s) => ({ ...s, count: items.filter((c) => c.stage === s.id).length })),
    [items]
  );

  const activeCard = activeId ? items.find((c) => String(c.id) === activeId) : null;

  return (
    <>
      <div className="sticky top-[72px] z-20 -mx-4 mb-4 border-b border-[#F1F3F5] bg-bg/95 px-4 py-3 backdrop-blur-md md:-mx-8 md:px-8">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
          Hiring pipeline · drag cards to advance
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {stageCounts.map((s, i) => (
            <div
              key={s.id}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-xl border border-t-[3px] bg-surface px-3 py-2 shadow-sm",
                s.color
              )}
            >
              <span className="text-xs font-bold text-muted">{i + 1}</span>
              <span className="text-xs font-semibold text-heading">{s.label}</span>
              <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-bold text-muted">{s.count}</span>
            </div>
          ))}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {HR_STAGES.map((stage) => (
            <KanbanColumn
              key={stage.id}
              stage={stage}
              cards={items.filter((c) => c.stage === stage.id)}
              branchName={branchName}
            />
          ))}
        </div>
        <DragOverlay>
          {activeCard ? <StaffInquiryCardView card={activeCard} branchName={branchName(activeCard.branchId)} /> : null}
        </DragOverlay>
      </DndContext>

      <ScheduleInterviewModal
        open={pending?.kind === "interview"}
        candidateName={pending?.kind === "interview" ? pending.card.applicantName : null}
        defaultType={pending?.kind === "interview" && pending.to === "DEMO_ASSESSMENT" ? "CLASSROOM_DEMO" : "IN_PERSON"}
        onCancel={() => setPending(null)}
        onConfirm={async (body) => {
          if (pending?.kind !== "interview") return;
          const to = body.interviewType === "CLASSROOM_DEMO" ? "DEMO_ASSESSMENT" : pending.to;
          const ok = await onScheduleInterview(pending.card, body, to);
          if (ok) {
            moveLocally(pending.card.id, to);
            close();
          }
        }}
      />

      <OfferLinkModal
        open={pending?.kind === "offer"}
        candidateName={pending?.kind === "offer" ? pending.card.applicantName : null}
        onCancel={close}
        onExtend={async (terms) => {
          if (pending?.kind !== "offer") return null;
          const token = await onExtendOffer(pending.card, terms);
          if (token !== null) moveLocally(pending.card.id, "OFFER_EXTENDED");
          return token;
        }}
      />

      <ModalPortal
        open={pending?.kind === "confirm"}
        onClose={confirmSaving ? () => undefined : () => setPending(null)}
        maxWidth="max-w-md"
      >
        {pending?.kind === "confirm" && (
          <>
            <div className="flex shrink-0 items-start justify-between border-b border-[#F1F3F5] px-6 py-5">
              <div>
                <h2 className="font-heading text-lg font-bold text-heading">
                  {pending.to === "HIRED" ? "Mark as hired?" : "Reject candidate?"}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {pending.card.applicantName}: {stageLabel(pending.card.stage)} → {stageLabel(pending.to)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPending(null)}
                disabled={confirmSaving}
                className="rounded-full p-2 text-muted hover:bg-bg"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 px-6 py-5 text-sm">
              {pending.to === "HIRED" && (
                <p className="text-muted">
                  Normally a candidate becomes staff automatically once every onboarding document is
                  verified. Only mark as hired by hand if documents were checked outside the system.
                </p>
              )}
              <div>
                <Label htmlFor="stageNotes">Notes (optional)</Label>
                <Textarea
                  id="stageNotes"
                  className="mt-1"
                  rows={3}
                  value={confirmNotes}
                  onChange={(e) => setConfirmNotes(e.target.value)}
                />
              </div>
            </div>
            <div className="flex shrink-0 justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setPending(null)} disabled={confirmSaving}>
                Cancel
              </Button>
              <Button
                type="button"
                variant={pending.to === "REJECTED" ? "destructive" : "default"}
                disabled={confirmSaving}
                onClick={async () => {
                  setConfirmSaving(true);
                  try {
                    moveLocally(pending.card.id, pending.to);
                    await onMoveStage(pending.card, pending.to, confirmNotes.trim() || undefined);
                  } finally {
                    setConfirmSaving(false);
                    setPending(null);
                  }
                }}
              >
                {confirmSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                {pending.to === "HIRED" ? "Mark hired" : "Reject"}
              </Button>
            </div>
          </>
        )}
      </ModalPortal>
    </>
  );
}
