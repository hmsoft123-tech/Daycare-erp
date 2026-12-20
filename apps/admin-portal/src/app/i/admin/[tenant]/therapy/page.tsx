import { PageHeader } from "@/components/layout/PageHeader";
import { TherapyPlansClient } from "@/components/therapy/TherapyPlansClient";

export default function TherapyPage() {
  return (
    <>
      <PageHeader title="Therapy" subtitle="Therapy plans, sessions and therapist schedules" />
      <TherapyPlansClient />
    </>
  );
}
