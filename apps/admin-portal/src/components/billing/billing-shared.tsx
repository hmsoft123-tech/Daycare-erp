"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { PAGE_SIZE } from "@/lib/billing-api";
import type { ApiStudent } from "@/lib/students-api";
import { useTenantStore } from "@/lib/tenant-store";

/** Previous / next for `page` + `size` lists. A full page means there may be more. */
export function Pager({ page, count, onPage }: { page: number; count: number; onPage: (p: number) => void }) {
  if (page === 0 && count < PAGE_SIZE) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-xs text-muted">
      <Button size="sm" variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span>Page {page + 1}</span>
      <Button size="sm" variant="outline" disabled={count < PAGE_SIZE} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

export function LoadState({
  query,
  empty,
  emptyText = "Nothing here yet.",
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  empty: boolean;
  emptyText?: string;
  children: React.ReactNode;
}) {
  if (query.isPending)
    return (
      <p className="flex items-center gap-2 py-6 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </p>
    );
  if (query.isError)
    return (
      <div className="flex items-center gap-3 py-4 text-sm">
        <span className="text-danger">{apiErrorMessage(query.error, "Could not load this list.")}</span>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  if (empty) return <p className="py-6 text-center text-sm text-muted">{emptyText}</p>;
  return <>{children}</>;
}

/** Student names for lists that only carry `studentId`. Missing names fall back to the id. */
export function useStudentNames(branchId?: string | null) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { data } = useQuery({
    queryKey: ["student-names", tenantId, branchId ?? null],
    queryFn: () => api.get<ApiStudent[]>(branchId ? `/students?branchId=${encodeURIComponent(branchId)}` : "/students"),
    staleTime: 5 * 60_000,
    retry: 0,
  });
  const names = new Map((data ?? []).map((s) => [s.id, [s.firstName, s.lastName].filter(Boolean).join(" ") || s.studentCode || `#${s.id}`]));
  return (id: number | null | undefined) => (id == null ? "—" : names.get(id) ?? `Student #${id}`);
}

export function StudentLink({ id, name }: { id: number | null | undefined; name: string }) {
  if (id == null) return <>{name}</>;
  return (
    <Link href={`/students/${id}`} className="font-medium text-brand-600 hover:underline">
      {name}
    </Link>
  );
}
