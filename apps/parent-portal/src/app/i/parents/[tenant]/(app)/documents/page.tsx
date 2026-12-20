"use client";

import { PageTitle } from "@/components/api/ui";
import { EachChild } from "@/components/api/ChildScope";
import { DocumentsTab } from "@/components/api/child/RecordTabs";

export default function DocumentsPage() {
  return (
    <EachChild header={<PageTitle title="Documents" subtitle="Letters, certificates and report cards the school issued" />}>
      {(child) => <DocumentsTab studentId={child.studentId} childName={child.name} />}
    </EachChild>
  );
}
