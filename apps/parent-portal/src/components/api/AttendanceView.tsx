"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, LogIn, LogOut } from "lucide-react";
import { Card, LoadState, Pill } from "@/components/api/ui";
import { api, query } from "@/lib/api";
import { ATTENDANCE_LABEL, formatDate, formatTime, type AttendanceDay, type HomeChild } from "@/lib/parent-api";

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TONE = { PRESENT: "success", ABSENT: "danger", LEAVE: "warning" } as const;
const METHOD = { MANUAL: "by staff", PIN: "with PIN", QR: "with QR code" } as const;

/** One child's attendance for a month (`GET /students/{id}/attendance?from=&to=`). */
export function AttendanceView({ child }: { child: HomeChild }) {
  const now = new Date();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const from = ymd(month);
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const to = ymd(lastDay > now ? now : lastDay);
  const isCurrent = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();

  const q = useQuery({
    queryKey: ["child", child.studentId, "attendance", from],
    queryFn: () => api.get<AttendanceDay[]>(`/students/${child.studentId}/attendance${query({ from, to })}`),
  });
  const days = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.date.localeCompare(a.date)), [q.data]);
  const totals = useMemo(() => {
    const t = { PRESENT: 0, ABSENT: 0, LEAVE: 0, late: 0, latePickup: 0 };
    for (const d of days) {
      if (d.status) t[d.status] += 1;
      if ((d.lateArrivalMinutes ?? 0) > 0) t.late += 1;
      if ((d.latePickupMinutes ?? 0) > 0) t.latePickup += 1;
    }
    return t;
  }, [days]);
  const marked = totals.PRESENT + totals.ABSENT + totals.LEAVE;

  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  return (
    <>
      <TodayCard child={child} />
      <Card
        title={month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        action={
          <div className="flex gap-1">
            <button type="button" aria-label="Previous month" className="rounded-lg p-1.5 text-muted hover:bg-bg" onClick={() => shift(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" aria-label="Next month" disabled={isCurrent} className="rounded-lg p-1.5 text-muted hover:bg-bg disabled:opacity-30" onClick={() => shift(1)}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        }
      >
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="Present" value={totals.PRESENT} tone="text-success" />
          <Stat label="Absent" value={totals.ABSENT} tone="text-danger" />
          <Stat label="On leave" value={totals.LEAVE} tone="text-warning" />
          <Stat label="Late arrivals" value={totals.late} />
          <Stat label="Late pickups" value={totals.latePickup} />
        </div>
        {marked > 0 && (
          <p className="mb-3 text-xs text-muted">
            Present on {Math.round((totals.PRESENT / marked) * 100)}% of the {marked} recorded days.
          </p>
        )}
        <LoadState q={q} empty={!days.length} emptyText="No attendance recorded this month.">
          <ul className="divide-y divide-border">
            {days.map((d) => (
              <li key={d.date} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-heading">
                    {new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
                  </p>
                  <p className="text-[11px] text-muted">
                    {[
                      d.checkedInAt && `In ${formatTime(d.checkedInAt)}${d.broughtBy ? ` · ${d.broughtBy}` : ""}${d.checkInMethod ? ` (${METHOD[d.checkInMethod]})` : ""}`,
                      d.checkedOutAt && `Out ${formatTime(d.checkedOutAt)}${d.collectedBy ? ` · ${d.collectedBy}` : ""}${d.checkOutMethod ? ` (${METHOD[d.checkOutMethod]})` : ""}`,
                    ]
                      .filter(Boolean)
                      .join("  ·  ")}
                  </p>
                  {d.note && <p className="text-[11px] text-heading">{d.note}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {(d.lateArrivalMinutes ?? 0) > 0 && <Pill tone="warning">{d.lateArrivalMinutes} min late</Pill>}
                  {(d.latePickupMinutes ?? 0) > 0 && <Pill tone="warning">Picked up {d.latePickupMinutes} min late</Pill>}
                  {d.status ? <Pill tone={TONE[d.status]}>{ATTENDANCE_LABEL[d.status]}</Pill> : <Pill>Not arrived</Pill>}
                </div>
              </li>
            ))}
          </ul>
        </LoadState>
      </Card>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl bg-bg p-3">
      <p className={`text-lg font-bold ${tone ?? "text-heading"}`}>{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

/** Today, from the start data: arrived, gone home, absent or on leave. */
export function TodayCard({ child }: { child: HomeChild }) {
  const status = child.today;
  return (
    <Card title={`Today · ${formatDate(new Date().toISOString())}`}>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {status ? <Pill tone={TONE[status]}>{ATTENDANCE_LABEL[status]}</Pill> : <Pill>Not arrived yet</Pill>}
        {child.checkedInAt && (
          <span className="flex items-center gap-1 text-heading">
            <LogIn className="h-4 w-4 text-success" /> In {formatTime(child.checkedInAt)}
          </span>
        )}
        {child.checkedOutAt && (
          <span className="flex items-center gap-1 text-heading">
            <LogOut className="h-4 w-4 text-muted" /> Out {formatTime(child.checkedOutAt)}
          </span>
        )}
      </div>
    </Card>
  );
}
