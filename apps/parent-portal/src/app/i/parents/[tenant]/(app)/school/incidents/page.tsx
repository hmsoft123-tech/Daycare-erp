"use client";

import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { ChildScope } from "@/components/api/ChildScope";
import { Incidents } from "@/components/api/child/CareTabs";

export default function SchoolIncidentsPage() {
  const header = <SchoolPageHeader title="Incidents" subtitle="Reports from the classroom. Please confirm that you have read each one" />;
  return <ChildScope header={header}>{(child) => <Incidents studentId={child.studentId} />}</ChildScope>;
}
