"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Lock, Plus, Send } from "lucide-react";
import { cn } from "@kinder-pilot/ui";
import { Button, Card, Field, inputClass, LoadState, Notice, PageTitle, Pill, textareaClass, useHome } from "@/components/api/ui";
import { api, apiErrorMessage } from "@/lib/api";
import {
  formatDateTime,
  OFFICE_ONLY_TOPICS,
  topicLabel,
  TOPICS,
  type Conversation,
  type HomeChild,
  type Message,
  type Recipient,
  type Topic,
} from "@/lib/parent-api";

const RECIPIENT_LABEL: Record<Recipient, string> = { OFFICE: "Office", TEACHER: "Teacher" };

function MessagesInner() {
  const params = useSearchParams();
  const home = useHome();
  const children = home.data?.children ?? [];
  const [closed, setClosed] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [composing, setComposing] = useState(params.get("new") === "1");

  const list = useQuery({
    queryKey: ["conversations", closed],
    queryFn: () => api.get<Conversation[]>(`/conversations?closed=${closed}&page=0&size=50`),
    refetchInterval: 60_000,
  });
  const convs = [...(list.data ?? [])].sort((a, b) => (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""));
  const active = convs.find((c) => c.id === activeId) ?? null;
  const canWrite = children.some((c) => c.messaging && c.messaging !== "OFF");

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageTitle title="Messages" subtitle="Write to the office or your child's teacher" />
        {canWrite && !composing && (
          <Button onClick={() => { setComposing(true); setActiveId(null); }}>
            <Plus className="h-4 w-4" />
            New message
          </Button>
        )}
      </div>

      {composing && (
        <NewConversation
          childList={children}
          onDone={(id) => {
            setComposing(false);
            if (id) {
              setClosed(false);
              setActiveId(id);
            }
          }}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <div className={cn("space-y-3", active && "hidden lg:block")}>
          <div className="flex gap-1 rounded-xl bg-surface p-1 shadow-card">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                type="button"
                onClick={() => { setClosed(v); setActiveId(null); }}
                className={cn("flex-1 rounded-lg py-1.5 text-xs font-bold", closed === v ? "bg-brand-500 text-white" : "text-muted")}
              >
                {v ? "Closed" : "Open"}
              </button>
            ))}
          </div>
          <LoadState q={list} empty={!convs.length} emptyText={closed ? "No closed conversations." : "No messages yet."}>
            <ul className="space-y-2">
              {convs.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className={cn(
                      "w-full rounded-2xl p-3 text-left shadow-card transition",
                      activeId === c.id ? "bg-brand-50" : "bg-surface hover:bg-bg"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className={cn("truncate text-sm text-heading", c.unread && "font-bold")}>{c.subject || topicLabel(c.topic)}</p>
                      {c.unread && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted">
                      {[c.studentName?.split(" ")[0], c.recipient ? RECIPIENT_LABEL[c.recipient] : null, topicLabel(c.topic), formatDateTime(c.lastMessageAt)].filter((v) => v && v !== "—").join(" · ")}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </LoadState>
        </div>

        <div className={cn(!active && "hidden lg:block")}>
          {active ? (
            <Thread conv={active} onBack={() => setActiveId(null)} />
          ) : (
            <div className="flex h-full min-h-40 items-center justify-center rounded-2xl bg-surface p-6 text-sm text-muted shadow-card">
              Choose a conversation
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Thread({ conv, onBack }: { conv: Conversation; onBack: () => void }) {
  const queryClient = useQueryClient();
  const q = useQuery({
    queryKey: ["conversation", conv.id],
    queryFn: () => api.get<Message[]>(`/conversations/${conv.id}/messages?page=0&size=100`),
    refetchInterval: 30_000,
  });
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  // Newest first from the API: shown oldest at the top.
  const messages = [...(q.data ?? [])].reverse();

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
    // Reading marks them as read: refresh the list and the bell.
    if (q.data) {
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  }, [q.data, queryClient]);

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    try {
      await api.post(`/conversations/${conv.id}/messages`, { text: text.trim() });
      setText("");
      void q.refetch();
    } catch (e) {
      setError(apiErrorMessage(e, "Could not send."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Card>
      <div className="mb-3 flex items-start gap-2 border-b border-border pb-3">
        <button type="button" onClick={onBack} className="rounded-lg p-1 text-muted hover:bg-bg lg:hidden" aria-label="Back">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-heading">{conv.subject || topicLabel(conv.topic)}</p>
          <p className="text-[11px] text-muted">
            {[conv.studentName, conv.recipient ? `To the ${RECIPIENT_LABEL[conv.recipient].toLowerCase()}` : null, topicLabel(conv.topic)].filter(Boolean).join(" · ")}
          </p>
        </div>
        {conv.closed && (
          <Pill>
            <Lock className="h-3 w-3" />
            Closed
          </Pill>
        )}
      </div>
      <LoadState q={q} empty={!messages.length} emptyText="No messages.">
        <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div key={m.id} className={cn("flex", m.fromParent ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-2xl px-3 py-2", m.fromParent ? "bg-brand-500 text-white" : "bg-bg text-heading")}>
                {!m.fromParent && m.senderName && <p className="text-[11px] font-bold opacity-80">{m.senderName}</p>}
                <p className="whitespace-pre-wrap text-sm">{m.text}</p>
                <p className={cn("mt-0.5 text-[10px]", m.fromParent ? "text-white/80" : "text-muted")}>{formatDateTime(m.sentAt)}</p>
              </div>
            </div>
          ))}
          <div ref={bottom} />
        </div>
      </LoadState>
      {conv.closed ? (
        <p className="mt-3 text-xs text-muted">The school closed this conversation. Start a new message if you need more help.</p>
      ) : (
        <div className="mt-3 flex items-end gap-2">
          <textarea
            rows={2}
            maxLength={4000}
            className={textareaClass}
            placeholder="Write a reply"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send();
            }}
          />
          <Button loading={sending} disabled={!text.trim()} onClick={() => void send()} aria-label="Send">
            {!sending && <Send className="h-4 w-4" />}
          </Button>
        </div>
      )}
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </Card>
  );
}

function NewConversation({ childList, onDone }: { childList: HomeChild[]; onDone: (id: number | null) => void }) {
  const queryClient = useQueryClient();
  const writable = childList.filter((c) => c.messaging && c.messaging !== "OFF");
  const [studentId, setStudentId] = useState(writable[0] ? String(writable[0].studentId) : "");
  const child = writable.find((c) => String(c.studentId) === studentId);
  const teacherAllowed = child?.messaging === "OFFICE_AND_TEACHER";
  const [topic, setTopic] = useState<Topic>("GENERAL");
  const [recipient, setRecipient] = useState<Recipient>("OFFICE");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const officeOnly = OFFICE_ONLY_TOPICS.includes(topic) || !teacherAllowed;
  const to: Recipient = officeOnly ? "OFFICE" : recipient;

  if (!writable.length) {
    return <Notice tone="error">The school has switched messages off. Please call the office.</Notice>;
  }

  const send = async () => {
    if (!subject.trim() || !text.trim()) return setError("Write a subject and a message.");
    setSending(true);
    setError(null);
    try {
      const c = await api.post<Conversation>("/conversations", {
        studentId: Number(studentId),
        recipient: to,
        topic,
        subject: subject.trim(),
        text: text.trim(),
      });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      onDone(c?.id ?? null);
    } catch (e) {
      setError(apiErrorMessage(e, "Could not send the message."));
      setSending(false);
    }
  };

  return (
    <Card title="New message">
      <div className="grid gap-3 sm:grid-cols-3">
        {writable.length > 1 && (
          <Field label="About">
            <select className={inputClass} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              {writable.map((c) => (
                <option key={c.studentId} value={c.studentId}>{c.name}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Topic">
          <select className={inputClass} value={topic} onChange={(e) => setTopic(e.target.value as Topic)}>
            {TOPICS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </Field>
        <Field label="To" hint={officeOnly && teacherAllowed ? "This topic goes to the office." : undefined}>
          <select className={inputClass} value={to} disabled={officeOnly} onChange={(e) => setRecipient(e.target.value as Recipient)}>
            <option value="OFFICE">Office</option>
            {teacherAllowed && <option value="TEACHER">Teacher</option>}
          </select>
        </Field>
      </div>
      <div className="mt-3 space-y-3">
        <Field label="Subject"><input className={inputClass} maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label="Message"><textarea rows={4} maxLength={4000} className={textareaClass} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
      <div className="mt-3 flex gap-2">
        <Button loading={sending} onClick={() => void send()}>
          {!sending && <Send className="h-4 w-4" />}
          Send
        </Button>
        <Button variant="outline" onClick={() => onDone(null)}>Cancel</Button>
      </div>
    </Card>
  );
}

export default function ParentMessagesPage() {
  return (
    <Suspense fallback={null}>
      <MessagesInner />
    </Suspense>
  );
}
