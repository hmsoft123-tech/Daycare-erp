import { PageHeader } from "@/components/layout/PageHeader";
import { ApiClassroomsList } from "@/components/classrooms/ApiClassroomsList";

export default function ClassroomsPage() {
  return (
    <>
      <PageHeader title="Classrooms" subtitle="Branch classrooms · program · seats · teachers" />
      <ApiClassroomsList />
    </>
  );
}
