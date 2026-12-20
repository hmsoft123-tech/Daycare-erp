"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChildChips, LoadState, useHome } from "@/components/api/ui";
import type { HomeChild } from "@/lib/parent-api";

type Props = {
  /** Shown above the child tabs (page title, sub-navigation). */
  header?: React.ReactNode;
  emptyText?: string;
  children: (child: HomeChild) => React.ReactNode;
};

/**
 * Lets the parent pick one of their children (`?child=<id>`, first child by default) and
 * renders the page for that child. The list comes from `GET /parent/home`.
 */
export function ChildScope(props: Props) {
  return (
    <Suspense fallback={props.header}>
      <ChildScopeInner {...props} />
    </Suspense>
  );
}

function ChildScopeInner({ header, emptyText, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const home = useHome();
  const list = home.data?.children ?? [];
  const wanted = Number(params.get("child"));
  const child = list.find((c) => c.studentId === wanted) ?? list[0];

  const pick = (id: number) => {
    const next = new URLSearchParams(params.toString());
    next.set("child", String(id));
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {header}
      <LoadState q={home} empty={!child} emptyText={emptyText ?? "No children are linked to your account yet. Please ask the school office."}>
        {child && (
          <>
            <ChildChips items={list} value={child.studentId} onChange={pick} />
            {/* key: a new child starts with fresh local state (filters, open rows) */}
            <div key={child.studentId} className="space-y-4">
              {children(child)}
            </div>
          </>
        )}
      </LoadState>
    </div>
  );
}

/** Every linked child, one section each (for lists that are short per child). */
export function EachChild({ header, emptyText, children }: Props) {
  const home = useHome();
  const list = home.data?.children ?? [];
  return (
    <div className="space-y-4 md:space-y-6">
      {header}
      <LoadState q={home} empty={!list.length} emptyText={emptyText ?? "No children are linked to your account yet. Please ask the school office."}>
        {list.map((c) => (
          <div key={c.studentId} className="space-y-2">
            {list.length > 1 && <h2 className="text-xs font-bold uppercase tracking-wide text-muted">{c.name}</h2>}
            {children(c)}
          </div>
        ))}
      </LoadState>
    </div>
  );
}
