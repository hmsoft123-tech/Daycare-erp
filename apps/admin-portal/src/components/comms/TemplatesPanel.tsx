"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCan } from "@/components/security/Can";
import { LoadState } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query } from "@/lib/billing-api";
import type { ApiTemplate } from "@/lib/comms-api";
import { useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";

const COMPANY = "__company";
const codeLabel = (code: string) => code.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
/** Words in braces such as {amount} that the backend fills in. */
const placeholders = (text: string | null | undefined) => [...new Set((text ?? "").match(/\{[a-zA-Z]+\}/g) ?? [])];

/**
 * The texts of automatic notifications: `GET /notification-templates`,
 * `PUT …/{code}` to change one and `DELETE …/{code}` to go back to the system's text.
 */
export function TemplatesPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches } = useBranches();
  const canEdit = useCan("settings.school");
  const [scope, setScope] = useState(COMPANY);
  const branchId = scope === COMPANY ? undefined : scope;
  const [editing, setEditing] = useState<ApiTemplate | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const queryKey = ["notification-templates", tenantId, branchId ?? null];
  const q = useQuery({
    queryKey,
    queryFn: () => api.get<ApiTemplate[]>(`/notification-templates${query({ branchId })}`),
  });
  const rows = [...(q.data ?? [])].sort((a, b) => a.code.localeCompare(b.code));

  const edit = (t: ApiTemplate) => {
    setEditing(t);
    setTitle(t.title ?? "");
    setBody(t.body ?? "");
  };

  const save = async () => {
    if (!editing || busy || !title.trim() || !body.trim()) return;
    setBusy(true);
    try {
      await api.put<ApiTemplate>(`/notification-templates/${editing.code}${query({ branchId })}`, { title: title.trim(), body: body.trim() });
      toast.success("Text saved");
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["notification-templates", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the text."));
    } finally {
      setBusy(false);
    }
  };

  const reset = async (t: ApiTemplate) => {
    if (!window.confirm(`Go back to the original text of “${codeLabel(t.code)}”?`)) return;
    try {
      await api.delete(`/notification-templates/${t.code}${query({ branchId })}`);
      toast.success("Original text restored");
      void queryClient.invalidateQueries({ queryKey: ["notification-templates", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not restore the text."));
    }
  };

  const lost = editing ? placeholders(editing.body).filter((p) => !body.includes(p)) : [];

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-heading">Notification texts</h2>
            <p className="text-xs text-muted">
              What parents and staff receive automatically. Words in braces, such as {"{time}"}, are filled in by the system.
            </p>
          </div>
          <div className="w-56">
            <Label>Texts for</Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={COMPANY}>Whole company</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <LoadState query={q} empty={rows.length === 0}>
          <ul className="divide-y divide-[#F1F3F5]">
            {rows.map((t) => (
              <li key={t.code} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-heading">
                    {codeLabel(t.code)}
                    {t.changed && <Badge variant="info" className="ml-2">Changed</Badge>}
                  </p>
                  <p className="text-xs text-heading">{t.title}</p>
                  <p className="whitespace-pre-wrap text-xs text-muted">{t.body}</p>
                </div>
                {canEdit && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => edit(t)}>Edit</Button>
                    {t.changed && (
                      <Button size="sm" variant="ghost" title="Back to the original text" onClick={() => void reset(t)}>
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </LoadState>
      </CardContent>

      <ModalPortal open={!!editing} onClose={busy ? () => {} : () => setEditing(null)} maxWidth="max-w-xl">
        <div className="border-b border-[#F1F3F5] px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">{editing ? codeLabel(editing.code) : ""}</h2>
          {editing && placeholders(editing.body).length > 0 && (
            <p className="mt-1 text-sm text-muted">Filled in by the system: {placeholders(editing.body).join(", ")}</p>
          )}
        </div>
        <div className="space-y-4 px-6 py-5">
          <div>
            <Label htmlFor="tplTitle">Title</Label>
            <Input id="tplTitle" className="mt-1" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="tplBody">Text</Label>
            <Textarea id="tplBody" className="mt-1" rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
            {lost.length > 0 && <p className="mt-1 text-xs text-amber-700">Not used any more: {lost.join(", ")}</p>}
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
          <Button disabled={busy || !title.trim() || !body.trim()} onClick={() => void save()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Save
          </Button>
        </div>
      </ModalPortal>
    </Card>
  );
}
