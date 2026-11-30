import { PageHeader } from "@/components/layout/PageHeader";
import { HrAnalyticsPanel } from "@/components/hr/HrAnalyticsPanel";

export default function HrDashboardPage() {
  return (
    <>
      <PageHeader title="HR Dashboard" subtitle="Headcount, turnover, compliance, payroll cost and safety alerts" />
      <HrAnalyticsPanel />
    </>
  );
}
