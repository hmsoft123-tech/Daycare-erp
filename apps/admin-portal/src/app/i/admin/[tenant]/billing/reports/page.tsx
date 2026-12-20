import { PageHeader } from "@/components/layout/PageHeader";
import { FinanceReportsClient } from "@/components/billing/FinanceReportsClient";

export default function FinanceReportsPage() {
  return (
    <>
      <PageHeader title="Finance Reports" subtitle="Profit and loss, and unpaid fees by age" />
      <FinanceReportsClient />
    </>
  );
}
