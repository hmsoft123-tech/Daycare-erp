"use client";

import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { ChildScope } from "@/components/api/ChildScope";
import { Milestones } from "@/components/api/child/RecordTabs";

export default function SchoolMilestonesPage() {
  const header = <SchoolPageHeader title="Milestones" subtitle="What your child can do, as the classroom sees it" />;
  return <ChildScope header={header}>{(child) => <Milestones studentId={child.studentId} />}</ChildScope>;
}
