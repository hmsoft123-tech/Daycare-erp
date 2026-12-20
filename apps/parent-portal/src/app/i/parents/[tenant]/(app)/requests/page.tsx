"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { FileSignature, MessageSquare } from "lucide-react";
import { Button, Card, Field, inputClass, LoadState, Notice, PageTitle, Pill, textareaClass, useHome } from "@/components/api/ui";
import { api, apiErrorMessage } from "@/lib/api";
import { formatDate, LEAVE_LABEL, type ChildLeave } from "@/lib/parent-api";

const LEAVE_TONE = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", CANCELLED: "default" } as const;

/** Leave for a child (`/students/{id}/leave-requests`) and the way to feedback or a complaint. */
export default function RequestsPage() {
  const queryClient = useQueryClient();
  const home = useHome();
  const children = home.data?.children ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const [childId, setChildId] = useState<string>("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<number | "send" | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const chosen = childId || (children[0] ? String(children[0].studentId) : "");

  const leaves = useQueries({
    queries: children.map((c) => ({
      queryKey: ["child", c.studentId, "leave"],
      queryFn: () => api.get<ChildLeave[]>(`/students/${c.studentId}/leave-requests`),
    })),
  });
  const all = leaves
    .flatMap((q, i) => (q.data ?? []).map((l) => ({ ...l, studentName: l.studentName || children[i]?.name })))
    .sort((a, b) => b.from.localeCompare(a.from));
  const loading = { isPending: home.isPending || leaves.some((q) => q.isPending), isError: home.isError || leaves.some((q) => q.isError), error: home.error ?? leaves.find((q) => q.error)?.error };
  const reload = () => void queryClient.invalidateQueries({ queryKey: ["child"] });

  const send = async () => {
    if (!chosen) return;
    if (to < from) return setMessage({ tone: "error", text: "The last day is before the first day." });
    setBusy("send");
    setMessage(null);
    try {
      await api.post(`/students/${chosen}/leave-requests`, { from, to, reason: reason.trim() || undefined });
      setReason("");
      setMessage({ tone: "success", text: "Leave request sent. You get a notification when the school answers." });
      reload();
    } catch (e) {
      setMessage({ tone: "error", text: apiErrorMessage(e, "Could not send the request.") });
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (l: ChildLeave) => {
    if (!window.confirm("Cancel this leave request?")) return;
    setBusy(l.id);
    try {
      await api.post(`/student-leave-requests/${l.id}/cancel`);
      reload();
    } catch (e) {
      setMessage({ tone: "error", text: apiErrorMessage(e, "Could not cancel the request.") });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <PageTitle title="Requests" subtitle="Leave for your child, feedback and forms" />

      <Card title="Ask for leave" hint="Tell the school when your child will be away.">
        <div className="grid gap-3 sm:grid-cols-3">
          {children.length > 1 && (
            <Field label="Child">
              <select className={inputClass} value={chosen} onChange={(e) => setChildId(e.target.value)}>
                {children.map((c) => (
                  <option key={c.studentId} value={c.studentId}>{c.name}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="From"><input type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><input type="date" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <div className="mt-3">
          <Field label="Reason (optional)">
            <textarea rows={2} maxLength={500} className={textareaClass} placeholder="e.g. family trip" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
        {message && <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
        <Button className="mt-3" loading={busy === "send"} disabled={!chosen} onClick={() => void send()}>Send request</Button>
      </Card>

      <Card title="Leave requests">
        <LoadState q={loading} empty={!all.length} emptyText="No leave requests yet.">
          <ul className="space-y-2">
            {all.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                <div>
                  <p className="text-sm font-bold text-heading">
                    {children.length > 1 && l.studentName ? `${l.studentName.split(" ")[0]} · ` : ""}
                    {formatDate(l.from)}
                    {l.to !== l.from ? ` – ${formatDate(l.to)}` : ""}
                  </p>
                  <p className="text-[11px] text-muted">{[l.reason, l.note ? `School: ${l.note}` : null].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={LEAVE_TONE[l.status]}>{LEAVE_LABEL[l.status]}</Pill>
                  {(l.status === "PENDING" || (l.status === "APPROVED" && l.from > new Date().toISOString().slice(0, 10))) && (
                    <Button size="sm" variant="ghost" loading={busy === l.id} onClick={() => void cancel(l)}>Cancel</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </LoadState>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/messages?new=1" className="flex items-start gap-3 rounded-2xl bg-surface p-4 shadow-card hover:bg-bg">
          <MessageSquare className="mt-0.5 h-5 w-5 text-brand-500" />
          <span>
            <span className="block text-sm font-bold text-heading">Feedback, a complaint or praise</span>
            <span className="text-xs text-muted">Write to the office in Messages.</span>
          </span>
        </Link>
        <Link href="/children" className="flex items-start gap-3 rounded-2xl bg-surface p-4 shadow-card hover:bg-bg">
          <FileSignature className="mt-0.5 h-5 w-5 text-brand-500" />
          <span>
            <span className="block text-sm font-bold text-heading">Consent forms</span>
            <span className="text-xs text-muted">Open your child and choose Forms.</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
