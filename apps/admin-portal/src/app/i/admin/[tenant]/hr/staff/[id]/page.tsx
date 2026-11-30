import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { StaffDetailClient } from "@/components/hr/StaffDetailClient";
import { ApiStaffProfile } from "@/components/hr/staff/ApiStaffProfile";
import { getStaffById } from "@/lib/mock-service";
import { isApiStaffId } from "@/lib/hr-staff-api";

interface Props {
  params: Promise<{ id: string }>;
}

const roleLabels = {
  admin: "Administrator",
  teacher: "Teacher",
  therapist: "Therapist",
  accountant: "Accountant",
  support: "Support Staff",
  executive: "Executive",
} as const;

/** Numeric ids are HR API staff; other ids are demo records that other mock screens still link to. */
export default async function StaffDetailPage({ params }: Props) {
  const { id } = await params;
  if (isApiStaffId(id)) return <ApiStaffProfile id={id} />;

  const member = await getStaffById(id);
  if (!member) notFound();

  return (
    <>
      <PageHeader title={member.name} subtitle={roleLabels[member.role]} />
      <StaffDetailClient member={member} />
    </>
  );
}
