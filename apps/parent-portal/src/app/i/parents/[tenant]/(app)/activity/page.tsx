"use client";

import { PageTitle } from "@/components/api/ui";
import { ChildScope } from "@/components/api/ChildScope";
import { TodayCard } from "@/components/api/AttendanceView";
import { CareTab } from "@/components/api/child/CareTabs";

export default function ActivityPage() {
  return (
    <ChildScope header={<PageTitle title="Activity" subtitle="Today's check-in, and meals, naps and care notes from the classroom" />}>
      {(child) => (
        <>
          <TodayCard child={child} />
          <CareTab studentId={child.studentId} />
        </>
      )}
    </ChildScope>
  );
}
