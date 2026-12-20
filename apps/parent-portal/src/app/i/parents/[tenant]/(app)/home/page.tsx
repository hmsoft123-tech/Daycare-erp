"use client";

import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  FileSignature,
  KeyRound,
  LifeBuoy,
  MessageSquare,
} from "lucide-react";
import { Avatar, Card, LoadState, PageTitle, Pill, useHome } from "@/components/api/ui";
import { formatDate, formatTime, moneyByCurrency, STATUS_LABEL, type HomeChild } from "@/lib/parent-api";

const quickActions = [
  { href: "/messages", label: "Message", icon: MessageSquare },
  { href: "/billing", label: "Fees", icon: CreditCard },
  { href: "/requests", label: "Leave", icon: LifeBuoy },
  { href: "/school/attendance", label: "Attendance", icon: CalendarDays },
] as const;

function TodayLine({ c }: { c: HomeChild }) {
  if (c.today === "PRESENT" && c.checkedOutAt)
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Picked up {formatTime(c.checkedOutAt)}
      </span>
    );
  if (c.today === "PRESENT")
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
        <CheckCircle2 className="h-3.5 w-3.5" />
        At school{c.checkedInAt ? ` · checked in ${formatTime(c.checkedInAt)}` : ""}
      </span>
    );
  if (c.today === "LEAVE") return <span className="text-[11px] font-semibold text-muted">On leave today</span>;
  if (c.today === "ABSENT") return <span className="text-[11px] font-semibold text-danger">Marked absent today</span>;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
      <Clock className="h-3.5 w-3.5" />
      Not checked in yet
    </span>
  );
}

function ChildCard({ c }: { c: HomeChild }) {
  const owed = moneyByCurrency(c.outstanding);
  const policies = c.policiesToAnswer?.length ?? 0;
  const unread = c.unreadConversations ?? 0;
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Avatar id={c.studentId} name={c.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-heading">{c.name}</p>
          <p className="truncate text-xs text-muted">
            {[c.classroom, c.status && c.status !== "ACTIVE" ? STATUS_LABEL[c.status] ?? c.status : null].filter(Boolean).join(" · ") || "—"}
          </p>
          <TodayLine c={c} />
        </div>
        <Link href={`/children/${c.studentId}`} className="shrink-0 text-xs font-bold text-brand-600">
          Profile
        </Link>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Link href={`/billing?child=${c.studentId}`} className="rounded-xl bg-bg p-3 hover:bg-brand-50">
          <p className="text-[11px] font-semibold text-muted">Fees</p>
          <p className="mt-0.5 text-sm font-bold text-heading">{owed || "All paid"}</p>
          {owed && c.nextDueDate && <p className="text-[11px] text-muted">Next due {formatDate(c.nextDueDate)}</p>}
        </Link>
        <Link href={`/children/${c.studentId}?tab=consents`} className="rounded-xl bg-bg p-3 hover:bg-brand-50">
          <p className="text-[11px] font-semibold text-muted">Forms to answer</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-heading">
            <FileSignature className="h-4 w-4 text-brand-500" />
            {policies || "None"}
          </p>
        </Link>
        <Link href="/messages" className="rounded-xl bg-bg p-3 hover:bg-brand-50">
          <p className="text-[11px] font-semibold text-muted">Messages</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-heading">
            <MessageSquare className="h-4 w-4 text-brand-500" />
            {unread ? `${unread} unread` : "Up to date"}
          </p>
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {policies > 0 && <Pill tone="warning">Please answer {policies} form{policies > 1 ? "s" : ""}</Pill>}
        <Link
          href={`/children/${c.studentId}?tab=pickup`}
          className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-600"
        >
          <KeyRound className="h-3 w-3" />
          Pickup code
        </Link>
      </div>
    </Card>
  );
}

export default function ParentHomePage() {
  const home = useHome();
  const children = home.data?.children ?? [];
  const firstName = home.data?.name?.split(" ")[0];

  return (
    <div className="space-y-4 md:space-y-6">
      <PageTitle title={firstName ? `Hello, ${firstName}` : "Home"} subtitle="Today at school, fees and anything waiting for you" />

      <LoadState q={home} empty={!children.length} emptyText="No children are linked to your account yet. Please contact the school office.">
        <div className="grid gap-3 lg:grid-cols-2">
          {children.map((c) => (
            <ChildCard key={c.studentId} c={c} />
          ))}
        </div>
      </LoadState>

      <section className="grid grid-cols-4 gap-2">
        {quickActions.map((a) => {
          const Icon = a.icon;
          return (
            <Link key={a.href} href={a.href} className="flex flex-col items-center gap-1.5 rounded-2xl bg-surface p-3 text-center shadow-card hover:bg-bg">
              <Icon className="h-5 w-5 text-brand-500" />
              <span className="text-[11px] font-bold text-heading">{a.label}</span>
            </Link>
          );
        })}
      </section>

      <Link href="/activity" className="flex items-center justify-between rounded-2xl bg-surface p-4 text-sm font-bold text-heading shadow-card hover:bg-bg">
        Classroom moments and photos
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
    </div>
  );
}
