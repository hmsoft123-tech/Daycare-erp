import type { AdmissionStage } from "@/types";

export type PipelineStage = {
  id: AdmissionStage;
  label: string;
  /** Top border colour of the column and its step chip. */
  color: string;
  /** Dot colour used in the step strip. */
  dot: string;
  /** What dropping a card on this column does. */
  hint: string;
};

export const STAGES: PipelineStage[] = [
  { id: "new_inquiry", label: "New Inquiry", color: "border-blue-400", dot: "bg-blue-400", hint: "Fresh leads land here" },
  { id: "waitlist", label: "Waitlist", color: "border-amber-400", dot: "bg-amber-400", hint: "Hold until a seat opens" },
  { id: "meeting_test_scheduled", label: "Tour Scheduled", color: "border-purple-400", dot: "bg-purple-400", hint: "Drop to book a tour" },
  { id: "pending_ho_fee", label: "Proposed Fee", color: "border-amber-500", dot: "bg-amber-500", hint: "Drop to propose fees" },
  { id: "enrol_unpaid", label: "Enrol Unpaid", color: "border-orange-400", dot: "bg-orange-400", hint: "After fee approval" },
  { id: "paid", label: "Enrolled", color: "border-emerald-400", dot: "bg-emerald-400", hint: "Drop to confirm payment" },
];

/**
 * Where a card may be dragged from each stage. Cards move one step at a time;
 * the only fork is a new inquiry, which can go to the Waitlist or straight to a Tour.
 */
export const NEXT_STAGES: Record<AdmissionStage, AdmissionStage[]> = {
  new_inquiry: ["waitlist", "meeting_test_scheduled"],
  waitlist: ["meeting_test_scheduled"],
  meeting_test_scheduled: ["pending_ho_fee"],
  pending_ho_fee: ["enrol_unpaid"],
  enrol_unpaid: ["paid"],
  paid: [],
};

export const stageLabel = (id: AdmissionStage) => STAGES.find((s) => s.id === id)?.label ?? id;

export const canMoveStage = (from: AdmissionStage, to: AdmissionStage) => NEXT_STAGES[from].includes(to);

/** Why a drop from `from` onto `to` is refused, for the toast. */
export function moveBlockedReason(from: AdmissionStage, to: AdmissionStage) {
  const next = NEXT_STAGES[from];
  if (next.length === 0) return `${stageLabel(from)} is the final stage — this card can't be moved.`;
  const targets = next.map(stageLabel).join(" or ");
  const direction =
    STAGES.findIndex((s) => s.id === to) < STAGES.findIndex((s) => s.id === from)
      ? "Cards can't move back"
      : "Steps can't be skipped";
  return `${direction}. From ${stageLabel(from)} the next step is ${targets}.`;
}
