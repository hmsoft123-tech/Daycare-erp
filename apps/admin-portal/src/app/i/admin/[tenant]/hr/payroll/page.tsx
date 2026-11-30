import { PageHeader } from "@/components/layout/PageHeader";
import { ApiPayrollClient } from "@/components/hr/payroll/ApiPayrollClient";

export default function PayrollPage() {
  return (
    <>
      <PageHeader
        title="Payroll"
        subtitle="Monthly salary sheets · Draft → Review → Locked → Disbursed · advance loans"
      />
      <ApiPayrollClient />
    </>
  );
}
