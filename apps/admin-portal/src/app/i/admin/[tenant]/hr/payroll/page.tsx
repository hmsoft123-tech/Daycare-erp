import { PageHeader } from "@/components/layout/PageHeader";
import { PayrollTabs } from "@/components/hr/payroll/PayrollTabs";

export default function PayrollPage() {
  return (
    <>
      <PageHeader
        title="Payroll"
        subtitle="Monthly salary sheets · Draft → Review → Locked → Disbursed · allowances, tax and advance loans"
      />
      <PayrollTabs />
    </>
  );
}
