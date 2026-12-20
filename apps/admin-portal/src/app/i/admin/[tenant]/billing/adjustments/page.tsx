import { PageHeader } from "@/components/layout/PageHeader";
import { AdjustmentsClient } from "@/components/billing/AdjustmentsClient";

export default function AdjustmentsPage() {
  return (
    <>
      <PageHeader title="Refunds & Corrections" subtitle="Credit notes, refunds, corrections and reversals waiting for a second person" />
      <AdjustmentsClient />
    </>
  );
}
