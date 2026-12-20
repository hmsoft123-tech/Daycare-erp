import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { NotAvailable } from "@/components/api/NotAvailable";

export default function SchoolAssignmentsPage() {
  return (
    <NotAvailable
      title="Assignments"
      what="Assignments and graded work are not shared through the app yet."
      header={<SchoolPageHeader title="Assignments" subtitle="Not available yet" />}
    />
  );
}
