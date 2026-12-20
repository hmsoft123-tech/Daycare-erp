"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Megaphone, Siren } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadState, Pager } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { PAGE_SIZE, query } from "@/lib/billing-api";
import {
  AUDIENCE_LABEL,
  type ApiBroadcast,
  type Audience,
  type BroadcastRequest,
  type BroadcastStatus,
} from "@/lib/comms-api";
import type { ApiClassroom } from "@/lib/students-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { cn, formatDate } from "@/lib/utils";

const COMPANY = "__company";
const NO_CLASS = "__all";

/**
 * Announcements (BROADCAST_SEND): `POST /broadcasts` to parents, staff or everyone in
 * the company, a branch or one classroom; the list, and who received and read each one.
 * An emergency goes to everybody on every channel, also at night, so it is confirmed first.
 */
export function AnnouncementsPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchFilter = useBranchFilter() ?? null;
  const { branches } = useBranches();

  const [scope, setScope] = useState(branchFilter ?? COMPANY);
  const [classroom, setClassroom] = useState(NO_CLASS);
  const [audience, setAudience] = useState<Audience>("PARENTS");
  const [emergency, setEmergency] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const [statusId, setStatusId] = useState<number | null>(null);

  useEffect(() => setScope(branchFilter ?? COMPANY), [branchFilter]);
  const branchId = scope === COMPANY ? undefined : scope;

  const classroomsQ = useQuery({
    queryKey: ["classrooms", tenantId, branchId],
    queryFn: () => api.get<ApiClassroom[]>(`/hierarchy/branches/${encodeURIComponent(branchId ?? "")}/classrooms`),
    enabled: !!branchId,
    retry: 0,
  });

  const listQ = useQuery({
    queryKey: ["broadcasts", tenantId, branchFilter, page],
    queryFn: () => api.get<ApiBroadcast[]>(`/broadcasts${query({ branchId: branchFilter, page, size: PAGE_SIZE })}`),
  });
  const rows = listQ.data ?? [];

  const statusQ = useQuery({
    queryKey: ["broadcast-status", statusId],
    queryFn: () => api.get<BroadcastStatus>(`/broadcasts/${statusId}`),
    enabled: statusId != null,
  });

  const target = [
    AUDIENCE_LABEL[audience].toLowerCase(),
    classroom !== NO_CLASS
      ? `in ${classroomsQ.data?.find((c) => String(c.id) === classroom)?.name ?? "the classroom"}`
      : branchId
        ? `of ${branchLabel(branches, branchId)}`
        : "of the whole company",
  ].join(" ");

  const review = () => {
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = "Required";
    if (!body.trim()) next.body = "Required";
    setErrors(next);
    if (!Object.keys(next).length) setConfirming(true);
  };

  const send = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const req: BroadcastRequest = {
        branchId,
        classroomId: classroom === NO_CLASS ? undefined : Number(classroom),
        audience,
        emergency,
        title: title.trim(),
        body: body.trim(),
      };
      const r = await api.post<ApiBroadcast>("/broadcasts", req);
      toast.success(`Sent to ${r?.recipients ?? 0} people`);
      setConfirming(false);
      setTitle("");
      setBody("");
      setEmergency(false);
      void queryClient.invalidateQueries({ queryKey: ["broadcasts", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not send the announcement."));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-heading">
            <Megaphone className="h-4 w-4 text-brand-500" />
            New announcement
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>To</Label>
              <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((a) => (
                    <SelectItem key={a} value={a}>{AUDIENCE_LABEL[a]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Where</Label>
              <Select
                value={scope}
                onValueChange={(v) => {
                  setScope(v);
                  setClassroom(NO_CLASS);
                }}
              >
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={COMPANY}>Whole company</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Classroom</Label>
              <Select value={classroom} onValueChange={setClassroom} disabled={!branchId}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CLASS}>All classrooms</SelectItem>
                  {(classroomsQ.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name ?? c.code ?? `#${c.id}`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="bcTitle">Title</Label>
            <Input id="bcTitle" className="mt-1" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
            {errors.title && <p className="mt-1 text-xs text-danger">{errors.title}</p>}
          </div>
          <div>
            <Label htmlFor="bcBody">Message</Label>
            <Textarea id="bcBody" className="mt-1" rows={4} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
            {errors.body && <p className="mt-1 text-xs text-danger">{errors.body}</p>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className={cn("flex items-center gap-2 text-sm", emergency ? "font-semibold text-danger" : "text-heading")}>
              <Switch checked={emergency} onCheckedChange={setEmergency} />
              Emergency: every channel, also during quiet hours
            </label>
            <Button variant={emergency ? "destructive" : "default"} onClick={review}>
              {emergency && <Siren className="h-4 w-4" />}
              Review and send
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="font-semibold text-heading">Sent announcements</h2>
          <LoadState query={listQ} empty={rows.length === 0} emptyText="No announcements yet.">
            <ul className="space-y-2">
              {rows.map((b) => (
                <li key={b.id} className="rounded-xl border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-heading">
                        {b.emergency && <Badge variant="danger" className="mr-2">Emergency</Badge>}
                        {b.title}
                      </p>
                      <p className="text-xs text-muted">
                        {AUDIENCE_LABEL[b.audience ?? "EVERYONE"]} ·{" "}
                        {b.branchId != null ? branchLabel(branches, String(b.branchId)) : "Whole company"}
                        {b.classroomId != null && ` · classroom #${b.classroomId}`} · {b.recipients} people
                        {b.createdBy && ` · by ${b.createdBy}`}
                        {b.createdAt && ` · ${formatDate(b.createdAt, "dd MMM yyyy, HH:mm")}`}
                      </p>
                      {b.body && <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-heading">{b.body}</p>}
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setStatusId(b.id)}>
                      Delivery
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <Pager page={page} count={rows.length} onPage={setPage} />
          </LoadState>
        </CardContent>
      </Card>

      <ModalPortal open={confirming} onClose={busy ? () => {} : () => setConfirming(false)} closeOnBackdrop={!busy}>
        <div className="space-y-2 px-6 py-5">
          <h2 className={cn("font-heading text-lg font-bold", emergency ? "text-danger" : "text-heading")}>
            {emergency ? "Are you sure? This is an emergency message" : "Send this announcement?"}
          </h2>
          <p className="text-sm text-muted">To all {target}.</p>
          {emergency && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              It goes to everybody by app, email, SMS and WhatsApp at once, also at night, whatever their settings.
            </p>
          )}
          <p className="pt-2 font-semibold text-heading">{title}</p>
          <p className="whitespace-pre-wrap text-sm text-heading">{body}</p>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Back</Button>
          <Button variant={emergency ? "destructive" : "default"} disabled={busy} onClick={() => void send()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {emergency ? "Yes, send the emergency message" : "Send"}
          </Button>
        </div>
      </ModalPortal>

      <ModalPortal open={statusId != null} onClose={() => setStatusId(null)}>
        <div className="border-b border-[#F1F3F5] px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">{statusQ.data?.broadcast?.title ?? "Delivery"}</h2>
          <p className="mt-1 text-sm text-muted">Who received and read it.</p>
        </div>
        <div className="space-y-3 px-6 py-5 text-sm">
          {statusQ.isPending ? (
            <p className="flex items-center gap-2 text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
          ) : statusQ.isError ? (
            <p className="text-danger">{apiErrorMessage(statusQ.error, "Could not load the delivery status.")}</p>
          ) : statusQ.data ? (
            <>
              <p>
                <span className="font-semibold text-heading">{statusQ.data.readInApp}</span> of{" "}
                {statusQ.data.broadcast?.recipients ?? "?"} read it in the app.
              </p>
              {(statusQ.data.deliveries ?? []).length === 0 ? (
                <p className="text-muted">Nothing was sent by email, SMS or WhatsApp.</p>
              ) : (
                <table className="w-full">
                  <thead className="text-xs uppercase text-muted">
                    <tr>
                      <th className="py-1 text-left">Channel</th>
                      <th className="py-1 text-left">Status</th>
                      <th className="py-1 text-right">Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(statusQ.data.deliveries ?? []).map((d) => (
                      <tr key={`${d.channel}-${d.status}`}>
                        <td className="py-1">{d.channel === "WHATSAPP" ? "WhatsApp" : d.channel === "SMS" ? "SMS" : "Email"}</td>
                        <td className="py-1">
                          <Badge variant={d.status === "SENT" ? "success" : d.status === "FAILED" ? "danger" : "warning"}>
                            {d.status.toLowerCase()}
                          </Badge>
                        </td>
                        <td className="py-1 text-right">{d.deliveries}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          ) : null}
        </div>
        <div className="flex justify-end border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" onClick={() => setStatusId(null)}>Close</Button>
        </div>
      </ModalPortal>
    </div>
  );
}
