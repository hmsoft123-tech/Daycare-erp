"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@kinder-pilot/ui";
import { Avatar, LoadState, Pill, useHome } from "@/components/api/ui";
import { CareTab, HealthTab } from "@/components/api/child/CareTabs";
import { ConsentsTab, DocumentsTab, ProgressTab } from "@/components/api/child/RecordTabs";
import { PickupTab } from "@/components/api/child/PickupTab";
import { STATUS_LABEL } from "@/lib/parent-api";

const TABS = [
  { id: "today", label: "Daily care" },
  { id: "health", label: "Health" },
  { id: "progress", label: "Progress" },
  { id: "consents", label: "Forms" },
  { id: "documents", label: "Documents" },
  { id: "pickup", label: "Pickup" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** One child: daily care, health and medicine, progress, forms to sign, documents and pickup. */
export function ChildProfile({ childId }: { childId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const home = useHome();
  const id = Number(childId);
  const child = home.data?.children?.find((c) => c.studentId === id);
  const tab = (TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "today") as TabId;

  const setTab = (t: TabId) => {
    const next = new URLSearchParams(params.toString());
    next.set("tab", t);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <Link href="/children" className="inline-flex items-center gap-1 text-xs font-bold text-brand-600">
        <ArrowLeft className="h-3.5 w-3.5" />
        My children
      </Link>

      <LoadState q={home} empty={!child} emptyText="This child is not linked to your account.">
        {child && (
          <>
            <section className="flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-card sm:p-5">
              <Avatar id={child.studentId} name={child.name} size="lg" />
              <div className="min-w-0">
                <h1 className="font-heading text-xl font-bold text-heading md:text-2xl">{child.name}</h1>
                <p className="text-sm text-muted">{[child.classroom, child.studentCode].filter(Boolean).join(" · ")}</p>
                {child.status && (
                  <Pill className="mt-1" tone={child.status === "ACTIVE" ? "success" : "default"}>
                    {STATUS_LABEL[child.status] ?? child.status}
                  </Pill>
                )}
              </div>
            </section>

            <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "shrink-0 rounded-xl px-3 py-2 text-sm font-semibold transition",
                    tab === t.id ? "bg-brand-500 text-white" : "bg-surface text-muted shadow-card hover:text-heading"
                  )}
                >
                  {t.label}
                  {t.id === "consents" && (child.policiesToAnswer?.length ?? 0) > 0 && (
                    <span className="ml-1.5 rounded-full bg-white/80 px-1.5 text-[10px] font-bold text-brand-600">{child.policiesToAnswer?.length}</span>
                  )}
                </button>
              ))}
            </nav>

            {tab === "today" && <CareTab studentId={id} />}
            {tab === "health" && <HealthTab studentId={id} />}
            {tab === "progress" && <ProgressTab studentId={id} />}
            {tab === "consents" && <ConsentsTab studentId={id} toAnswer={child.policiesToAnswer ?? []} />}
            {tab === "documents" && <DocumentsTab studentId={id} childName={child.name} />}
            {tab === "pickup" && <PickupTab studentId={id} childName={child.name} />}
          </>
        )}
      </LoadState>
    </div>
  );
}
