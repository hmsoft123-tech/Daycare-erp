import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { NotAvailable } from "@/components/api/NotAvailable";

export default function SchoolLibraryPage() {
  return (
    <NotAvailable
      title="Library"
      what="Library books and due dates are not shared through the app yet."
      header={<SchoolPageHeader title="Library" subtitle="Not available yet" />}
    />
  );
}
