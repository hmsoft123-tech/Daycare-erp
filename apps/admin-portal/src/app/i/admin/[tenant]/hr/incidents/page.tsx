import { PageHeader } from "@/components/layout/PageHeader";
import { StaffIncidentsClient } from "@/components/hr/StaffIncidentsClient";

export default function StaffIncidentsPage() {
  return (
    <>
      <PageHeader title="Staff Incidents" subtitle="Workplace and child-safety incidents · link disciplinary action from the staff profile" />
      <StaffIncidentsClient />
    </>
  );
}
