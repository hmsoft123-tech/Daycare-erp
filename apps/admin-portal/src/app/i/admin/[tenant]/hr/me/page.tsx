import { PageHeader } from "@/components/layout/PageHeader";
import { MyHrClient } from "@/components/hr/people/MyHrClient";

export default function MyHrPage() {
  return (
    <>
      <PageHeader title="My HR" subtitle="Your leave, payslips, policies and appraisals" />
      <MyHrClient />
    </>
  );
}
