"use client";

import { useState, useEffect, useMemo } from "react";
import { PipelineBoard } from "./PipelineBoard";
import { STAGES } from "./pipeline-stages";
import {
  ScheduleMeetingModal,
  type ScheduleMeetingValues,
} from "./ScheduleMeetingModal";
import {
  EnrollmentFeeModal,
  type EnrollmentFeeValues,
} from "./EnrollmentFeeModal";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useUIStore } from "@/lib/store";
import { classes, students } from "@/data/students";
import {
  createMandatoryFormEntries,
  decideFeeLockRequest,
  getFeeLockRequests,
  moveAdmissionStage,
  requestAdmissionFeeLock,
} from "@/lib/mock-service";
import { issueStudentIdCard } from "@/lib/id-card-store";
import { generateStudentCardNumber } from "@/lib/id-card";
import { generateGrNumber } from "@/lib/gr-number";
import { IdCardPreviewModal } from "@/components/id-cards/IdCardPreviewModal";
import type { AdmissionCard, AdmissionStage, PortalIdCard, Student } from "@/types";
import { toast } from "sonner";

export { STAGES } from "./pipeline-stages";

interface KanbanBoardProps {
  admissions: AdmissionCard[];
}

type PendingMove =
  | { kind: "schedule"; cardId: string; to: AdmissionStage }
  | { kind: "fees"; cardId: string; to: AdmissionStage };

