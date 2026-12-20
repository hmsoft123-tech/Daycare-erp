"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAccess } from "@/components/security/Can";
import { QueryState, when } from "@/components/hr/people/shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { branchStaffPath, type ApiBranchStaff } from "@/lib/branch-staff-api";
import type { ChecklistItem, PanelScore, PanelScores } from "@/lib/hr-people-api";
import { useTenantStore } from "@/lib/tenant-store";

const DEFAULT_CRITERIA = ["Subject knowledge", "Communication", "Child care", "Classroom demo"];

/**
 * Interview panel (phase 5): HR picks the panel members, each member fills in their own
 * score sheet (1 to 10 per criterion), and HR sees everyone's scores with the average.
 */
export function InterviewPanel({ interviewId, branchId }: { interviewId: number; branchId?: string | null }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canManage = useAccess()("hr.recruitmentManage");
  const [open, setOpen] = useState(false);
  const scoresKey = ["hr-panel", tenantId, interviewId];
  const scores = useQuery({
    queryKey: scoresKey,
    queryFn: () => api.get<PanelScores[]>(`/hr/recruitment/interviews/${interviewId}/scores`),
    enabled: open && canManage,
    retry: 0,
  });

  return (
    <div className="mt-2">
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(!open)}>
        <Users className="h-3.5 w-3.5" />
        {open ? "Hide panel" : "Panel scores"}
      </Button>
      {open && (
        <div className="mt-2 space-y-3 rounded-xl bg-bg p-3">
          {canManage && <PanelPicker interviewId={interviewId} branchId={branchId} current={scores.data ?? []} onSaved={(r) => queryClient.setQueryData(scoresKey, r)} />}
          {canManage && (
            <QueryState q={scores} empty={!scores.data?.length} emptyText="No panel members yet.">
              <ul className="space-y-2">
                {(scores.data ?? []).map((p) => (
                  <li key={p.userId} className="rounded-lg bg-surface p-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-heading">{p.name}</span>
                      {p.scores.length ? <Badge variant="secondary">Average {p.average != null ? p.average.toFixed(1) : "—"}</Badge> : <Badge variant="warning">Not scored</Badge>}
                    </div>
                    {p.scores.map((s) => (
                      <p key={s.criterion} className="mt-0.5 text-muted">
                        {s.criterion}: <span className="text-heading">{s.score}</span>
                        {s.comment ? ` · ${s.comment}` : ""}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            </QueryState>
          )}
          <MyScoreSheet interviewId={interviewId} mine={undefined} onSaved={(r) => queryClient.setQueryData(scoresKey, r)} />
        </div>
      )}
    </div>
  );
}

function PanelPicker({
  interviewId,
  branchId,
  current,
  onSaved,
}: {
  interviewId: number;
  branchId?: string | null;
  current: PanelScores[];
  onSaved: (r: PanelScores[]) => void;
}) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const accounts = useQuery({
    queryKey: ["branch-staff", tenantId, branchId ?? null],
    queryFn: () => api.get<ApiBranchStaff[]>(branchStaffPath(branchId ?? "")),
    enabled: !!branchId,
    retry: 0,
  });
  const currentIds = current.map((p) => p.userId).join();
  useEffect(() => setChosen(new Set(current.map((p) => p.userId))), [currentIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const people = accounts.data ?? [];
  const name = (a: ApiBranchStaff) => a.fullName || [a.firstName, a.lastName].filter(Boolean).join(" ") || a.username || `User ${a.id}`;

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.put<PanelScores[]>(`/hr/recruitment/interviews/${interviewId}/panel`, { userIds: [...chosen] });
      onSaved(r ?? []);
      toast.success("Panel saved");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the panel."));
    } finally {
      setSaving(false);
    }
  };

  if (!branchId) return <p className="text-xs text-muted">The candidate has no branch, so panel members cannot be listed.</p>;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-muted">Panel members</p>
      {accounts.isPending ? (
        <p className="text-xs text-muted">Loading accounts…</p>
      ) : accounts.isError ? (
        <p className="text-xs text-danger">{apiErrorMessage(accounts.error, "Could not list the branch's accounts.")}</p>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {people
            .filter((a) => a.active !== false)
            .map((a) => (
              <label key={a.id} className="flex items-center gap-1.5 text-xs text-heading">
                <Checkbox
                  checked={chosen.has(a.id)}
                  onCheckedChange={(v) => {
                    const next = new Set(chosen);
                    if (v) next.add(a.id);
                    else next.delete(a.id);
                    setChosen(next);
                  }}
                />
                {name(a)}
              </label>
            ))}
        </div>
      )}
      <Button size="sm" variant="outline" className="mt-2" disabled={saving || accounts.isPending} onClick={() => void save()}>
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        Save panel
      </Button>
    </div>
  );
}

function MyScoreSheet({ interviewId, mine, onSaved }: { interviewId: number; mine?: PanelScore[]; onSaved: (r: PanelScores[]) => void }) {
  const api = useApiClient();
  const [rows, setRows] = useState<{ criterion: string; score: string; comment: string }[]>(
    (mine?.length ? mine.map((s) => s.criterion) : DEFAULT_CRITERIA).map((c) => ({
      criterion: c,
      score: String(mine?.find((s) => s.criterion === c)?.score ?? ""),
      comment: mine?.find((s) => s.criterion === c)?.comment ?? "",
    }))
  );
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const scores = rows
      .filter((r) => r.criterion.trim() && r.score !== "")
      .map((r) => ({ criterion: r.criterion.trim(), score: Number(r.score), comment: r.comment.trim() || undefined }));
    if (!scores.length) return toast.error("Give at least one score.");
    if (scores.some((s) => !Number.isInteger(s.score) || s.score < 1 || s.score > 10)) return toast.error("Scores are whole numbers from 1 to 10.");
    setSaving(true);
    try {
      const r = await api.put<PanelScores[]>(`/hr/recruitment/interviews/${interviewId}/scores/mine`, { scores });
      onSaved(r ?? []);
      toast.success("Your scores are saved");
    } catch (e) {
      const status = (e as { status?: number }).status;
      toast.error(status === 403 ? "Only panel members can score this interview." : apiErrorMessage(e, "Could not save your scores."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <details>
      <summary className="cursor-pointer text-xs font-semibold text-heading">My score sheet (panel members)</summary>
      <div className="mt-2 space-y-1.5">
        {rows.map((r, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <Input className="h-8 w-44" maxLength={100} value={r.criterion} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, criterion: e.target.value } : x)))} />
            <Input className="h-8 w-20" type="number" min={1} max={10} placeholder="1–10" value={r.score} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, score: e.target.value } : x)))} />
            <Input className="h-8 min-w-[160px] flex-1" maxLength={1000} placeholder="Comment" value={r.comment} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, comment: e.target.value } : x)))} />
            <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setRows([...rows, { criterion: "", score: "", comment: "" }])}>
            <Plus className="h-3.5 w-3.5" />
            Criterion
          </Button>
          <Button size="sm" disabled={saving} onClick={() => void save()}>
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save my scores
          </Button>
        </div>
      </div>
    </details>
  );
}

