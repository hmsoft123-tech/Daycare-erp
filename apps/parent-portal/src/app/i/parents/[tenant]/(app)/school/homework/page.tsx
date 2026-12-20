import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { NotAvailable } from "@/components/api/NotAvailable";

export default function SchoolHomeworkPage() {
  return (
    <NotAvailable
      title="Homework"
      what="Homework is not shared through the app yet."
      header={<SchoolPageHeader title="Homework" subtitle="Not available yet" />}
    />
  );
}
