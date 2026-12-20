"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Avatar, LoadState, PageTitle, Pill, useHome } from "@/components/api/ui";
import { moneyByCurrency, STATUS_LABEL } from "@/lib/parent-api";

export default function ParentChildrenPage() {
  const home = useHome();
  const children = home.data?.children ?? [];

  return (
    <div className="space-y-4 md:space-y-6">
      <PageTitle title="My children" subtitle="Health, daily care, progress, forms, documents and pickup" />
      <LoadState q={home} empty={!children.length} emptyText="No children are linked to your account yet. Please contact the school office.">
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          {children.map((c) => {
            const owed = moneyByCurrency(c.outstanding);
            return (
              <li key={c.studentId}>
                <Link href={`/children/${c.studentId}`} className="flex items-center gap-3 rounded-2xl bg-surface p-4 shadow-card hover:bg-bg">
                  <Avatar id={c.studentId} name={c.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-heading">{c.name}</p>
                    <p className="truncate text-xs text-muted">{[c.classroom, c.studentCode].filter(Boolean).join(" · ") || "—"}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {c.status && <Pill tone={c.status === "ACTIVE" ? "success" : "default"}>{STATUS_LABEL[c.status] ?? c.status}</Pill>}
                      {owed && <Pill tone="warning">{owed} due</Pill>}
                      {(c.policiesToAnswer?.length ?? 0) > 0 && <Pill tone="brand">Forms to answer</Pill>}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      </LoadState>
    </div>
  );
}
