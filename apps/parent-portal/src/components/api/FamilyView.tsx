"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Phone, ShieldAlert, ShieldCheck } from "lucide-react";
import { Card, LoadState, Pill } from "@/components/api/ui";
import { api } from "@/lib/api";
import { formatDate, WEEKDAY_LABEL, WEEKDAYS, type Contact, type HomeChild, type ScheduleDay } from "@/lib/parent-api";

const trimTime = (t?: string | null) => (t ? t.slice(0, 5) : "—");

/** Contacts and the weekly pickup plan of one child. The school keeps them; parents read them. */
export function FamilyView({ child }: { child: HomeChild }) {
  const contacts = useQuery({
    queryKey: ["child", child.studentId, "contacts"],
    queryFn: () => api.get<Contact[]>(`/students/${child.studentId}/contacts`),
  });
  const schedule = useQuery({
    queryKey: ["child", child.studentId, "pickup-schedule"],
    queryFn: () => api.get<ScheduleDay[]>(`/students/${child.studentId}/pickup-schedule`),
  });
  const names = new Map((contacts.data ?? []).map((c) => [c.id, c.fullName]));
  const days = [...(schedule.data ?? [])].sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <Card title="Contacts" hint="Who the school calls, and who may collect. To change this list, write to the office.">
        <LoadState q={contacts} empty={!contacts.data?.length} emptyText="No contacts recorded.">
          <ul className="space-y-2">
            {(contacts.data ?? []).map((c) => {
              const expired = !!c.validUntil && c.validUntil < today;
              const mayCollect = !!c.pickupAllowed && !expired;
              return (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-heading">{c.fullName}</p>
                    <p className="text-xs text-muted">{c.relationship}</p>
                    {c.phone && (
                      <a href={`tel:${c.phone}`} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-600">
                        <Phone className="h-3 w-3" />
                        {c.phone}
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {c.emergencyContact && <Pill tone="brand">Emergency contact</Pill>}
                    {mayCollect ? (
                      <Pill tone="success">
                        <ShieldCheck className="h-3 w-3" />
                        May collect{c.validUntil ? ` until ${formatDate(c.validUntil)}` : ""}
                      </Pill>
                    ) : (
                      <Pill tone="danger">
                        <ShieldAlert className="h-3 w-3" />
                        {expired ? `Pickup ended ${formatDate(c.validUntil)}` : "May not collect"}
                      </Pill>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </LoadState>
      </Card>

      <Card
        title="Weekly pickup plan"
        action={
          <Link href={`/children/${child.studentId}?tab=pickup`} className="text-xs font-bold text-brand-600">
            Pickup PIN and QR code
          </Link>
        }
      >
        <LoadState q={schedule} empty={!days.length} emptyText="No pickup plan yet.">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th className="pb-2 font-semibold">Day</th>
                <th className="pb-2 font-semibold">Drop-off</th>
                <th className="pb-2 font-semibold">Pickup</th>
                <th className="pb-2 font-semibold">Collected by</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.weekday} className="border-t border-border">
                  <td className="py-2 font-semibold text-heading">{WEEKDAY_LABEL[d.weekday] ?? d.weekday}</td>
                  <td className="py-2 text-heading">{trimTime(d.dropOffTime)}</td>
                  <td className="py-2 text-heading">{trimTime(d.pickupTime)}</td>
                  <td className="py-2 text-muted">{d.contactId ? (names.get(d.contactId) ?? "A contact") : "A parent"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </LoadState>
      </Card>
    </>
  );
}
