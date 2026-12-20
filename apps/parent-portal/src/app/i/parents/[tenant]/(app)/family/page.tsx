"use client";

import { PageTitle } from "@/components/api/ui";
import { ChildScope } from "@/components/api/ChildScope";
import { FamilyView } from "@/components/api/FamilyView";

export default function FamilyPage() {
  return (
    <ChildScope header={<PageTitle title="Family and pickup" subtitle="Contacts and who may collect each child" />}>
      {(child) => <FamilyView child={child} />}
    </ChildScope>
  );
}
