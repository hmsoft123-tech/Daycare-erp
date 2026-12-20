"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Pill as PillIcon, Plus, X } from "lucide-react";
import { Button, Card, Field, inputClass, LoadState, Notice, Pill, textareaClass } from "@/components/api/ui";
import { api, apiErrorMessage, query } from "@/lib/api";
import {
  CARE_LOG_LABEL,
  CARE_NEED_LABEL,
  formatDate,
  formatDateTime,
  INCIDENT_LABEL,
  SEVERITY_LABEL,
  type CareLog,
  type CareLogType,
  type CareNeed,
  type ChildIncident,
  type Dose,
  type Medication,
  type MedicationRequest,
} from "@/lib/parent-api";

const PAGE = 30;

/** Meals, naps, hygiene and health notes from the classroom. Corrections are new entries. */
export function CareTab({ studentId }: { studentId: number }) {
  const [type, setType] = useState<CareLogType | "">("");
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["child", studentId, "care-logs", type, page],
    queryFn: () => api.get<CareLog[]>(`/students/${studentId}/care-logs${query({ type: type || undefined, page, size: PAGE })}`),
  });
  const logs = q.data ?? [];
  const corrected = new Set(logs.map((l) => l.amendsId).filter(Boolean));

  return (
    <Card title="Daily care" hint="What the classroom recorded: meals, sleep, hygiene and health.">
      <div className="mb-3 flex flex-wrap gap-1.5">
        {(["", ...Object.keys(CARE_LOG_LABEL)] as (CareLogType | "")[]).map((t) => (
          <button
            key={t || "all"}
            type="button"
            onClick={() => {
              setType(t);
              setPage(0);
            }}
            className={`rounded-full px-3 py-1 text-xs font-bold ${type === t ? "bg-brand-500 text-white" : "bg-bg text-muted"}`}
          >
            {t ? CARE_LOG_LABEL[t] : "All"}
          </button>
        ))}
      </div>
      <LoadState q={q} empty={!logs.length} emptyText="Nothing recorded yet.">
        <ul className="space-y-2">
          {logs.map((l) => (
            <li key={l.id} className={`rounded-xl border border-border p-3 ${corrected.has(l.id) ? "opacity-50" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Pill tone="brand">{CARE_LOG_LABEL[l.type] ?? l.type}</Pill>
                <span className="text-[11px] text-muted">{formatDateTime(l.occurredAt)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-heading">{l.details}</p>
              <p className="mt-1 text-[11px] text-muted">
                {[l.recordedBy, l.amendsId ? "correction of an earlier note" : null, corrected.has(l.id) ? "corrected below" : null].filter(Boolean).join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      </LoadState>
      {(page > 0 || logs.length === PAGE) && (
        <div className="mt-3 flex justify-between">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</Button>
          <Button size="sm" variant="outline" disabled={logs.length < PAGE} onClick={() => setPage(page + 1)}>Older</Button>
        </div>
      )}
    </Card>
  );
}

/** Allergies and needs, medicine (with the parent's permission) and incident reports. */
export function HealthTab({ studentId }: { studentId: number }) {
  return (
    <div className="space-y-4">
      <CareNeeds studentId={studentId} />
      <Medicines studentId={studentId} />
      <Incidents studentId={studentId} />
    </div>
  );
}

function CareNeeds({ studentId }: { studentId: number }) {
  const q = useQuery({ queryKey: ["child", studentId, "care-needs"], queryFn: () => api.get<CareNeed[]>(`/students/${studentId}/care-needs`) });
  return (
    <Card title="Allergies and care needs" hint="Kept by the school. Ask the office to change them.">
      <LoadState q={q} empty={!q.data?.length} emptyText="None recorded.">
        <ul className="space-y-2">
          {(q.data ?? []).map((n) => (
            <li key={n.id} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-heading">{n.name}</p>
                <Pill>{CARE_NEED_LABEL[n.type] ?? n.type}</Pill>
                <Pill tone={n.severity === "HIGH" ? "danger" : n.severity === "MEDIUM" ? "warning" : "default"}>{SEVERITY_LABEL[n.severity]}</Pill>
              </div>
              {n.instructions && <p className="mt-1 text-xs text-muted">{n.instructions}</p>}
            </li>
          ))}
        </ul>
      </LoadState>
    </Card>
  );
}

const MED_TONE = { PENDING: "warning", APPROVED: "success", STOPPED: "default" } as const;
const MED_LABEL = { PENDING: "Needs your permission", APPROVED: "Allowed", STOPPED: "Stopped" } as const;

function Medicines({ studentId }: { studentId: number }) {
  const queryClient = useQueryClient();
  const key = ["child", studentId, "medications"];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Medication[]>(`/students/${studentId}/medications`) });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const reload = () => void queryClient.invalidateQueries({ queryKey: key });

  const answer = async (m: Medication, granted: boolean) => {
    if (!granted && !window.confirm(`Refuse ${m.medicine}? The school will not give it.`)) return;
    setBusy(m.id);
    setMessage(null);
    try {
      await api.post(`/students/${studentId}/medications/${m.id}/permission`, { granted });
      setMessage({ tone: "success", text: granted ? `${m.medicine} allowed.` : `${m.medicine} refused.` });
      reload();
    } catch (e) {
      setMessage({ tone: "error", text: apiErrorMessage(e, "Could not save your answer.") });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card
      title="Medicine"
      hint="The school gives medicine only with your permission."
      action={
        !adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add medicine
          </Button>
        )
      }
    >
      {adding && <MedicineForm studentId={studentId} onDone={(ok) => { setAdding(false); if (ok) reload(); }} />}
      {message && <div className="mb-3"><Notice tone={message.tone}>{message.text}</Notice></div>}
      <LoadState q={q} empty={!q.data?.length} emptyText="No medicine.">
        <ul className="space-y-2">
          {(q.data ?? []).map((m) => (
            <li key={m.id} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-bold text-heading">
                  <PillIcon className="h-4 w-4 text-brand-500" />
                  {m.medicine} · {m.dose}
                </p>
                <Pill tone={MED_TONE[m.status]}>{MED_LABEL[m.status]}</Pill>
              </div>
              <p className="mt-1 text-xs text-muted">
                {formatDate(m.startDate)} – {formatDate(m.endDate)} · at most {m.maxPerDay} a day
                {m.permittedBy ? ` · allowed by ${m.permittedBy}${m.permittedOnPaper ? " (on paper)" : ""}` : ""}
              </p>
              {m.instructions && <p className="mt-1 text-xs text-heading">{m.instructions}</p>}
              {m.status === "PENDING" && (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" loading={busy === m.id} onClick={() => void answer(m, true)}>
                    <Check className="h-3.5 w-3.5" />
                    Allow
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy === m.id} onClick={() => void answer(m, false)}>
                    <X className="h-3.5 w-3.5" />
                    Refuse
                  </Button>
                </div>
              )}
              {m.status !== "PENDING" && <Doses studentId={studentId} orderId={m.id} />}
            </li>
          ))}
        </ul>
      </LoadState>
    </Card>
  );
}

function Doses({ studentId, orderId }: { studentId: number; orderId: number }) {
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ["child", studentId, "doses", orderId],
    queryFn: () => api.get<Dose[]>(`/students/${studentId}/medications/${orderId}/doses`),
    enabled: open,
  });
  return (
    <div className="mt-2">
      <button type="button" className="text-xs font-bold text-brand-600" onClick={() => setOpen(!open)}>
        {open ? "Hide doses given" : "Doses given"}
      </button>
      {open && (
        <LoadState q={q} empty={!q.data?.length} emptyText="No doses given yet.">
          <ul className="mt-1 space-y-1">
            {(q.data ?? []).map((d) => (
              <li key={d.id} className="text-xs text-heading">
                {formatDateTime(d.givenAt)}
                <span className="text-muted">{[d.givenBy, d.notes].filter(Boolean).map((v) => ` · ${v}`).join("")}</span>
              </li>
            ))}
          </ul>
        </LoadState>
      )}
    </div>
  );
}

function MedicineForm({ studentId, onDone }: { studentId: number; onDone: (ok: boolean) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [v, setV] = useState({ medicine: "", dose: "", instructions: "", startDate: today, endDate: today, maxPerDay: "1" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  const save = async () => {
    const max = Number(v.maxPerDay);
    if (!v.medicine.trim() || !v.dose.trim()) return setError("Enter the medicine and the dose.");
    if (v.endDate < v.startDate) return setError("The last day is before the first day.");
    if (!Number.isInteger(max) || max < 1 || max > 24) return setError("Times a day: 1 to 24.");
    setSaving(true);
    setError(null);
    try {
      const body: MedicationRequest = {
        medicine: v.medicine.trim(),
        dose: v.dose.trim(),
        instructions: v.instructions.trim() || undefined,
        startDate: v.startDate,
        endDate: v.endDate,
        maxPerDay: max,
      };
      await api.post(`/students/${studentId}/medications`, body);
      onDone(true);
    } catch (e) {
      setError(apiErrorMessage(e, "Could not add the medicine."));
      setSaving(false);
    }
  };

  return (
    <div className="mb-4 space-y-3 rounded-xl bg-bg p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Medicine"><input className={inputClass} maxLength={200} value={v.medicine} onChange={set("medicine")} /></Field>
        <Field label="Dose"><input className={inputClass} maxLength={200} placeholder="e.g. 5 ml" value={v.dose} onChange={set("dose")} /></Field>
        <Field label="First day"><input type="date" className={inputClass} value={v.startDate} onChange={set("startDate")} /></Field>
        <Field label="Last day"><input type="date" className={inputClass} value={v.endDate} onChange={set("endDate")} /></Field>
        <Field label="At most times a day"><input type="number" min={1} max={24} className={inputClass} value={v.maxPerDay} onChange={set("maxPerDay")} /></Field>
      </div>
      <Field label="Instructions"><textarea rows={2} maxLength={2000} className={textareaClass} placeholder="e.g. after lunch" value={v.instructions} onChange={set("instructions")} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button loading={saving} onClick={() => void save()}>Add medicine</Button>
        <Button variant="outline" onClick={() => onDone(false)}>Cancel</Button>
      </div>
    </div>
  );
}

export function Incidents({ studentId }: { studentId: number }) {
  const queryClient = useQueryClient();
  const key = ["child", studentId, "incidents"];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<ChildIncident[]>(`/students/${studentId}/incidents?page=0&size=50`) });
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = q.data ?? [];
  const corrected = new Set(list.map((i) => i.amendsId).filter(Boolean));

  const acknowledge = async (i: ChildIncident) => {
    setBusy(i.id);
    setError(null);
    try {
      await api.post(`/students/${studentId}/incidents/${i.id}/acknowledge`);
      void queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      setError(apiErrorMessage(e, "Could not confirm."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title="Incident reports" hint="Please confirm that you have read each report.">
      {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
      <LoadState q={q} empty={!list.length} emptyText="No incidents.">
        <ul className="space-y-2">
          {list.map((i) => (
            <li key={i.id} className={`rounded-xl border p-3 ${i.severity === "HIGH" ? "border-danger/40" : "border-border"} ${corrected.has(i.id) ? "opacity-50" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-bold text-heading">
                  <AlertTriangle className={`h-4 w-4 ${i.severity === "HIGH" ? "text-danger" : "text-warning"}`} />
                  {INCIDENT_LABEL[i.type] ?? i.type}
                </p>
                <span className="text-[11px] text-muted">{formatDateTime(i.occurredAt)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-heading">{i.description}</p>
              {i.actionTaken && <p className="mt-1 text-xs text-muted">What we did: {i.actionTaken}</p>}
              <p className="mt-1 text-[11px] text-muted">
                {[i.recordedBy, i.amendsId ? "correction of an earlier report" : null].filter(Boolean).join(" · ")}
              </p>
              {i.acknowledgedAt ? (
                <Pill tone="success" className="mt-2">Read {formatDate(i.acknowledgedAt)}{i.acknowledgedBy ? ` by ${i.acknowledgedBy}` : ""}</Pill>
              ) : (
                !corrected.has(i.id) && (
                  <Button size="sm" className="mt-2" loading={busy === i.id} onClick={() => void acknowledge(i)}>
                    <Check className="h-3.5 w-3.5" />
                    I have read this
                  </Button>
                )
              )}
            </li>
          ))}
        </ul>
      </LoadState>
    </Card>
  );
}
