"use client";

import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { NoticesView } from "@/components/api/NoticesView";

export default function SchoolNoticesPage() {
  const header = <SchoolPageHeader title="Notices" subtitle="School and classroom announcements" />;
  return (
    <div className="space-y-4 md:space-y-6">
      {header}
      <NoticesView />
    </div>
  );
}
