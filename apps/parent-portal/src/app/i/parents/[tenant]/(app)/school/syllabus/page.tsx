import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { NotAvailable } from "@/components/api/NotAvailable";

export default function SchoolSyllabusPage() {
  return (
    <NotAvailable
      title="Syllabus"
      what="Weekly themes and learning units are not shared through the app yet."
      header={<SchoolPageHeader title="Syllabus" subtitle="Not available yet" />}
    />
  );
}
