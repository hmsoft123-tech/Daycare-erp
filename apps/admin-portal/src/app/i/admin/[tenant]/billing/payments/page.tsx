import { PageHeader } from "@/components/layout/PageHeader";
import { PaymentsClient } from "@/components/billing/PaymentsClient";

export default function PaymentsPage() {
  return (
    <>
      <PageHeader title="Payments" subtitle="Part payments, receipts and what is left as credit" />
      <PaymentsClient />
    </>
  );
}
