import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { NotAvailable } from "@/components/api/NotAvailable";

export default function SchoolVirtualPage() {
  return (
    <NotAvailable
      title="Virtual classroom"
      what="Online class links are not shared through the app yet."
      header={<SchoolPageHeader title="Virtual classroom" subtitle="Not available yet" />}
    />
  );
}
