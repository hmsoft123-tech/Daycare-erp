"use client";

import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { ChildScope } from "@/components/api/ChildScope";
import { ProgressTab } from "@/components/api/child/RecordTabs";

export default function SchoolProgressPage() {
  const header = <SchoolPageHeader title="Progress reports" subtitle="Reports the school has published for your child" />;
  return <ChildScope header={header}>{(child) => <ProgressTab studentId={child.studentId} milestones={false} />}</ChildScope>;
}
