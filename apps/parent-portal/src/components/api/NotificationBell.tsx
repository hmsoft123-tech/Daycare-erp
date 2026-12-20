"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Loader2, Settings } from "lucide-react";
import { cn } from "@kinder-pilot/ui";
import { api, apiErrorMessage } from "@/lib/api";
import {
  formatDateTime,
  NOTIFICATION_LABEL,
  notificationHref,
  UNREAD_POLL_MS,
  type AppNotification,
} from "@/lib/parent-api";

/** Unread count polled about once a minute (no live push), and the latest notifications on open. */
export function NotificationBell() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const unread = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: () => api.get<{ unread: number }>("/notifications/unread-count"),
    refetchInterval: UNREAD_POLL_MS,
    refetchOnWindowFocus: true,
    retry: 0,
  });
  const list = useQuery({
    queryKey: ["notifications", "list"],
    queryFn: () => api.get<AppNotification[]>("/notifications?page=0&size=20"),
    enabled: open,
    retry: 0,
  });
  const count = unread.data?.unread ?? 0;

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const reload = () => void queryClient.invalidateQueries({ queryKey: ["notifications"] });

  const openOne = async (n: AppNotification) => {
    setOpen(false);
    if (!n.read) {
      try {
        await api.post(`/notifications/${n.id}/read`);
      } catch {
        /* still open it */
      }
      reload();
    }
    router.push(notificationHref(n.type, n.studentId));
  };

  const readAll = async () => {
    try {
      await api.post("/notifications/read-all");
    } finally {
      reload();
    }
  };

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-full p-2 text-muted hover:bg-bg"
        aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white ring-2 ring-surface">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-black/[0.06] bg-surface shadow-[0_12px_40px_rgba(31,41,51,0.14)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-bold text-heading">Notifications</p>
            <div className="flex items-center gap-1">
              {count > 0 && (
                <button type="button" onClick={() => void readAll()} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-brand-600 hover:bg-brand-50">
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
              <button
                type="button"
                aria-label="Notification settings"
                onClick={() => {
                  setOpen(false);
                  router.push("/settings");
                }}
                className="rounded-lg p-1 text-muted hover:bg-bg"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {list.isPending ? (
              <p className="flex items-center gap-2 p-3 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
            ) : list.isError ? (
              <p className="p-3 text-sm text-danger">{apiErrorMessage(list.error, "Could not load notifications.")}</p>
            ) : !list.data?.length ? (
              <p className="p-3 text-sm text-muted">No notifications yet.</p>
            ) : (
              <ul className="space-y-1">
                {list.data.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => void openOne(n)}
                      className={cn("w-full rounded-xl px-3 py-2.5 text-left hover:bg-bg", !n.read && "bg-brand-50/60")}
                    >
                      <p className={cn("text-sm text-heading", !n.read && "font-bold")}>
                        {n.type === "EMERGENCY" && <span className="mr-1 text-danger">●</span>}
                        {n.title || (n.type ? NOTIFICATION_LABEL[n.type] : "Notification")}
                      </p>
                      {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{n.body}</p>}
                      <p className="mt-1 text-[10px] text-muted">{formatDateTime(n.createdAt)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
