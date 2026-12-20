import { PageHeader } from "@/components/layout/PageHeader";
import { LeavePageTabs } from "@/components/hr/people/LeavePageTabs";

export default function LeavePage() {
  return (
    <>
      <PageHeader
        title="Leave Management"
        subtitle="Requests and approvals · cover for absent staff · leave types"
      />
      <LeavePageTabs />
    </>
  );
}
