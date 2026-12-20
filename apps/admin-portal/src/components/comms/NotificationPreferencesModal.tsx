"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  NOTIFICATION_LABEL,
  NOTIFICATION_TYPES,
  type NotificationPreference,
  type NotificationType,
  type PreferencesResponse,
} from "@/lib/comms-api";
import { useTenantStore } from "@/lib/tenant-store";

type Channel = "email" | "sms" | "whatsapp";
const CHANNELS: { key: Channel; label: string }[] = [
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
  { key: "whatsapp", label: "WhatsApp" },
];

/**
 * `GET/PUT /notifications/preferences`: which notifications also go by email, SMS or
 * WhatsApp (they always appear in the bell). An empty phone removes the number, so
 * the phone is always sent back.
 */
export function NotificationPreferencesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const queryKey = ["notifications", tenantId, "preferences"];
  const { data, isPending, isError, error } = useQuery({
    queryKey,
    queryFn: () => api.get<PreferencesResponse>("/notifications/preferences"),
    enabled: open,
  });

  const [phone, setPhone] = useState("");
  const [prefs, setPrefs] = useState<Record<NotificationType, NotificationPreference>>(
    {} as Record<NotificationType, NotificationPreference>
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    setPhone(data.phone ?? "");
    const byType = Object.fromEntries((data.preferences ?? []).map((p) => [p.type, p]));
    setPrefs(
      Object.fromEntries(
        NOTIFICATION_TYPES.map((t) => [t, { type: t, email: !!byType[t]?.email, sms: !!byType[t]?.sms, whatsapp: !!byType[t]?.whatsapp }])
      ) as Record<NotificationType, NotificationPreference>
    );
  }, [data]);

  const toggle = (t: NotificationType, c: Channel) =>
    setPrefs((p) => ({ ...p, [t]: { ...p[t], type: t, [c]: !p[t]?.[c] } }));

  const save = async () => {
    setBusy(true);
    try {
      const r = await api.put<PreferencesResponse>("/notifications/preferences", {
        phone: phone.trim(),
        preferences: NOTIFICATION_TYPES.map((t) => prefs[t] ?? { type: t, email: false, sms: false, whatsapp: false }),
      });
      queryClient.setQueryData(queryKey, r);
      toast.success("Notification settings saved");
      onClose();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save your notification settings."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal open={open} onClose={busy ? () => {} : onClose} maxWidth="max-w-xl">
      <div className="border-b border-[#F1F3F5] px-6 py-5">
        <h2 className="font-heading text-lg font-bold text-heading">How I get notified</h2>
        <p className="mt-1 text-sm text-muted">Everything appears in the bell. Tick what should also reach you elsewhere.</p>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        ) : isError ? (
          <p className="text-sm text-danger">{apiErrorMessage(error, "Could not load your notification settings.")}</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Email</Label>
                <p className="mt-2 text-sm text-heading">{data?.email || "—"}</p>
              </div>
              <div>
                <Label htmlFor="prefPhone">Mobile for SMS and WhatsApp</Label>
                <Input id="prefPhone" className="mt-1" maxLength={30} placeholder="+92…" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <p className="mt-1 text-[11px] text-muted">Leave empty to remove your number.</p>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-2 text-left font-semibold">Notification</th>
                  {CHANNELS.map((c) => (
                    <th key={c.key} className="py-2 text-center font-semibold">{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5]">
                {NOTIFICATION_TYPES.map((t) => (
                  <tr key={t}>
                    <td className="py-2">{NOTIFICATION_LABEL[t]}</td>
                    {CHANNELS.map((c) => (
                      <td key={c.key} className="py-2 text-center">
                        <Checkbox
                          checked={!!prefs[t]?.[c.key]}
                          disabled={c.key !== "email" && !phone.trim()}
                          onCheckedChange={() => toggle(t, c.key)}
                          aria-label={`${NOTIFICATION_LABEL[t]} by ${c.label}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-muted">Emergencies reach everybody on every channel, whatever is ticked here.</p>
          </>
        )}
      </div>
      <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button disabled={busy || isPending || isError} onClick={() => void save()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Save
        </Button>
      </div>
    </ModalPortal>
  );
}
