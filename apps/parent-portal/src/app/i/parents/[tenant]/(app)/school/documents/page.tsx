"use client";

import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { EachChild } from "@/components/api/ChildScope";
import { DocumentsTab } from "@/components/api/child/RecordTabs";

export default function SchoolDocumentsPage() {
  const header = <SchoolPageHeader title="Documents" subtitle="Letters, certificates and report cards the school issued" />;
  return <EachChild header={header}>{(child) => <DocumentsTab studentId={child.studentId} childName={child.name} />}</EachChild>;
}
