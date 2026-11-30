import { PageHeader } from "@/components/layout/PageHeader";
import { RequisitionsClient } from "@/components/hr/RequisitionsClient";

export default function RequisitionsPage() {
  return (
    <>
      <PageHeader title="Job Requisitions" subtitle="Raise and approve vacancies before hiring" />
      <RequisitionsClient />
    </>
  );
}
