"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAccess } from "@/components/security/Can";
import { LeaveHub } from "@/components/hr/LeaveHub";
import { LeaveTypesPanel, SubstitutesPanel } from "@/components/hr/people/LeaveSetupPanels";

export function LeavePageTabs() {
  const canPeople = useAccess()("hr.people");
  if (!canPeople) return <LeaveHub />;
  return (
    <Tabs defaultValue="requests">
      <TabsList>
        <TabsTrigger value="requests">Requests</TabsTrigger>
        <TabsTrigger value="cover">Cover</TabsTrigger>
        <TabsTrigger value="types">Leave types</TabsTrigger>
      </TabsList>
      <TabsContent value="requests" className="mt-4">
        <LeaveHub />
      </TabsContent>
      <TabsContent value="cover" className="mt-4">
        <SubstitutesPanel />
      </TabsContent>
      <TabsContent value="types" className="mt-4">
        <LeaveTypesPanel />
      </TabsContent>
    </Tabs>
  );
}
