"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock, MessageSquarePlus, RefreshCw, Send } from "lucide-react";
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
import { LoadState, StudentLink } from "@/components/billing/billing-shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query } from "@/lib/billing-api";
import {
  OFFICE_ONLY_TOPICS,
  TOPICS,
  guardianName,
  guardianUserId,
  topicLabel,
  type ApiConversation,
  type ApiGuardian,
  type ApiMessage,
  type ConversationRequest,
  type Recipient,
  type Topic,
} from "@/lib/comms-api";
import type { ApiStudent } from "@/lib/students-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";
import { cn, formatDate } from "@/lib/utils";

const PAGE = 50;

/**
 * Parent conversations (MESSAGE_MANAGE): `GET /conversations`, the messages of one
 * (reading marks them as read; the newest comes first from the API), answers,
 * closing, and starting a conversation with a child's parent.
 */
export function MessagesPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter() ?? null;
  const [closed, setClosed] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [newOpen, setNewOpen] = useState(false);

  const listQ = useQuery({
    queryKey: ["conversations", tenantId, branchId, closed],
    queryFn: () => api.get<ApiConversation[]>(`/conversations${query({ branchId, closed, page: 0, size: PAGE })}`),
    refetchInterval: 60_000,
  });
  const conversations = listQ.data ?? [];
  const active = conversations.find((c) => c.id === activeId) ?? null;

  const msgQ = useQuery({
    queryKey: ["conversation-messages", activeId],
    queryFn: () => api.get<ApiMessage[]>(`/conversations/${activeId}/messages?page=0&size=100`),
    enabled: activeId != null,
  });
  /** Oldest at the top, like a chat. */
  const messages = useMemo(() => [...(msgQ.data ?? [])].reverse(), [msgQ.data]);

  // Reading marks the conversation as read: update the list and the bell.
  useEffect(() => {
    if (!msgQ.data) return;
    void queryClient.invalidateQueries({ queryKey: ["conversations", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["notifications", tenantId] });
  }, [msgQ.data, queryClient, tenantId]);

  const send = async () => {
    if (!active || !reply.trim() || sending) return;
    setSending(true);
    try {
      await api.post<ApiMessage>(`/conversations/${active.id}/messages`, { text: reply.trim() });
      setReply("");
      void queryClient.invalidateQueries({ queryKey: ["conversation-messages", active.id] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not send the message."));
    } finally {
      setSending(false);
    }
  };

  const close = async () => {
    if (!active || !window.confirm(`Close “${active.subject ?? "this conversation"}”? The parent can no longer answer in it.`)) return;
    try {
      await api.post<ApiConversation>(`/conversations/${active.id}/close`);
      toast.success("Conversation closed");
      setActiveId(null);
      void queryClient.invalidateQueries({ queryKey: ["conversations", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not close the conversation."));
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1 rounded-xl bg-bg p-1">
              {[false, true].map((c) => (
                <button
                  key={String(c)}
                  type="button"
                  onClick={() => {
                    setClosed(c);
                    setActiveId(null);
                  }}
                  className={cn("rounded-lg px-3 py-1 text-xs font-semibold", closed === c ? "bg-surface text-heading shadow-sm" : "text-muted")}
                >
                  {c ? "Closed" : "Open"}
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" title="Refresh" onClick={() => void listQ.refetch()}>
                <RefreshCw className={cn("h-4 w-4", listQ.isFetching && "animate-spin")} />
              </Button>
              <Button size="sm" onClick={() => setNewOpen(true)}>
                <MessageSquarePlus className="h-4 w-4" />
                New
              </Button>
            </div>
          </div>
          <LoadState query={listQ} empty={conversations.length === 0} emptyText={closed ? "No closed conversations." : "No open conversations."}>
            <ul className="-mx-1 max-h-[60vh] space-y-1 overflow-y-auto">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className={cn(
                      "w-full rounded-xl px-3 py-2 text-left text-sm transition hover:bg-bg",
                      activeId === c.id && "bg-brand-50"
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn("truncate text-heading", c.unread && "font-bold")}>{c.subject || "No subject"}</span>
                      {c.unread && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {[c.parentName, c.studentName].filter(Boolean).join(" · ")}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                      <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{topicLabel(c.topic)}</Badge>
                      {c.recipient === "TEACHER" ? "To the teacher" : "To the office"}
                      {c.lastMessageAt && ` · ${formatDate(c.lastMessageAt, "dd MMM, HH:mm")}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </LoadState>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex min-h-[420px] flex-col gap-3 p-4">
          {!active ? (
            <p className="m-auto text-sm text-muted">Pick a conversation.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h3 className="font-semibold text-heading">{active.subject || "No subject"}</h3>
                  <p className="text-xs text-muted">
                    {active.parentName ?? "Parent"} about <StudentLink id={active.studentId} name={active.studentName ?? "student"} /> ·{" "}
                    {topicLabel(active.topic)}
                  </p>
                </div>
                {!active.closed ? (
                  <Button size="sm" variant="outline" onClick={() => void close()}>
                    <Lock className="h-3.5 w-3.5" />
                    Close
                  </Button>
                ) : (
                  <Badge variant="secondary">Closed</Badge>
                )}
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
                {msgQ.isPending ? (
                  <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
                ) : msgQ.isError ? (
                  <p className="text-sm text-danger">{apiErrorMessage(msgQ.error, "Could not load the messages.")}</p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={cn("flex", m.fromParent ? "justify-start" : "justify-end")}>
                      <div className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-sm", m.fromParent ? "bg-bg text-heading" : "bg-brand-500 text-white")}>
                        <p className="whitespace-pre-wrap">{m.text}</p>
                        <p className={cn("mt-1 text-[10px]", m.fromParent ? "text-muted" : "text-white/80")}>
                          {m.senderName}
                          {m.sentAt && ` · ${formatDate(m.sentAt, "dd MMM, HH:mm")}`}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {!active.closed && (
                <div className="flex gap-2 border-t border-border pt-3">
                  <Textarea
                    rows={2}
                    maxLength={4000}
                    placeholder="Write an answer…"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send();
                    }}
                  />
                  <Button disabled={sending || !reply.trim()} onClick={() => void send()} title="Send (Ctrl+Enter)">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <NewConversationModal
        open={newOpen}
        branchId={branchId}
        onClose={() => setNewOpen(false)}
        onCreated={(c) => {
          setNewOpen(false);
          setClosed(false);
          setActiveId(c.id);
          void queryClient.invalidateQueries({ queryKey: ["conversations", tenantId] });
        }}
      />
    </div>
  );
}

function NewConversationModal({
  open,
  branchId,
  onClose,
  onCreated,
}: {
  open: boolean;
  branchId: string | null;
  onClose: () => void;
  onCreated: (c: ApiConversation) => void;
}) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  /** Teachers always write as the teacher. */
  const isTeacher = useTenantStore((s) => s.userType === "teacher");
  const [studentId, setStudentId] = useState("");
  const [parentId, setParentId] = useState("");
  const [recipient, setRecipient] = useState<Recipient>("OFFICE");
  const [topic, setTopic] = useState<Topic>("GENERAL");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStudentId("");
    setParentId("");
    setRecipient(isTeacher ? "TEACHER" : "OFFICE");
    setTopic("GENERAL");
    setSubject("");
    setText("");
    setErrors({});
  }, [open, isTeacher]);

  const studentsQ = useQuery({
    queryKey: ["student-names", tenantId, branchId],
    queryFn: () => api.get<ApiStudent[]>(branchId ? `/students?branchId=${encodeURIComponent(branchId)}` : "/students"),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const students = useMemo(
    () =>
      (studentsQ.data ?? [])
        .map((s) => ({ id: String(s.id), name: [s.firstName, s.lastName].filter(Boolean).join(" ") || s.studentCode || `#${s.id}` }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [studentsQ.data]
  );

  const guardiansQ = useQuery({
    queryKey: ["student-guardians", studentId],
    queryFn: () => api.get<ApiGuardian[]>(`/students/${encodeURIComponent(studentId)}/guardians`),
    enabled: open && !!studentId,
    retry: 0,
  });
  const guardians = (guardiansQ.data ?? []).filter((g) => guardianUserId(g) != null);

  const officeOnly = OFFICE_ONLY_TOPICS.includes(topic);

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!studentId) next.student = "Pick a child";
    if (guardians.length > 1 && !parentId) next.parent = "This child has two parent accounts: pick one";
    if (!subject.trim()) next.subject = "Required";
    if (!text.trim()) next.text = "Required";
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    setBusy(true);
    try {
      const body: ConversationRequest = {
        studentId: Number(studentId),
        parentUserId: parentId ? Number(parentId) : undefined,
        recipient: officeOnly ? "OFFICE" : recipient,
        topic,
        subject: subject.trim(),
        text: text.trim(),
      };
      const c = await api.post<ApiConversation>("/conversations", body);
      toast.success("Message sent to the parent");
      onCreated(c);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not start the conversation."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal open={open} onClose={busy ? () => {} : onClose} maxWidth="max-w-xl">
      <div className="border-b border-[#F1F3F5] px-6 py-5">
        <h2 className="font-heading text-lg font-bold text-heading">Write to a parent</h2>
        <p className="mt-1 text-sm text-muted">The parent gets it in the parent app and can answer.</p>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Child</Label>
            <Select
              value={studentId}
              onValueChange={(v) => {
                setStudentId(v);
                setParentId("");
              }}
            >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder={studentsQ.isPending ? "Loading…" : "Pick a child"} />
              </SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.student && <p className="mt-1 text-xs text-danger">{errors.student}</p>}
          </div>
          {guardians.length > 1 && (
            <div>
              <Label>Parent</Label>
              <Select value={parentId} onValueChange={setParentId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Pick a parent" /></SelectTrigger>
                <SelectContent>
                  {guardians.map((g) => (
                    <SelectItem key={guardianUserId(g)} value={String(guardianUserId(g))}>
                      {guardianName(g)}
                      {g.relationship ? ` (${g.relationship})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.parent && <p className="mt-1 text-xs text-danger">{errors.parent}</p>}
            </div>
          )}
          <div>
            <Label>Topic</Label>
            <Select value={topic} onValueChange={(v) => setTopic(v as Topic)}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TOPICS.filter((t) => !isTeacher || !OFFICE_ONLY_TOPICS.includes(t.value)).map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {!isTeacher && (
            <div>
              <Label>From</Label>
              <Select value={officeOnly ? "OFFICE" : recipient} onValueChange={(v) => setRecipient(v as Recipient)} disabled={officeOnly}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="OFFICE">The office</SelectItem>
                  <SelectItem value="TEACHER">The teacher</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <div>
          <Label htmlFor="convSubject">Subject</Label>
          <Input id="convSubject" className="mt-1" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
          {errors.subject && <p className="mt-1 text-xs text-danger">{errors.subject}</p>}
        </div>
        <div>
          <Label htmlFor="convText">Message</Label>
          <Textarea id="convText" className="mt-1" rows={4} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
          {errors.text && <p className="mt-1 text-xs text-danger">{errors.text}</p>}
        </div>
      </div>
      <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button disabled={busy} onClick={() => void submit()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Send
        </Button>
      </div>
    </ModalPortal>
  );
}
