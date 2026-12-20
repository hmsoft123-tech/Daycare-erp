"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";
import { Button, Card, Field, inputClass, LoadState, Notice, PdfButton, Pill } from "@/components/api/ui";
import { useParentAuth } from "@/lib/auth-store";
import { api, apiErrorMessage } from "@/lib/api";
import {
  DOCUMENT_LABEL,
  formatDate,
  POLICY_TYPE_LABEL,
  type ChildMilestone,
  type Consent,
  type IssuedDocument,
  type Milestone,
  type Policy,
  type ProgressReport,
} from "@/lib/parent-api";

/** Published progress reports and development milestones. */
export function ProgressTab({ studentId, milestones = true }: { studentId: number; milestones?: boolean }) {
  const reports = useQuery({
    queryKey: ["child", studentId, "reports"],
    queryFn: () => api.get<ProgressReport[]>(`/students/${studentId}/progress-reports`),
  });
  const published = (reports.data ?? []).filter((r) => r.publishedAt).sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

  return (
    <div className="space-y-4">
      <Card title="Progress reports">
        <LoadState q={reports} empty={!published.length} emptyText="No reports yet.">
          <ul className="space-y-3">
            {published.map((r) => (
              <li key={r.id} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-heading">{r.period}</p>
                  <span className="text-[11px] text-muted">{formatDate(r.publishedAt)}</span>
                </div>
                {r.summary && <p className="mt-1.5 whitespace-pre-wrap text-sm text-heading">{r.summary}</p>}
                {!!r.items?.length && (
                  <table className="mt-2 w-full text-sm">
                    <tbody>
                      {r.items.map((it, i) => (
                        <tr key={i} className="border-t border-border align-top">
                          <td className="py-1.5 pr-2 font-semibold text-heading">{it.area}</td>
                          <td className="py-1.5 pr-2"><Pill tone="brand">{it.rating}</Pill></td>
                          <td className="py-1.5 text-xs text-muted">{it.comment}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            ))}
          </ul>
        </LoadState>
      </Card>
      {milestones && <Milestones studentId={studentId} />}
    </div>
  );
}

export function Milestones({ studentId }: { studentId: number }) {
  const all = useQuery({ queryKey: ["milestones"], queryFn: () => api.get<Milestone[]>("/milestones"), staleTime: 10 * 60_000 });
  const mine = useQuery({
    queryKey: ["child", studentId, "milestones"],
    queryFn: () => api.get<ChildMilestone[]>(`/students/${studentId}/milestones`),
  });
  const byArea = useMemo(() => {
    const done = new Map((mine.data ?? []).map((m) => [m.milestoneId, m]));
    const groups = new Map<string, { m: Milestone; state?: ChildMilestone }[]>();
    for (const m of all.data ?? []) {
      const list = groups.get(m.area) ?? [];
      list.push({ m, state: done.get(m.id) });
      groups.set(m.area, list);
    }
    return [...groups.entries()];
  }, [all.data, mine.data]);
  // Without the school's list (no access), only the child's own entries could be shown, and they carry no titles.
  const q = all.isError ? all : mine;

  return (
    <Card title="Milestones" hint="What your child can do, as the classroom sees it.">
      <LoadState q={{ ...q, isPending: all.isPending || mine.isPending }} empty={!byArea.length} emptyText="No milestones yet.">
        <div className="space-y-4">
          {byArea.map(([area, items]) => (
            <div key={area}>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{area}</p>
              <ul className="space-y-1.5">
                {items.map(({ m, state }) => (
                  <li key={m.id} className="flex items-start gap-2 text-sm">
                    {state?.achievedOn ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    ) : (
                      <Circle className={`mt-0.5 h-4 w-4 shrink-0 ${state ? "text-warning" : "text-muted"}`} />
                    )}
                    <span>
                      <span className="text-heading">{m.title}</span>
                      <span className="block text-[11px] text-muted">
                        {state?.achievedOn ? `Reached ${formatDate(state.achievedOn)}` : state ? "Working on it" : "Not yet"}
                        {state?.notes ? ` · ${state.notes}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </LoadState>
    </Card>
  );
}

/** Policies and consents for this child. Only the current version can be answered; the newest answer counts. */
export function ConsentsTab({ studentId, toAnswer }: { studentId: number; toAnswer: number[] }) {
  const queryClient = useQueryClient();
  const parentName = useParentAuth((s) => s.session?.parentName ?? "");
  const policies = useQuery({ queryKey: ["policies"], queryFn: () => api.get<Policy[]>("/policies"), staleTime: 5 * 60_000 });
  const consents = useQuery({
    queryKey: ["child", studentId, "consents"],
    queryFn: () => api.get<Consent[]>(`/students/${studentId}/consents`),
  });
  const [open, setOpen] = useState<number | null>(toAnswer[0] ?? null);
  const [signedName, setSignedName] = useState(parentName);
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const list = (policies.data ?? []).filter((p) => !p.audience || p.audience !== "STAFF");
  /** Newest answer per version */
  const latest = useMemo(() => {
    const map = new Map<number, Consent>();
    for (const c of [...(consents.data ?? [])].sort((a, b) => (a.signedAt ?? "").localeCompare(b.signedAt ?? ""))) map.set(c.policyVersionId, c);
    return map;
  }, [consents.data]);

  const answer = async (p: Policy, granted: boolean) => {
    if (!signedName.trim()) return setMessage({ tone: "error", text: "Type your name to sign." });
    setBusy(p.versionId);
    setMessage(null);
    try {
      await api.post(`/students/${studentId}/consents`, { policyVersionId: p.versionId, granted, signedName: signedName.trim() });
      setMessage({ tone: "success", text: `${p.title}: ${granted ? "agreed" : "not agreed"}. You can change this later.` });
      void queryClient.invalidateQueries({ queryKey: ["child", studentId, "consents"] });
      void queryClient.invalidateQueries({ queryKey: ["parent-home"] });
      setOpen(null);
    } catch (e) {
      setMessage({ tone: "error", text: apiErrorMessage(e, "Could not save your answer.") });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title="Forms and consents" hint="Read each one and answer. Your newest answer counts.">
      {message && <div className="mb-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
      <LoadState q={{ ...policies, isPending: policies.isPending || consents.isPending }} empty={!list.length} emptyText="No forms from the school.">
        <ul className="space-y-2">
          {list.map((p) => {
            const c = latest.get(p.versionId);
            const waiting = toAnswer.includes(p.versionId) || !c;
            return (
              <li key={p.versionId} className={`rounded-xl border p-3 ${waiting ? "border-brand-300" : "border-border"}`}>
                <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpen(open === p.versionId ? null : p.versionId)}>
                  <span>
                    <span className="block text-sm font-bold text-heading">{p.title}</span>
                    <span className="text-[11px] text-muted">{POLICY_TYPE_LABEL[p.type] ?? p.type} · version {p.version}</span>
                  </span>
                  {c ? (
                    <Pill tone={c.granted ? "success" : "danger"}>
                      {c.granted ? "Agreed" : "Not agreed"} {formatDate(c.signedAt)}
                    </Pill>
                  ) : (
                    <Pill tone="warning">Please answer</Pill>
                  )}
                </button>
                {open === p.versionId && (
                  <div className="mt-3 space-y-3">
                    <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-bg p-3 text-xs text-heading">{p.body}</div>
                    <Field label="Your name as signature">
                      <input className={inputClass} maxLength={200} value={signedName} onChange={(e) => setSignedName(e.target.value)} />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <Button loading={busy === p.versionId} onClick={() => void answer(p, true)}>I agree</Button>
                      <Button variant="outline" disabled={busy === p.versionId} onClick={() => void answer(p, false)}>I do not agree</Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </LoadState>
    </Card>
  );
}

/** Documents the school issued (letters, certificates, report cards) as PDFs. */
export function DocumentsTab({ studentId, childName }: { studentId: number; childName: string }) {
  const q = useQuery({
    queryKey: ["child", studentId, "documents"],
    queryFn: () => api.get<IssuedDocument[]>(`/students/${studentId}/documents`),
  });
  return (
    <Card title="Documents" hint="Ask the office if you need a letter or certificate.">
      <LoadState q={q} empty={!q.data?.length} emptyText="No documents yet.">
        <ul className="space-y-2">
          {(q.data ?? []).map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-bold text-heading">{DOCUMENT_LABEL[d.type] ?? d.type}</p>
                <p className="text-[11px] text-muted">{[d.documentNumber, formatDate(d.issuedAt)].filter((v) => v && v !== "—").join(" · ")}</p>
              </div>
              <PdfButton path={`/students/${studentId}/documents/${d.id}/pdf`} fileName={`${childName}-${DOCUMENT_LABEL[d.type] ?? d.type}`} label="PDF" />
            </li>
          ))}
        </ul>
      </LoadState>
    </Card>
  );
}
