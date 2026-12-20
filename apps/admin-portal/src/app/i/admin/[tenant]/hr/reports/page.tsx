import { PageHeader } from "@/components/layout/PageHeader";
import { HrReportsClient } from "@/components/hr/people/HrReportsClient";

export default function HrReportsPage() {
  return (
    <>
      <PageHeader title="HR Reports" subtitle="Workforce, vacancies and coming deadlines" />
      <HrReportsClient />
    </>
  );
}
