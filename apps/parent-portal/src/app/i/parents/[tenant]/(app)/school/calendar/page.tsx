import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { NotAvailable } from "@/components/api/NotAvailable";

export default function SchoolCalendarPage() {
  return (
    <NotAvailable
      title="School calendar"
      what="The school calendar (holidays, events, meetings) is not shared through the app yet."
      header={<SchoolPageHeader title="School calendar" subtitle="Not available yet" />}
    />
  );
}