export function KanbanBoard({ admissions }: KanbanBoardProps) {
  const branchId = useBranchFilter();
  const { contextType } = useUIStore();
  const isHeadOffice = contextType === "head_office";
  const filtered = useMemo(
    () => (branchId ? admissions.filter((a) => a.branchId === branchId) : admissions),
    [admissions, branchId]
  );

  const [items, setItems] = useState<AdmissionCard[]>(filtered);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [issuedCard, setIssuedCard] = useState<PortalIdCard | null>(null);

  useEffect(() => {
    setItems(filtered);
  }, [filtered]);

  const applyMove = (cardId: string, to: AdmissionStage, patch: Partial<AdmissionCard> = {}) => {
    const prevItem = items.find((item) => item.id === cardId);
    setItems((prev) =>
      prev.map((item) =>
        item.id === cardId ? { ...item, ...patch, stage: to, daysInStage: 0 } : item
      )
    );
    void (async () => {
      const result = await moveAdmissionStage(cardId, to, patch);
      if (!result.ok) {
        toast.error(result.error);
        if (prevItem) {
          setItems((prev) => prev.map((item) => (item.id === cardId ? prevItem : item)));
        }
        return;
      }
      setItems((prev) => prev.map((item) => (item.id === cardId ? result.admission : item)));
    })();
  };

  // PipelineBoard only passes next-step moves (no skipping, no going back).
  const handleMove = (card: AdmissionCard, overStage: AdmissionStage) => {

    // New Inquiry → Tour Scheduled → open schedule form
    if (card.stage === "new_inquiry" && overStage === "meeting_test_scheduled") {
      setPending({ kind: "schedule", cardId: card.id, to: overStage });
      return;
    }

    // HO can advance pending_ho_fee → enrol_unpaid after approving fee lock
    if (
      card.stage === "pending_ho_fee" &&
      overStage === "enrol_unpaid" &&
      isHeadOffice
    ) {
      void (async () => {
        const locks = await getFeeLockRequests();
        const lock = locks.find(
          (r) => r.admissionId === card.id && r.status === "pending_ho"
        );
        if (!lock) {
          toast.error("No pending fee-lock request — open Billing → Fee Lock Approvals");
          return;
        }
        const result = await decideFeeLockRequest(lock.id, "approved");
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        applyMove(card.id, "enrol_unpaid", {
          monthlyTuition: result.request.monthlyTuition,
          admissionFee: result.request.admissionFee,
          registrationFee: result.request.admissionFee,
          discountType: result.request.discountType,
          discountValue: result.request.discountValue,
          feeNotes: result.request.feeNotes,
          invoiceNumber: result.request.invoiceNumber,
        });
        toast.success("HO approved — student is enrol unpaid (fee locked)");
      })();
      return;
    }

    // Branch cannot skip HO: enrol unpaid / HO fee lock → fee form → pending_ho_fee
    if (overStage === "pending_ho_fee" || overStage === "enrol_unpaid" || overStage === "paid") {
      if (overStage === "enrol_unpaid" && !isHeadOffice && card.stage !== "pending_ho_fee") {
        setPending({ kind: "fees", cardId: card.id, to: "pending_ho_fee" });
        return;
      }
      if (overStage === "enrol_unpaid" && !isHeadOffice) {
        toast.error("Head Office must approve the fee lock before Enrol Unpaid");
        return;
      }
      setPending({ kind: "fees", cardId: card.id, to: overStage === "enrol_unpaid" ? "pending_ho_fee" : overStage });
      return;
    }

    applyMove(card.id, overStage);
  };

  const pendingCard = pending ? items.find((i) => i.id === pending.cardId) ?? null : null;
  const feeTargetLabel =
    pending?.kind === "fees"
      ? STAGES.find((s) => s.id === pending.to)?.label ?? "Enrollment"
      : "Enrollment";

  const onScheduleConfirm = (values: ScheduleMeetingValues) => {
    if (!pending || pending.kind !== "schedule") return;
    applyMove(pending.cardId, pending.to, values);
    setPending(null);
    toast.success("Tour / meeting scheduled");
  };

  const onFeeConfirm = async (values: EnrollmentFeeValues) => {
    if (!pending || pending.kind !== "fees") return;
    const card = items.find((i) => i.id === pending.cardId);
    const target = pending.to;
    setPending(null);

    if (target === "paid" && card) {
      applyMove(card.id, "paid", {
        monthlyTuition: values.monthlyTuition,
        admissionFee: values.admissionFee,
        registrationFee: values.admissionFee,
        discountType: values.discountType,
        discountValue: values.discountValue,
        feeNotes: values.feeNotes,
      });
      const id = `s-${card.id}-${Date.now()}`;
      const cardNumber = generateStudentCardNumber(id);
      const [firstName, ...rest] = card.studentName.trim().split(/\s+/);
      const lastName = rest.join(" ") || firstName;
      const student: Student = {
        id,
        firstName,
        lastName,
        dob: new Date(new Date().getFullYear() - (card.age || 4), 0, 1).toISOString().slice(0, 10),
        bloodGroup: "N/A",
        allergies: [],
        branchId: card.branchId,
        classId: "c1",
        className: card.classroom || card.program,
        enrollmentDate: new Date().toISOString().slice(0, 10),
        status: "active",
        parentIds: [],
        photo: card.avatar,
        feePlan: "Full Day Monthly",
        gender: "male",
        idCardNumber: cardNumber,
        grNumber: generateGrNumber(
          card.branchId,
          students.map((s) => s.grNumber).filter(Boolean) as string[]
        ),
      };
      // Ensure class belongs to admission branch (one campus / one class)
      const branchClass =
        classes.find((c) => c.branchId === card.branchId && c.name === student.className) ??
        classes.find((c) => c.branchId === card.branchId);
      if (branchClass) {
        student.classId = branchClass.id;
        student.className = branchClass.name;
      }
      students.unshift(student);
      await createMandatoryFormEntries(student.id);
      const idCard = await issueStudentIdCard(student.id);
      setIssuedCard(idCard);
      toast.success(
        `Enrolled — G.R. ${student.grNumber} · ID card ${cardNumber}`
      );
      return;
    }

    // pending_ho_fee / enrol_unpaid from branch → HO queue (not pending payment yet)
    if (!card) return;
    const result = await requestAdmissionFeeLock({
      admissionId: card.id,
      monthlyTuition: values.monthlyTuition,
      admissionFee: values.admissionFee,
      discountType: values.discountType,
      discountValue: values.discountValue,
      feeNotes: values.feeNotes,
      feePlan: card.program,
      requestedBy: isHeadOffice ? "Head Office" : "Branch Admin",
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    // HO can approve immediately; branch waits in HO Fee Lock column
    if (isHeadOffice) {
      const decided = await decideFeeLockRequest(result.request.id, "approved", {
        decidedBy: "Head Office",
      });
      if (!decided.ok) {
        toast.error(decided.error);
        return;
      }
      applyMove(card.id, "enrol_unpaid", {
        monthlyTuition: values.monthlyTuition,
        admissionFee: values.admissionFee,
        registrationFee: values.admissionFee,
        discountType: values.discountType,
        discountValue: values.discountValue,
        feeNotes: values.feeNotes,
        invoiceNumber: decided.request.invoiceNumber,
      });
      toast.success("HO fee lock approved — enrol unpaid (pending payment)");
      return;
    }

    applyMove(card.id, "pending_ho_fee", {
      monthlyTuition: values.monthlyTuition,
      admissionFee: values.admissionFee,
      registrationFee: values.admissionFee,
      discountType: values.discountType,
      discountValue: values.discountValue,
      feeNotes: values.feeNotes,
      invoiceNumber: undefined,
    });
    toast.success("Sent to Head Office for fee-lock approval — not pending until approved");
  };

  return (
    <>
      <PipelineBoard items={items} onMove={handleMove} />

      <ScheduleMeetingModal
        open={pending?.kind === "schedule"}
        card={pending?.kind === "schedule" ? pendingCard : null}
        onCancel={() => setPending(null)}
        onConfirm={onScheduleConfirm}
      />

      <EnrollmentFeeModal
        open={pending?.kind === "fees"}
        card={pending?.kind === "fees" ? pendingCard : null}
        targetStageLabel={feeTargetLabel}
        onCancel={() => setPending(null)}
        onConfirm={onFeeConfirm}
      />

      <IdCardPreviewModal
        open={!!issuedCard}
        card={issuedCard}
        onClose={() => setIssuedCard(null)}
        title="Student ID Card generated"
        subtitle="Student saved to the portal directory. Print for campus use."
      />
    </>
  );
}
