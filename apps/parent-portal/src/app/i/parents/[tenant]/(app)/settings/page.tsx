"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Field, inputClass, LoadState, Notice, PageTitle } from "@/components/api/ui";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { useParentAuth } from "@/lib/auth-store";
import { api, apiErrorMessage } from "@/lib/api";
import {
  NOTIFICATION_LABEL,
  NOTIFICATION_TYPES,
  type NotificationPreference,
  type NotificationType,
  type PreferencesResponse,
} from "@/lib/parent-api";

type Channel = "email" | "sms" | "whatsapp";
const CHANNELS: { id: Channel; label: string }[] = [
  { id: "email", label: "Email" },
  { id: "sms", label: "SMS" },
  { id: "whatsapp", label: "WhatsApp" },
];

export default function ParentSettingsPage() {
  const session = useParentAuth((s) => s.session);
  return (
    <div className="space-y-4 md:space-y-6">
      <PageTitle title="Settings" subtitle={session?.email ? `Signed in as ${session.email}` : "Notifications, password and appearance"} />

      <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface px-4 py-3.5 shadow-card">
        <div>
          <p className="text-sm font-bold text-heading">Appearance</p>
          <p className="text-xs text-muted">Light or dark mode</p>
        </div>
        <ThemeToggle showLabel />
      </div>

      <NotificationSettings />
      <PasswordForm />
    </div>
  );
}

function NotificationSettings() {
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ["notification-preferences"], queryFn: () => api.get<PreferencesResponse>("/notifications/preferences") });
  const [phone, setPhone] = useState("");
  const [prefs, setPrefs] = useState<Record<NotificationType, Record<Channel, boolean>>>(
    () => Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, { email: false, sms: false, whatsapp: false }])) as Record<NotificationType, Record<Channel, boolean>>
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!q.data) return;
    setPhone(q.data.phone ?? "");
    const next = Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, { email: false, sms: false, whatsapp: false }])) as Record<NotificationType, Record<Channel, boolean>>;
    for (const p of q.data.preferences ?? []) {
      if (next[p.type]) next[p.type] = { email: !!p.email, sms: !!p.sms, whatsapp: !!p.whatsapp };
    }
    setPrefs(next);
  }, [q.data]);

  const save = async () => {
    if (phone && !/^\+?[\d\s-]{6,20}$/.test(phone.trim())) return setMessage({ tone: "error", text: "Check the phone number." });
    setSaving(true);
    setMessage(null);
    try {
      const preferences: NotificationPreference[] = NOTIFICATION_TYPES.map((type) => ({ type, ...prefs[type] }));
      // An empty phone removes the number, so it is always sent back.
      const r = await api.put<PreferencesResponse>("/notifications/preferences", { phone: phone.trim(), preferences });
      queryClient.setQueryData(["notification-preferences"], r);
      setMessage({ tone: "success", text: "Saved." });
    } catch (e) {
      setMessage({ tone: "error", text: apiErrorMessage(e, "Could not save.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Notifications" hint="You always see notifications in the app. Choose what else reaches you, and how.">
      <LoadState q={q}>
        <div className="max-w-xs">
          <Field label="Mobile number for SMS and WhatsApp" hint="Leave empty to get no texts.">
            <input className={inputClass} inputMode="tel" maxLength={30} placeholder="+92 300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[360px] text-sm">
            <thead>
              <tr className="text-left text-[11px] text-muted">
                <th className="pb-2 font-semibold">About</th>
                {CHANNELS.map((c) => (
                  <th key={c.id} className="pb-2 text-center font-semibold">{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {NOTIFICATION_TYPES.map((t) => (
                <tr key={t} className="border-t border-border">
                  <td className="py-2 text-heading">{NOTIFICATION_LABEL[t]}</td>
                  {CHANNELS.map((c) => (
                    <td key={c.id} className="py-2 text-center">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--color-brand-500)]"
                        aria-label={`${NOTIFICATION_LABEL[t]} by ${c.label}`}
                        checked={prefs[t][c.id]}
                        disabled={c.id !== "email" && !phone.trim()}
                        onChange={(e) => setPrefs({ ...prefs, [t]: { ...prefs[t], [c.id]: e.target.checked } })}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
        <Button className="mt-3" loading={saving} onClick={() => void save()}>Save</Button>
      </LoadState>
    </Card>
  );
}

function PasswordForm() {
  const [oldPassword, setOld] = useState("");
  const [newPassword, setNew] = useState("");
  const [again, setAgain] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const save = async () => {
    if (!oldPassword || !newPassword) return setMessage({ tone: "error", text: "Fill in both passwords." });
    if (newPassword !== again) return setMessage({ tone: "error", text: "The new passwords are not the same." });
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.message || data.error || "Could not change the password.");
      setOld("");
      setNew("");
      setAgain("");
      setMessage({ tone: "success", text: "Password changed." });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Password" hint="At least 10 characters, with three of: lowercase, uppercase, numbers, symbols.">
      <div className="grid max-w-2xl gap-3 sm:grid-cols-3">
        <Field label="Current password"><input type="password" autoComplete="current-password" className={inputClass} value={oldPassword} onChange={(e) => setOld(e.target.value)} /></Field>
        <Field label="New password"><input type="password" autoComplete="new-password" className={inputClass} value={newPassword} onChange={(e) => setNew(e.target.value)} /></Field>
        <Field label="New password again"><input type="password" autoComplete="new-password" className={inputClass} value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
      </div>
      {message && <div className="mt-3 max-w-2xl"><Notice tone={message.tone}>{message.text}</Notice></div>}
      <Button className="mt-3" loading={saving} onClick={() => void save()}>Change password</Button>
    </Card>
  );
}
