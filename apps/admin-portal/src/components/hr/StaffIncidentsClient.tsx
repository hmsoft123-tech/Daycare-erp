"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageSquarePlus, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import type { StepResponse } from "@/lib/hr-people-api";
import { Card, CardContent } from "@/components/ui/card";
import { useAccess } from "@/components/security/Can";
import { OpsForm } from "@/components/hr/staff/OpsForm";
import { useHrRecord } from "@/components/hr/staff/use-hr-record";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { INCIDENT_TYPES, optionLabel, SEVERITIES, type HrStaffDetail } from "@/lib/hr-staff-api";
import { hrUrl, useHrList } from "@/lib/hr-lists";
import { useBranchFilter } from "@/lib/hooks/use-branch-filter";
import { branchLabel, useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";
import { formatDate } from "@/lib/utils";

const SEVERITY_VARIANT: Record<string, "secondary" | "warning" | "danger" | "info"> = {
  LOW: "secondary",
  MEDIUM: "info",
  HIGH: "warning",
  CRITICAL: "danger",
};

const OUTCOMES = [
  { id: "RESOLVED", label: "Resolved" },
  { id: "INVESTIGATING", label: "Being investigated" },
  { id: "CLOSED", label: "Closed (no further action)" },
];

const isOpen = (status: string | null | undefined) => !status || ["OPEN", "REPORTED", "INVESTIGATING", "UNDER_INVESTIGATION"].includes(status.toUpperCase());

/** Investigation notes on an incident (phase 5: `GET/POST /hr/governance/incidents/{id}/steps`). */
function IncidentSteps({ id, canAdd }: { id: number; canAdd: boolean }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const queryKey = ["hr-incident-steps", tenantId, id];
  const q = useQuery({ queryKey, queryFn: () => api.get<StepResponse[]>(`/hr/governance/incidents/${id}/steps`), enabled: open, retry: 0 });

  const add = async () => {
    if (!note.trim()) return;
    setSaving(true);
    try {
      queryClient.setQueryData(queryKey, await api.post<StepResponse[]>(`/hr/governance/incidents/${id}/steps`, { note: note.trim() }));
      setNote("");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not add the note."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2">
      <button type="button" className="text-xs font-semibold text-brand-600" onClick={() => setOpen(!open)}>
        {open ? "Hide investigation notes" : "Investigation notes"}
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-xl bg-bg p-3">
          {q.isPending ? (
            <p className="text-xs text-muted">Loading…</p>
          ) : q.isError ? (
            <p className="text-xs text-danger">{apiErrorMessage(q.error, "Could not load the notes.")}</p>
          ) : !q.data?.length ? (
            <p className="text-xs text-muted">No notes yet.</p>
          ) : (
            <ol className="space-y-1.5">
              {q.data.map((st) => (
                <li key={st.id} className="text-xs">
                  <p className="whitespace-pre-wrap text-heading">{st.note}</p>
                  <p className="text-[11px] text-muted">{[st.createdBy, st.createdAt ? formatDate(st.createdAt) : null].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ol>
          )}
          {canAdd && (
            <div className="flex flex-wrap items-end gap-2">
              <Textarea rows={2} maxLength={4000} className="min-w-[220px] flex-1" placeholder="What was done or found" value={note} onChange={(e) => setNote(e.target.value)} />
              <Button size="sm" disabled={saving || !note.trim()} onClick={() => void add()}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquarePlus className="h-3.5 w-3.5" />}
                Add note
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ResolveIncident({ id }: { id: number }) {
  const record = useHrRecord();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        Resolve
      </Button>
    );
  }
  return (
    <div className="mt-3 rounded-xl bg-bg p-3">
      <OpsForm
        submitLabel="Save outcome"
        fields={[
          { name: "status", label: "Outcome", type: "select", options: OUTCOMES, required: true, defaultValue: "RESOLVED" },
          { name: "correctiveAction", label: "Corrective action", placeholder: "e.g. Ratio rota changed for outdoor play" },
          { name: "resolutionNotes", label: "Findings", type: "textarea", required: true },
        ]}
        onSubmit={async (v) => {
          const ok = await record(
            `/hr/governance/incidents/${id}/resolve`,
            { status: v.status, resolutionNotes: v.resolutionNotes, correctiveAction: v.correctiveAction || undefined },
            "Incident updated",
            "put"
          );
          if (ok) setOpen(false);
          return !!ok;
        }}
      />
    </div>
  );
}

/** Workplace & child-safety incidents (module 7.8): log, list, resolve. Follows the branch switcher. */
export function StaffIncidentsClient() {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const selected = useBranchFilter() ?? null;
  const { branches } = useBranches();
  const access = useAccess();
  const canLog = access("hr.incidentLog");
  const canManage = access("hr.governance");
  const canSteps = access("hr.people");
  const record = useHrRecord();
  const [safetyOnly, setSafetyOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(true);

  const staff = useQuery({
    queryKey: ["hr-staff-list", tenantId, null],
    queryFn: () => api.get<HrStaffDetail[]>("/hr/staff"),
    enabled: canLog && access("hr.staff"),
  });
  const staffOptions = (staff.data ?? [])
    .filter((s) => !["RESIGNED", "TERMINATED"].includes(s.status))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((s) => ({ id: String(s.id), label: `${s.fullName}${s.designation ? ` · ${s.designation}` : ""}` }));

  const incidents = useHrList(
    "incident",
    hrUrl("/hr/governance/incidents", { branchId: selected, isChildSafetyViolation: safetyOnly ? true : undefined }),
    { enabled: canManage }
  );
  const shown = incidents.entries.filter((e) => !openOnly || isOpen(e.record.status));

  return (
    <div className="space-y-6">
      {canLog && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-heading text-base font-bold text-heading">Log an incident</h2>
            <OpsForm
              submitLabel="Log incident"
              fields={[
                { name: "incidentType", label: "Type", type: "select", options: INCIDENT_TYPES, required: true, defaultValue: "CHILD_SAFETY" },
                { name: "severity", label: "Severity", type: "select", options: SEVERITIES, required: true, defaultValue: "MEDIUM" },
                {
                  name: "branchId",
                  label: "Branch",
                  type: "select",
                  options: branches.map((b) => ({ id: b.code, label: b.name })),
                  required: true,
                  defaultValue: selected ?? branches[0]?.code ?? "",
                },
                { name: "reporterStaffId", label: "Staff member involved / reporting", type: "select", options: staffOptions, placeholder: staff.isPending ? "Loading staff…" : "Select (optional)" },
                { name: "childInvolvedId", label: "Child involved (student ID)", type: "number", min: 1 },
                { name: "description", label: "What happened", type: "textarea", required: true },
                { name: "isChildSafetyViolation", label: "This is a child-safety violation (raises an alert on the HR dashboard)", type: "checkbox" },
              ]}
              onSubmit={async (v) =>
                !!(await record(
                  "/hr/governance/incidents",
                  {
                    branchId: v.branchId || undefined,
                    reporterStaffId: v.reporterStaffId ? Number(v.reporterStaffId) : undefined,
                    incidentType: v.incidentType,
                    severity: v.severity,
                    description: v.description,
                    childInvolvedId: v.childInvolvedId ? Number(v.childInvolvedId) : undefined,
                    isChildSafetyViolation: v.isChildSafetyViolation === "true",
                  },
                  "Incident logged"
                ))
              }
            />
          </CardContent>
        </Card>
      )}

      {canManage && <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-base font-bold text-heading">Incidents</h2>
            <div className="flex flex-wrap gap-4 text-xs font-semibold text-muted">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
                Open only
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={safetyOnly} onChange={(e) => setSafetyOnly(e.target.checked)} />
                Child-safety only
              </label>
            </div>
          </div>
          {incidents.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
          ) : incidents.isError ? (
            <p className="text-sm text-danger">{apiErrorMessage(incidents.error, "Could not load incidents.")}</p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-muted">No incidents here.</p>
          ) : (
            <ul className="space-y-2">
              {shown.map(({ record: i, staffId, staffName }) => (
                <li
                  key={i.id}
                  className={`rounded-xl border p-3 text-sm ${i.isChildSafetyViolation ? "border-danger/40 bg-soft-red/30" : "border-border"}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-semibold text-heading">
                      {i.isChildSafetyViolation && <ShieldAlert className="h-4 w-4 text-danger" />}
                      #{i.id} · {optionLabel(INCIDENT_TYPES, i.incidentType)}
                    </p>
                    <div className="flex items-center gap-2">
                      {i.severity && <Badge variant={SEVERITY_VARIANT[i.severity] ?? "secondary"}>{optionLabel(SEVERITIES, i.severity)}</Badge>}
                      <Badge variant={isOpen(i.status) ? "warning" : "success"} className="capitalize">
                        {(i.status ?? "open").replace(/_/g, " ").toLowerCase()}
                      </Badge>
                      {canManage && isOpen(i.status) && <ResolveIncident id={i.id} />}
                    </div>
                  </div>
                  <p className="mt-1 text-heading">{i.description}</p>
                  <p className="mt-1 text-xs text-muted">
                    {i.createdAt ? formatDate(i.createdAt) : ""} · {branchLabel(branches, i.branchId)}
                    {staffId ? (
                      <>
                        {" · "}
                        <Link href={`/hr/staff/${staffId}`} className="hover:text-brand-600">{staffName}</Link>
                      </>
                    ) : null}
                    {i.childInvolvedId != null && (
                      <>
                        {" · "}
                        <Link href={`/students/${i.childInvolvedId}`} className="hover:text-brand-600">Student #{i.childInvolvedId}</Link>
                      </>
                    )}
                    {i.reporterUsername ? ` · logged by ${i.reporterUsername}` : ""}
                  </p>
                  {i.resolutionNotes && <p className="mt-1 text-xs text-heading">Findings: {i.resolutionNotes}</p>}
                  {canManage && <IncidentSteps id={i.id} canAdd={canSteps && isOpen(i.status)} />}
                  {staffId && isOpen(i.status) ? (
                    <Link href={`/hr/staff/${staffId}`} className="mt-1 inline-block text-xs font-semibold text-brand-600">
                      Issue disciplinary action →
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>}
    </div>
  );
}
