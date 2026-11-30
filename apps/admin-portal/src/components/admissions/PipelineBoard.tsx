"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ArrowRight, Ban, ChevronLeft, ChevronRight, GripVertical, Inbox, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { KanbanCard } from "./KanbanCard";
import { STAGES, canMoveStage, moveBlockedReason, type PipelineStage } from "./pipeline-stages";
import type { AdmissionCard, AdmissionStage } from "@/types";
import { cn } from "@/lib/utils";

/** "source" = column the dragged card came from; "allowed" / "blocked" = drop targets. */
type DropState = "idle" | "source" | "allowed" | "blocked";

// Prefer the column under the pointer; fall back to overlap when the pointer is in a gap.
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

function PipelineColumn({
  stage,
  step,
  cards,
  state,
  columnRef,
}: {
  stage: PipelineStage;
  step: number;
  cards: AdmissionCard[];
  state: DropState;
  columnRef: (el: HTMLDivElement | null) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  return (
    <div
      ref={(el) => {
        setNodeRef(el);
        columnRef(el);
      }}
      className={cn(
        "flex h-full w-[300px] shrink-0 flex-col rounded-2xl border border-t-4 border-border/60 bg-bg transition-all duration-150",
        stage.color,
        state === "allowed" && "ring-2 ring-emerald-400/60",
        state === "allowed" && isOver && "bg-emerald-500/10 ring-emerald-500",
        state === "blocked" && "opacity-45",
        state === "blocked" && isOver && "ring-2 ring-danger/50"
      )}
    >
      {/* Column header stays put while the cards scroll underneath */}
      <div className="shrink-0 rounded-t-xl border-b border-border/60 bg-surface/80 px-3 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-bg text-[10px] font-bold text-muted">
            {step}
          </span>
          <h3 className="flex-1 truncate text-sm font-semibold text-heading">{stage.label}</h3>
          <span className="rounded-full bg-bg px-2 py-0.5 text-xs font-semibold text-muted">{cards.length}</span>
        </div>
        <p
          className={cn(
            "mt-1 flex items-center gap-1 text-[11px]",
            state === "allowed" ? "font-semibold text-emerald-600" : state === "blocked" ? "text-danger" : "text-muted"
          )}
        >
          {state === "allowed" && <ArrowRight className="h-3 w-3" />}
          {state === "blocked" && <Ban className="h-3 w-3" />}
          {state === "allowed"
            ? `Drop here · ${stage.hint.replace(/^Drop to /, "")}`
            : state === "blocked"
              ? "Not the next step"
              : state === "source"
                ? "Moving from here"
                : stage.hint}
        </p>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 [scrollbar-width:thin]">
        {cards.map((card) => (
          <KanbanCard key={card.id} card={card} />
        ))}
        {cards.length === 0 && (
          <div
            className={cn(
              "flex h-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-xs",
              state === "allowed" ? "border-emerald-400 text-emerald-600" : "border-border text-muted"
            )}
          >
            <Inbox className="h-4 w-4" />
            {state === "allowed" ? "Drop card here" : "No inquiries"}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Admissions Kanban layout: a sticky step strip, then a board that fits the viewport
 * with its own horizontal scroll and a vertical scroll per column (headers stay visible).
 * Drops are limited to the next step (see NEXT_STAGES); `onMove` only sees allowed moves.
 */
export function PipelineBoard({
  items,
  onMove,
  readOnly = false,
  busy = false,
}: {
  items: AdmissionCard[];
  onMove: (card: AdmissionCard, to: AdmissionStage) => void;
  readOnly?: boolean;
  busy?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const columnRefs = useRef<Partial<Record<AdmissionStage, HTMLDivElement | null>>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const activeCard = activeId ? items.find((i) => i.id === activeId) ?? null : null;

  const updateEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    updateEdges();
    window.addEventListener("resize", updateEdges);
    return () => window.removeEventListener("resize", updateEdges);
  }, [updateEdges, items.length]);

  const scrollBy = (dir: 1 | -1) => scrollRef.current?.scrollBy({ left: dir * 316, behavior: "smooth" });

  const scrollToStage = (id: AdmissionStage) => {
    const el = scrollRef.current;
    const col = columnRefs.current[id];
    if (el && col) el.scrollTo({ left: col.offsetLeft - 8, behavior: "smooth" });
  };

  const stateFor = (id: AdmissionStage): DropState => {
    if (!activeCard) return "idle";
    if (activeCard.stage === id) return "source";
    return canMoveStage(activeCard.stage, id) ? "allowed" : "blocked";
  };

  const handleDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const to = over.id as AdmissionStage;
    if (!STAGES.some((s) => s.id === to)) return;
    const card = items.find((i) => i.id === active.id);
    if (!card || card.stage === to) return;
    if (!canMoveStage(card.stage, to)) {
      toast.error(moveBlockedReason(card.stage, to));
      return;
    }
    onMove(card, to);
  };

  return (
    <>
      {/* Step strip — sticks under the top bar; click a step to jump to its column */}
      <div className="sticky top-[72px] z-20 -mx-4 mb-3 border-b border-border/60 bg-bg/95 px-4 py-3 backdrop-blur-md md:-mx-8 md:px-8">
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
            <GripVertical className="h-3.5 w-3.5" />
            {readOnly ? "Pipeline stages · view only for your role" : "Pipeline stages · drag a card to the next step"}
            {busy && <Loader2 className="h-3 w-3 animate-spin" />}
          </p>
          {!readOnly && (
            <p className="text-[11px] text-muted">
              One step at a time · a new inquiry can go to <b className="text-heading">Waitlist</b> or straight to{" "}
              <b className="text-heading">Tour Scheduled</b>
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {STAGES.map((s, i) => {
            const state = stateFor(s.id);
            return (
              <Fragment key={s.id}>
                {i > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-muted/60" />}
                <button
                  type="button"
                  onClick={() => scrollToStage(s.id)}
                  title={`Jump to ${s.label}`}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-xl border border-border/60 bg-surface px-3 py-1.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md",
                    state === "allowed" && "border-emerald-400 bg-emerald-500/10",
                    state === "source" && "border-brand-400",
                    state === "blocked" && "opacity-40"
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", s.dot)} />
                  <span className="text-xs font-bold text-muted">{i + 1}</span>
                  <span className="text-xs font-semibold text-heading">{s.label}</span>
                  <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-bold text-muted">
                    {items.filter((c) => c.stage === s.id).length}
                  </span>
                </button>
              </Fragment>
            );
          })}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="relative">
          {edges.left && (
            <>
              <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-bg to-transparent" />
              <button
                type="button"
                aria-label="Scroll left"
                onClick={() => scrollBy(-1)}
                className="absolute left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface shadow-md hover:bg-bg"
              >
                <ChevronLeft className="h-4 w-4 text-heading" />
              </button>
            </>
          )}
          {edges.right && (
            <>
              <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-bg to-transparent" />
              <button
                type="button"
                aria-label="Scroll right"
                onClick={() => scrollBy(1)}
                className="absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface shadow-md hover:bg-bg"
              >
                <ChevronRight className="h-4 w-4 text-heading" />
              </button>
            </>
          )}

          {/* Fits the viewport below the sticky strip: scroll sideways here, each column scrolls itself */}
          <div
            ref={scrollRef}
            onScroll={updateEdges}
            className="relative flex h-[calc(100dvh-190px)] min-h-[420px] gap-4 overflow-x-auto overflow-y-hidden pb-3"
          >
            {STAGES.map((stage, i) => (
              <PipelineColumn
                key={stage.id}
                stage={stage}
                step={i + 1}
                cards={items.filter((c) => c.stage === stage.id)}
                state={stateFor(stage.id)}
                columnRef={(el) => {
                  columnRefs.current[stage.id] = el;
                }}
              />
            ))}
          </div>
        </div>

        <DragOverlay dropAnimation={null}>
          {activeCard ? (
            <div className="w-[276px] rotate-2 cursor-grabbing drop-shadow-2xl">
              <KanbanCard card={activeCard} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </>
  );
}
