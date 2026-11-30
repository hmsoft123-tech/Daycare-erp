import { PageHeader } from "@/components/layout/PageHeader";
import { ApiStaffDirectory } from "@/components/hr/staff/ApiStaffDirectory";

export default function StaffPage() {
  return (
    <>
      <PageHeader title="Staff Directory" subtitle="Teachers, therapists and support staff" />
      <ApiStaffDirectory />
    </>
  );
}
