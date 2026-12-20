"use client";

import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { ChildScope } from "@/components/api/ChildScope";
import { ConsentsTab } from "@/components/api/child/RecordTabs";

export default function SchoolFormsPage() {
  const header = <SchoolPageHeader title="Forms and consents" subtitle="Policies, agreements and consents to read and answer" />;
  return <ChildScope header={header}>{(child) => <ConsentsTab studentId={child.studentId} toAnswer={child.policiesToAnswer ?? []} />}</ChildScope>;
}
