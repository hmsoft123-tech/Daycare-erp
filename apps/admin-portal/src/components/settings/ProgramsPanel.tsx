"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Loader2, Pencil, Plus, Power, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useCan } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  EMPTY_PROGRAM,
  programAgeLabel,
  programBody,
  programForm,
  usePrograms,
  validateProgram,
  type Program,
  type ProgramForm,
} from "@/lib/programs-api";

/**
 * Company programs (grades): `GET/POST /programs`, `PUT/DELETE /programs/{id}`,
 * `POST /programs/{id}/activate`. Created once by the admin; classrooms and fees
 * then choose from this list.
 */
export function ProgramsPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const canRead = useCan("programs.read");
  const canManage = useCan("programs.manage");
  const [showInactive, setShowInactive] = useState(false);
  const { data, isPending, isError, error, refetch } = usePrograms(showInactive);
  const programs = data ?? [];

  const [modal, setModal] = useState<{ id: number | null; initial: ProgramForm } | null>(null);
  const [switchingOff, setSwitchingOff] = useState<Program | null>(null);
  const [busy, setBusy] = useState(false);

  // A rename shows on classrooms, fees and students too, so their lists are refreshed.
  const refresh = () => {
    for (const queryKey of [["programs"], ["classrooms"], ["fee-rules"], ["fee-programs"]]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  const save = async (form: ProgramForm) => {
    if (!modal || busy) return;
    setBusy(true);
    try {
      const body = programBody(form);
      if (modal.id != null) await api.put(`/programs/${modal.id}`, body);
      else await api.post("/programs", body);
      toast.success(modal.id != null ? `Updated “${body.name}”` : `Created “${body.name}”`);
      setModal(null);
      refresh();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the program."));
    } finally {
      setBusy(false);
    }
  };

  const switchOff = async () => {
    if (!switchingOff || busy) return;
    setBusy(true);
    try {
      await api.delete(`/programs/${switchingOff.id}`);
      toast.success(`“${switchingOff.name}” switched off`);
      setSwitchingOff(null);
      refresh();
    } catch (e) {
      // 409 names the classrooms and fees still using it.
      toast.error(apiErrorMessage(e, "Could not switch the program off."));
    } finally {
      setBusy(false);
    }
  };

  const activate = async (p: Program) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post(`/programs/${p.id}/activate`);
      toast.success(`“${p.name}” switched on`);
      refresh();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not switch the program on."));
    } finally {
      setBusy(false);
    }
  };

  if (!canRead) {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-muted">Your role cannot see the program list.</CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-heading">
              <GraduationCap className="h-4 w-4 text-brand-500" />
              Programs (grades)
            </h2>
            <p className="text-xs text-muted">
              One list for the whole company. Classrooms and fees choose a program from here.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted">
              <Switch checked={showInactive} onCheckedChange={setShowInactive} />
              Show switched off
            </label>
            {canManage && (
              <Button size="sm" onClick={() => setModal({ id: null, initial: EMPTY_PROGRAM })}>
                <Plus className="h-4 w-4" />
                Add program
              </Button>
            )}
          </div>
        </div>

        {isPending ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading programs…
          </div>
        ) : isError ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-danger">{apiErrorMessage(error, "Could not load programs.")}</span>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : programs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#DFE3E8] px-4 py-8 text-center text-sm text-muted">
            No programs yet.{canManage ? " Add Nursery, Playgroup and the rest before creating classrooms and fees." : ""}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Order</th>
                  <th className="py-2 pr-4 font-semibold">Program</th>
                  <th className="py-2 pr-4 font-semibold">Code</th>
                  <th className="py-2 pr-4 font-semibold">Ages</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  {canManage && <th className="py-2 text-right font-semibold">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5]">
                {programs.map((p) => (
                  <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                    <td className="py-2 pr-4 text-muted">{p.displayOrder}</td>
                    <td className="py-2 pr-4 font-medium text-heading">{p.name}</td>
                    <td className="py-2 pr-4">{p.code || "—"}</td>
                    <td className="py-2 pr-4">{programAgeLabel(p) ?? "—"}</td>
                    <td className="py-2 pr-4">
                      <Badge variant={p.active ? "success" : "secondary"}>{p.active ? "Active" : "Switched off"}</Badge>
                    </td>
                    {canManage && (
                      <td className="py-2">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => setModal({ id: p.id, initial: programForm(p) })}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {p.active ? (
                            <Button size="sm" variant="ghost" aria-label={`Switch off ${p.name}`} onClick={() => setSwitchingOff(p)}>
                              <Power className="h-4 w-4 text-danger" />
                            </Button>
                          ) : (
                            <Button size="sm" variant="ghost" disabled={busy} aria-label={`Switch on ${p.name}`} onClick={() => void activate(p)}>
                              <RotateCcw className="h-4 w-4 text-brand-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <ProgramModal
        open={!!modal}
        editing={modal?.id != null}
        initial={modal?.initial ?? EMPTY_PROGRAM}
        saving={busy}
        onCancel={() => setModal(null)}
        onSave={(f) => void save(f)}
      />

      <ModalPortal open={!!switchingOff} onClose={busy ? () => {} : () => setSwitchingOff(null)} closeOnBackdrop={!busy}>
        <div className="space-y-3 px-6 py-5">
          <h2 className="font-heading text-lg font-bold text-heading">Switch off “{switchingOff?.name}”?</h2>
          <p className="text-sm text-muted">
            Nothing is deleted. It disappears from the dropdowns for new classrooms and fees. A program that still has
            classrooms or active fees cannot be switched off: move or switch them off first.
          </p>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button variant="outline" disabled={busy} onClick={() => setSwitchingOff(null)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy} onClick={() => void switchOff()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Switch off
          </Button>
        </div>
      </ModalPortal>
    </Card>
  );
}

function ProgramModal({
  open,
  editing,
  initial,
  saving,
  onCancel,
  onSave,
}: {
  open: boolean;
  editing: boolean;
  initial: ProgramForm;
  saving: boolean;
  onCancel: () => void;
  onSave: (form: ProgramForm) => void;
}) {
  const [form, setForm] = useState<ProgramForm>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setForm(initial);
    setErrors({});
  }, [open, initial]);

  const set = (key: keyof ProgramForm, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const submit = () => {
    const next = validateProgram(form);
    setErrors(next);
    if (!Object.keys(next).length) onSave(form);
  };
  const close = saving ? () => {} : onCancel;

  const field = (key: keyof ProgramForm, label: string, props: { type?: string; placeholder?: string } = {}) => (
    <div>
      <Label htmlFor={`program-${key}`}>{label}</Label>
      <Input
        id={`program-${key}`}
        className="mt-1"
        type={props.type ?? "text"}
        min={props.type === "number" ? 0 : undefined}
        placeholder={props.placeholder}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
      />
      {errors[key] && <p className="mt-1 text-xs text-danger">{errors[key]}</p>}
    </div>
  );

  return (
    <ModalPortal open={open} onClose={close} closeOnBackdrop={!saving}>
      <div className="flex shrink-0 items-start justify-between border-b border-[#F1F3F5] px-6 py-5">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-heading">
            <GraduationCap className="h-5 w-5 text-brand-500" />
            {editing ? "Edit program" : "Add program"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {editing ? "A new name also shows on this program's classrooms, fees and students." : "For example Nursery, Playgroup or Toddler."}
          </p>
        </div>
        <button type="button" onClick={close} disabled={saving} className="rounded-full p-2 text-muted hover:bg-bg" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("name", "Name", { placeholder: "Nursery" })}
          {field("code", "Code (optional)", { placeholder: "NUR" })}
          {field("ageFromMonths", "Age from (months)", { type: "number", placeholder: "36" })}
          {field("ageToMonths", "Age to (months)", { type: "number", placeholder: "48" })}
          {field("displayOrder", "Order in lists", { type: "number", placeholder: "1" })}
        </div>
      </div>
      <div className="flex shrink-0 justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" disabled={saving} onClick={submit}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {editing ? "Save changes" : "Create program"}
        </Button>
      </div>
    </ModalPortal>
  );
}
