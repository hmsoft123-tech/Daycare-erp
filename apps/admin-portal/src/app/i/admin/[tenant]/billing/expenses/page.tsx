import { PageHeader } from "@/components/layout/PageHeader";
import { ExpensesClient } from "@/components/billing/ExpensesClient";

export default function ExpensesPage() {
  return (
    <>
      <PageHeader title="Expenses" subtitle="Money spent per branch, for the profit and loss report" />
      <ExpensesClient />
    </>
  );
}
