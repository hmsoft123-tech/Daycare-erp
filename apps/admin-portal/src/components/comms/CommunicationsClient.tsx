"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAccess } from "@/components/security/Can";
import { CommunicationsHub } from "@/components/comms/CommunicationsHub";
import { MessagesPanel } from "@/components/comms/MessagesPanel";
import { AnnouncementsPanel } from "@/components/comms/AnnouncementsPanel";
import { ChildLeavePanel } from "@/components/comms/ChildLeavePanel";
import { TemplatesPanel } from "@/components/comms/TemplatesPanel";
import type { Capability } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const TABS: { id: string; label: string; capability: Capability }[] = [
  { id: "messages", label: "Messages", capability: "comms.messages" },
  { id: "announcements", label: "Announcements", capability: "comms.broadcast" },
  { id: "leave", label: "Children's leave", capability: "comms.childLeave" },
  { id: "texts", label: "Notification texts", capability: "comms.templates" },
  { id: "more", label: "Newsletters, PTM & calendar (demo)", capability: "family.manage" },
];

/** Communications on the API (phase 4), plus the older demo hub for what has no API yet. */
export function CommunicationsClient() {
  const access = useAccess();
  const tabs = TABS.filter((t) => access(t.capability));
  const wanted = useSearchParams().get("tab");
  const [tab, setTab] = useState(tabs[0]?.id ?? "messages");

  useEffect(() => {
    if (wanted && tabs.some((t) => t.id === wanted)) setTab(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  if (!tabs.length) return <p className="text-sm text-muted">You have no access to communication tools.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-xl px-4 py-2 text-sm font-semibold transition",
              tab === t.id ? "bg-brand-500 text-white" : "border border-[#F1F3F5] bg-white text-muted"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "messages" && <MessagesPanel />}
      {tab === "announcements" && <AnnouncementsPanel />}
      {tab === "leave" && <ChildLeavePanel />}
      {tab === "texts" && <TemplatesPanel />}
      {tab === "more" && <CommunicationsHub />}
    </div>
  );
}
