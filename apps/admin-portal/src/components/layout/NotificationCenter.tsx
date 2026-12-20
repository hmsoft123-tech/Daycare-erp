"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Loader2, Settings2, Siren } from "lucide-react";
import { toast } from "sonner";
import { NotificationPreferencesModal } from "@/components/comms/NotificationPreferencesModal";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  NOTIFICATION_HREF,
  UNREAD_POLL_MS,
  type ApiNotification,
} from "@/lib/comms-api";
import { useTenantStore } from "@/lib/tenant-store";
import { cn, formatDate } from "@/lib/utils";

/**
 * The notification bell (phase 4, every user). There is no live push: the unread
 * count is asked for when the page opens and then once a minute while the tab is visible.
 */
export function NotificationCenter() {
  const api = useApiClient();
  const router = useRouter();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const signedIn = useTenantStore((s) => s.roles.length > 0);
  const [open, setOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const countQ = useQuery({
    queryKey: ["notifications", tenantId, "unread-count"],
    queryFn: () => api.get<{ unread: number }>("/notifications/unread-count"),
    enabled: signedIn,
    refetchInterval: UNREAD_POLL_MS,
    refetchIntervalInBackground: false,
    retry: 0,
  });
  const unread = countQ.data?.unread ?? 0;

  const listQ = useQuery({
    queryKey: ["notifications", tenantId, "list"],
    queryFn: () => api.get<ApiNotification[]>("/notifications?page=0&size=20"),
    enabled: signedIn && open,
  });
  const items = listQ.data ?? [];

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["notifications", tenantId] });

  useEffect(() => {
    if (!open) return;
    refresh();
    const onPointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const openItem = async (n: ApiNotification) => {
    if (!n.read) {
      try {
        await api.post<ApiNotification>(`/notifications/${n.id}/read`);
      } catch {
        /* still open the target */
      }
      refresh();
    }
    const href = (n.type && NOTIFICATION_HREF[n.type]) || (n.studentId ? `/students/${n.studentId}` : null);
    if (href) {
      setOpen(false);
      router.push(href);
    }
  };

  const readAll = async () => {
    try {
      await api.post("/notifications/read-all");
      refresh();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not mark them as read."));
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="relative rounded-full bg-surface p-2.5 text-muted shadow-card transition hover:text-heading"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-surface">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(100vw-2rem,24rem)] overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_16px_40px_rgba(28,37,46,0.16)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div>
              <p className="text-sm font-bold text-heading">Notifications</p>
              <p className="text-[11px] text-muted">{unread ? `${unread} unread` : "All read"}</p>
            </div>
            <div className="flex gap-1">
              {unread > 0 && (
                <button type="button" onClick={() => void readAll()} className="rounded-lg p-1.5 text-muted hover:bg-bg hover:text-heading" title="Mark all as read">
                  <CheckCheck className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setPrefsOpen(true);
                }}
                className="rounded-lg p-1.5 text-muted hover:bg-bg hover:text-heading"
                title="How I get notified"
              >
                <Settings2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          <ul className="max-h-[min(70vh,26rem)] overflow-y-auto py-1">
            {listQ.isPending ? (
              <li className="flex items-center gap-2 px-4 py-6 text-sm text-muted">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </li>
            ) : listQ.isError ? (
              <li className="px-4 py-6 text-sm text-danger">{apiErrorMessage(listQ.error, "Could not load notifications.")}</li>
            ) : items.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-muted">No notifications yet.</li>
            ) : (
              items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void openItem(n)}
                    className={cn("flex w-full items-start gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-bg", !n.read && "bg-brand-50/50")}
                  >
                    {n.type === "EMERGENCY" ? (
                      <Siren className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                    ) : (
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand-500")} />
                    )}
                    <span className="min-w-0">
                      <span className={cn("block text-heading", !n.read && "font-semibold")}>{n.title || "Notification"}</span>
                      {n.body && <span className="line-clamp-2 block text-xs text-muted">{n.body}</span>}
                      {n.createdAt && <span className="block text-[11px] text-muted">{formatDate(n.createdAt, "dd MMM, HH:mm")}</span>}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      <NotificationPreferencesModal open={prefsOpen} onClose={() => setPrefsOpen(false)} />
    </div>
  );
}
