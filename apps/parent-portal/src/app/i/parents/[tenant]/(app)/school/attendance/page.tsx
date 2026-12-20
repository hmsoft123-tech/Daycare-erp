"use client";

import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";
import { ChildScope } from "@/components/api/ChildScope";
import { AttendanceView } from "@/components/api/AttendanceView";

export default function SchoolAttendancePage() {
  const header = <SchoolPageHeader title="Attendance" subtitle="Check-in and check-out times, absences and leave, month by month" />;
  return <ChildScope header={header}>{(child) => <AttendanceView child={child} />}</ChildScope>;
}
