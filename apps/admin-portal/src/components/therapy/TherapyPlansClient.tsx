"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, ChevronRight, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { HrSection, QueryState, when } from "@/components/hr/people/shared";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query } from "@/lib/billing-api";
import {
  isoWithZone,
  SESSION_STATUS_LABEL,
  type PlanRequest,
  type SessionStatus,
  type TherapyPlan,
  type TherapySession,
} from "@/lib/hr-people-api";
import type { ApiStudent } from "@/lib/students-api";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { useTenantStore } from "@/lib/tenant-store";

const SESSION_VARIANT: Record<SessionStatus, "secondary" | "success" | "danger" | "warning"> = {
  PLANNED: "secondary",
  DONE: "success",
  CANCELLED: "warning",
  MISSED: "danger",
};

function fmtTime(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function usePeople() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const branchId = useBranchFilter();
  const students = useQuery({
    queryKey: ["student-names", tenantId, branchId ?? null],
    queryFn: () => api.get<ApiStudent[]>(`/students${query({ branchId })}`),
    staleTime: 5 * 60_000,
    retry: 0,
  });
  // Therapists have their own id (not the staff id). HR lists them all; a signed-in
  // therapist without HR rights gets only their own profile (404: no therapist profile).
  const therapists = useQuery({
    queryKey: ["therapists", tenantId],
    queryFn: async (): Promise<TherapistOption[]> => {
      try {
        const list = await api.get<RawTherapist[]>("/hr/operations/therapists");
        return list.map(toTherapistOption).filter((o): o is TherapistOption => !!o);
      } catch {
        try {
          const me = toTherapistOption(await api.get<RawTherapist>("/therapists/me"));
          return me ? [{ ...me, mine: true }] : [];
        } catch {
          return [];
        }
      }
    },
    staleTime: 5 * 60_000,
    retry: 0,
  });
  const studentOptions = useMemo(
    () =>
      (students.data ?? [])
        .map((s) => ({ id: String(s.id), label: [s.firstName, s.lastName].filter(Boolean).join(" ") || s.studentCode || `#${s.id}` }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [students.data]
  );
  const therapistOptions = useMemo(
    () => [...(therapists.data ?? [])].sort((a, b) => a.label.localeCompare(b.label)),
    [therapists.data]
  );
  const studentName = (id: number) => studentOptions.find((o) => o.id === String(id))?.label ?? `Student #${id}`;
  const therapistName = (id: number) => therapistOptions.find((o) => o.id === String(id))?.name ?? `Therapist #${id}`;
  const myTherapistId = therapistOptions.find((o) => o.mine)?.id ?? "";
  return { studentOptions, therapistOptions, studentName, therapistName, myTherapistId };
}

type RawTherapist = {
  id?: number | null;
  specialty?: string | null;
  fullName?: string | null;
  staffName?: string | null;
  staffMember?: { fullName?: string | null; firstName?: string | null; lastName?: string | null } | null;
};
type TherapistOption = { id: string; label: string; name: string; mine?: boolean };

function toTherapistOption(t: RawTherapist | null | undefined): TherapistOption | null {
  if (t?.id == null) return null;
  const sm = t.staffMember;
  const name =
    t.fullName || t.staffName || sm?.fullName || [sm?.firstName, sm?.lastName].filter(Boolean).join(" ") || `Therapist #${t.id}`;
  const specialty = t.specialty ? t.specialty.replace(/_/g, " ").toLowerCase() : "";
  return { id: String(t.id), name, label: specialty ? `${name} · ${specialty}` : name };
}

function PersonPicker({ label, options, value, onChange }: { label: string; options: { id: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      {options.length ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger className="mt-1 w-72"><SelectValue placeholder="Choose" /></SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input className="mt-1 w-40" type="number" min={1} placeholder="Id" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

/** Therapy plans, sessions and therapist schedules (phase 5, STUDENT_CARE). */
export function TherapyPlansClient() {
  return (
    <Tabs defaultValue="child">
      <TabsList>
        <TabsTrigger value="child">By child</TabsTrigger>
        <TabsTrigger value="therapist">By therapist</TabsTrigger>
      </TabsList>
      <TabsContent value="child" className="mt-4">
        <ByChild />
      </TabsContent>
      <TabsContent value="therapist" className="mt-4">
        <ByTherapist />
      </TabsContent>
    </Tabs>
  );
}

function ByChild() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const queryClient = useQueryClient();
  const people = usePeople();
  const [studentId, setStudentId] = useState("");
  const [adding, setAdding] = useState(false);
  const plans = useQuery({
    queryKey: ["therapy-plans", tenantId, "student", studentId],
    queryFn: () => api.get<TherapyPlan[]>(`/students/${studentId}/therapy-plans`),
    enabled: /^\d+$/.test(studentId),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <PersonPicker label="Child" options={people.studentOptions} value={studentId} onChange={setStudentId} />
        {studentId && !adding && (
          <Button onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" />
            New plan
          </Button>
        )}
      </div>
      {adding && studentId && (
        <HrSection title={`New plan for ${people.studentName(Number(studentId))}`}>
          <OpsForm
            submitLabel="Create plan"
            fields={[
              people.therapistOptions.length
                ? { name: "therapistId", label: "Therapist", type: "select", required: true, options: people.therapistOptions }
                : { name: "therapistId", label: "Therapist id (not the staff id)", type: "number", required: true, min: 1 },
              { name: "sessionsPerWeek", label: "Sessions per week", type: "number", required: true, min: 1, max: 14, defaultValue: "2" },
              { name: "startDate", label: "Start", type: "date", required: true, defaultValue: new Date().toISOString().slice(0, 10) },
              { name: "endDate", label: "End", type: "date" },
              { name: "goal", label: "Goal", type: "textarea", required: true, wide: true },
            ]}
            validate={(v) => ({
              endDate: v.endDate && v.endDate < v.startDate ? "After the start" : undefined,
              sessionsPerWeek: Number(v.sessionsPerWeek) < 1 || Number(v.sessionsPerWeek) > 14 ? "From 1 to 14" : undefined,
              goal: v.goal.length > 2000 ? "At most 2000 characters" : undefined,
            })}
            onSubmit={async (v) => {
              const body: PlanRequest = {
                studentId: Number(studentId),
                therapistId: Number(v.therapistId),
                goal: v.goal,
                startDate: v.startDate,
                endDate: v.endDate || undefined,
                sessionsPerWeek: Number(v.sessionsPerWeek),
              };
              try {
                await api.post("/therapy-plans", body);
                toast.success("Plan created");
                setAdding(false);
                void queryClient.invalidateQueries({ queryKey: ["therapy-plans", tenantId] });
                return true;
              } catch (e) {
                toast.error(apiErrorMessage(e, "Could not create the plan."));
                return false;
              }
            }}
          />
          <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
        </HrSection>
      )}
      {studentId && (
        <QueryState q={plans} empty={!plans.data?.length} emptyText="No therapy plans for this child.">
          <div className="space-y-3">
            {(plans.data ?? []).map((p) => (
              <PlanCard key={p.id} plan={p} who={people.therapistName(p.therapistId)} />
            ))}
          </div>
        </QueryState>
      )}
    </div>
  );
}

function ByTherapist() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const people = usePeople();
  const [picked, setPicked] = useState("");
  // A signed-in therapist starts on their own schedule.
  const therapistId = picked || people.myTherapistId;
  const setTherapistId = setPicked;
  const today = new Date();
  const [from, setFrom] = useState(today.toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date(today.getTime() + 13 * 86_400_000).toISOString().slice(0, 10));
  const ok = /^\d+$/.test(therapistId);
  const days = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000;
  const rangeError = days < 0 ? "The end is before the start." : days > 93 ? "At most 93 days." : "";
  const plans = useQuery({
    queryKey: ["therapy-plans", tenantId, "therapist", therapistId],
    queryFn: () => api.get<TherapyPlan[]>(`/therapists/${therapistId}/plans`),
    enabled: ok,
  });
  const schedule = useQuery({
    queryKey: ["therapy-schedule", tenantId, therapistId, from, to],
    queryFn: () =>
      api.get<TherapySession[]>(
        `/therapists/${therapistId}/schedule${query({ from: isoWithZone(`${from}T00:00`), to: isoWithZone(`${to}T23:59`) })}`
      ),
    enabled: ok && !rangeError,
  });

  return (
    <div className="space-y-4">
      <PersonPicker label="Therapist" options={people.therapistOptions} value={therapistId} onChange={setTherapistId} />
      {ok && (
        <>
          <HrSection title="Schedule" hint="Sessions in the chosen period (at most 93 days).">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="schFrom">From</Label>
                <Input id="schFrom" type="date" className="mt-1 w-44" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="schTo">To</Label>
                <Input id="schTo" type="date" className="mt-1 w-44" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
            {rangeError ? (
              <p className="text-xs text-danger">{rangeError}</p>
            ) : (
              <QueryState q={schedule} empty={!schedule.data?.length} emptyText="No sessions in this period.">
                <ul className="space-y-1.5 text-sm">
                  {[...(schedule.data ?? [])]
                    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
                    .map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                        <span className="flex items-center gap-2">
                          <CalendarDays className="h-3.5 w-3.5 text-muted" />
                          <span className="font-medium text-heading">{fmtTime(s.startsAt)}</span>
                          <span className="text-xs text-muted">
                            {s.minutes} min · {people.studentName(s.studentId)}
                          </span>
                        </span>
                        <Badge variant={SESSION_VARIANT[s.status]}>{SESSION_STATUS_LABEL[s.status]}</Badge>
                      </li>
                    ))}
                </ul>
              </QueryState>
            )}
          </HrSection>
          <QueryState q={plans} empty={!plans.data?.length} emptyText="No plans for this therapist.">
            <div className="space-y-3">
              {(plans.data ?? []).map((p) => (
                <PlanCard key={p.id} plan={p} who={people.studentName(p.studentId)} />
              ))}
            </div>
          </QueryState>
        </>
      )}
    </div>
  );
}

function PlanCard({ plan, who }: { plan: TherapyPlan; who: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closed = !!plan.closedOn;
  const progress =
    plan.firstProgress != null && plan.lastProgress != null ? `progress ${plan.firstProgress}% → ${plan.lastProgress}%` : null;

  const close = async () => {
    if (!window.confirm("Close this plan? Planned sessions after today are cancelled.")) return;
    setClosing(true);
    try {
      await api.post(`/therapy-plans/${plan.id}/close`);
      toast.success("Plan closed");
      void queryClient.invalidateQueries({ queryKey: ["therapy-plans", tenantId] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not close the plan."));
    } finally {
      setClosing(false);
    }
  };

  return (
    <HrSection
      title={who}
      hint={`${when(plan.startDate)} – ${plan.endDate ? when(plan.endDate) : "open"} · ${plan.sessionsPerWeek} a week`}
      action={
        <div className="flex items-center gap-2">
          {closed ? <Badge variant="secondary">Closed {when(plan.closedOn)}</Badge> : <Badge variant="success">Active</Badge>}
          {!closed && (
            <Button size="sm" variant="ghost" disabled={closing} onClick={() => void close()}>
              {closing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Close plan
            </Button>
          )}
        </div>
      }
    >
      <p className="whitespace-pre-wrap text-sm text-heading">{plan.goal}</p>
      <p className="text-xs text-muted">
        {[`${plan.done} done`, `${plan.planned} planned`, plan.missed ? `${plan.missed} missed` : null, `${plan.hoursDone} h`, progress].filter(Boolean).join(" · ")}
      </p>
      <button type="button" className="flex items-center gap-1 text-sm font-semibold text-brand-600" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        Sessions
      </button>
      {open && <Sessions plan={plan} />}
    </HrSection>
  );
}

function Sessions({ plan }: { plan: TherapyPlan }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const queryKey = ["therapy-sessions", tenantId, plan.id];
  const q = useQuery({ queryKey, queryFn: () => api.get<TherapySession[]>(`/therapy-plans/${plan.id}/sessions`) });
  const reload = () => {
    void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: ["therapy-plans", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["therapy-schedule", tenantId] });
  };
  const list = [...(q.data ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  return (
    <div className="space-y-3">
      {!plan.closedOn && (
        <div className="rounded-xl bg-bg p-3">
          <OpsForm
            submitLabel="Plan sessions"
            fields={[
              { name: "date", label: "Date", type: "date", required: true },
              { name: "time", label: "Time (HH:MM)", required: true, placeholder: "09:30" },
              { name: "minutes", label: "Minutes", type: "number", required: true, min: 5, max: 480, defaultValue: "45" },
              { name: "weeks", label: "Repeat for weeks", type: "number", min: 1, max: 26, placeholder: "Once" },
            ]}
            validate={(v) => ({
              time: v.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? "Like 09:30" : undefined,
              minutes: Number(v.minutes) < 5 || Number(v.minutes) > 480 ? "From 5 to 480" : undefined,
              weeks: v.weeks && (Number(v.weeks) < 1 || Number(v.weeks) > 26) ? "From 1 to 26" : undefined,
            })}
            onSubmit={async (v) => {
              try {
                const r = await api.post<TherapySession[]>(`/therapy-plans/${plan.id}/sessions`, {
                  startsAt: isoWithZone(`${v.date}T${v.time}`),
                  minutes: Number(v.minutes),
                  weeks: v.weeks ? Number(v.weeks) : undefined,
                });
                toast.success(`${r?.length ?? 1} session(s) planned`);
                reload();
                return true;
              } catch (e) {
                toast.error(apiErrorMessage(e, "Could not plan the sessions."));
                return false;
              }
            }}
          />
        </div>
      )}
      <QueryState q={q} empty={!list.length} emptyText="No sessions yet.">
        <ul className="space-y-2">
          {list.map((s) => (
            <SessionRow key={s.id} s={s} onSaved={reload} />
          ))}
        </ul>
      </QueryState>
    </div>
  );
}

function SessionRow({ s, onSaved }: { s: TherapySession; onSaved: () => void }) {
  const api = useApiClient();
  const [editing, setEditing] = useState(false);
  return (
    <li className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="font-medium text-heading">{fmtTime(s.startsAt)}</span>
          <span className="ml-2 text-xs text-muted">{s.minutes} min{s.progress != null ? ` · progress ${s.progress}%` : ""}</span>
        </span>
        <span className="flex items-center gap-2">
          <Badge variant={SESSION_VARIANT[s.status]}>{SESSION_STATUS_LABEL[s.status]}</Badge>
          <Button size="sm" variant="ghost" onClick={() => setEditing(!editing)}>
            {editing ? "Close" : "Record"}
          </Button>
        </span>
      </div>
      {s.notes && !editing && <p className="mt-1 whitespace-pre-wrap text-xs text-heading">{s.notes}</p>}
      {editing && (
        <div className="mt-2">
          <OpsForm
            submitLabel="Save"
            fields={[
              {
                name: "status",
                label: "Status",
                type: "select",
                required: true,
                options: (Object.keys(SESSION_STATUS_LABEL) as SessionStatus[]).map((k) => ({ id: k, label: SESSION_STATUS_LABEL[k] })),
                defaultValue: s.status === "PLANNED" ? "DONE" : s.status,
              },
              { name: "progress", label: "Progress towards the goal (%)", type: "number", min: 0, max: 100, defaultValue: s.progress != null ? String(s.progress) : "" },
              { name: "notes", label: "Notes", type: "textarea", wide: true, defaultValue: s.notes ?? "" },
            ]}
            validate={(v) => ({
              progress: v.progress && (Number(v.progress) < 0 || Number(v.progress) > 100) ? "From 0 to 100" : undefined,
              notes: v.notes.length > 4000 ? "At most 4000 characters" : undefined,
            })}
            onSubmit={async (v) => {
              try {
                await api.put(`/therapy-sessions/${s.id}`, {
                  status: v.status,
                  progress: v.progress ? Number(v.progress) : undefined,
                  notes: v.notes || undefined,
                });
                toast.success("Session saved");
                setEditing(false);
                onSaved();
                return true;
              } catch (e) {
                toast.error(apiErrorMessage(e, "Could not save the session."));
                return false;
              }
            }}
          />
        </div>
      )}
    </li>
  );
}
