import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { CommunicationsClient } from "@/components/comms/CommunicationsClient";

export default function CommunicationsPage() {
  return (
    <>
      <PageHeader title="Communications" subtitle="Parent messages, announcements, children's leave and notification texts" />
      <Suspense>
        <CommunicationsClient />
      </Suspense>
    </>
  );
}
