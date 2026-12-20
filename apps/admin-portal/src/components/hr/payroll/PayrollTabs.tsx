"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiPayrollClient } from "@/components/hr/payroll/ApiPayrollClient";
import { SalarySetupPanel } from "@/components/hr/payroll/SalarySetupPanel";

export function PayrollTabs() {
  return (
    <Tabs defaultValue="sheet">
      <TabsList>
        <TabsTrigger value="sheet">Salary sheet</TabsTrigger>
        <TabsTrigger value="setup">Allowances &amp; tax</TabsTrigger>
      </TabsList>
      <TabsContent value="sheet" className="mt-4">
        <ApiPayrollClient />
      </TabsContent>
      <TabsContent value="setup" className="mt-4">
        <SalarySetupPanel />
      </TabsContent>
    </Tabs>
  );
}