/** Hiring checklist for one candidate (`/hr/recruitment/inquiries/{id}/checklist`). */
export function HiringChecklist({ inquiryId }: { inquiryId: number }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canManage = useAccess()("hr.recruitmentManage");
  const queryKey = ["hr-checklist", tenantId, inquiryId];
  const q = useQuery({
    queryKey,
    queryFn: () => api.get<ChecklistItem[]>(`/hr/recruitment/inquiries/${inquiryId}/checklist`),
    enabled: canManage,
    retry: 0,
  });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<number | "add" | null>(null);
  if (!canManage) return null;

  const add = async () => {
    if (!name.trim()) return;
    setBusy("add");
    try {
      queryClient.setQueryData(queryKey, await api.post<ChecklistItem[]>(`/hr/recruitment/inquiries/${inquiryId}/checklist`, { name: name.trim() }));
      setName("");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not add the item."));
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (item: ChecklistItem) => {
    setBusy(item.id);
    try {
      queryClient.setQueryData(queryKey, await api.put<ChecklistItem[]>(`/hr/recruitment/inquiries/${inquiryId}/checklist/${item.id}?done=${!item.done}`));
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not update the item."));
    } finally {
      setBusy(null);
    }
  };

  const items = q.data ?? [];
  const done = items.filter((i) => i.done).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-base font-bold text-heading">Hiring checklist</h2>
        {items.length > 0 && <span className="text-xs text-muted">{done} of {items.length} done</span>}
      </div>
      <QueryState q={q} empty={!items.length} emptyText="No checklist items yet.">
        <ul className="space-y-1.5 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
              <label className="flex items-center gap-2">
                <Checkbox checked={i.done} disabled={busy === i.id} onCheckedChange={() => void toggle(i)} />
                <span className={i.done ? "text-muted line-through" : "text-heading"}>{i.name}</span>
              </label>
              {i.done && <span className="text-[11px] text-muted">{[i.doneBy, when(i.doneAt)].filter((v) => v && v !== "—").join(" · ")}</span>}
            </li>
          ))}
        </ul>
      </QueryState>
      <div className="flex gap-2">
        <Input placeholder="e.g. Police check received" maxLength={150} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void add()} />
        <Button disabled={busy === "add" || !name.trim()} onClick={() => void add()}>
          {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add
        </Button>
      </div>
    </div>
  );
}
