"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Megaphone, Siren } from "lucide-react";
import { Button, Card, LoadState, Pill } from "@/components/api/ui";
import { api, apiErrorMessage } from "@/lib/api";
import { formatDateTime, type AppNotification } from "@/lib/parent-api";

const SIZE = 50;

/** School and classroom announcements: notifications of type ANNOUNCEMENT or EMERGENCY. */
export function NoticesView() {
  const queryClient = useQueryClient();
  const [pages, setPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["notifications", "notices", pages],
    queryFn: async () => {
      // The type parameter repeats for each type.
      const list: AppNotification[] = [];
      for (let p = 0; p < pages; p += 1) {
        const page = await api.get<AppNotification[]>(`/notifications?type=ANNOUNCEMENT&type=EMERGENCY&page=${p}&size=${SIZE}`);
        list.push(...page);
        if (page.length < SIZE) return { list, more: false };
      }
      return { list, more: true };
    },
  });
  const list = q.data?.list ?? [];

  const markRead = async (n: AppNotification) => {
    setError(null);
    try {
      await api.post(`/notifications/${n.id}/read`);
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      setError(apiErrorMessage(e, "Could not mark it as read."));
    }
  };

  return (
    <Card title="Announcements" hint="From the school and your child's classroom.">
      {error && <p className="mb-2 text-xs text-danger">{error}</p>}
      <LoadState q={q} empty={!list.length} emptyText="No announcements yet.">
        <ul className="space-y-2">
          {list.map((n) => {
            const emergency = n.type === "EMERGENCY";
            const Icon = emergency ? Siren : Megaphone;
            return (
              <li key={n.id} className={`rounded-xl border p-3 ${emergency ? "border-danger/40 bg-soft-red" : n.read ? "border-border" : "border-brand-300"}`}>
                <div className="flex items-start gap-3">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${emergency ? "text-danger" : "text-brand-500"}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-heading">{n.title}</p>
                      <div className="flex items-center gap-1.5">
                        {emergency && <Pill tone="danger">Emergency</Pill>}
                        {!n.read && <Pill tone="brand">New</Pill>}
                      </div>
                    </div>
                    {n.body && <p className="mt-1 whitespace-pre-wrap text-sm text-heading">{n.body}</p>}
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted">{formatDateTime(n.createdAt)}</span>
                      {!n.read && (
                        <button type="button" className="text-[11px] font-bold text-brand-600" onClick={() => void markRead(n)}>
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </LoadState>
      {q.data?.more && (
        <div className="mt-3">
          <Button size="sm" variant="outline" loading={q.isFetching} onClick={() => setPages((p) => p + 1)}>
            Show older
          </Button>
        </div>
      )}
    </Card>
  );
}
