"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, School, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModalPortal } from "@/components/ui/modal-portal";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCan } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import {
  EMPTY_CLASSROOM,
  branchClassroomsPath,
  classroomBody,
  useBranchClassrooms,
  validateClassroom,
  type ApiClassroom,
  type ClassroomForm,
} from "@/lib/classrooms-api";
import { useBranches } from "@/lib/hooks/use-branches";
import { programAgeLabel, usePrograms } from "@/lib/programs-api";
import { useTenantStore } from "@/lib/tenant-store";

/**
 * Classrooms of one branch from the API, with "Add classroom": the room picks a
 * program from `GET /programs` (the program sets the fee, the room the seats).
 */
export function ApiClassroomsList() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const canManage = useCan("classroom.manage");
  const { branches, isLoading: branchesLoading } = useBranches();
  const switcherBranch = useTenantStore((s) => s.currentBranchId);

  // The top switcher's branch when one is picked, else the first branch.
  const [branchId, setBranchId] = useState("");
  // useBranches may build a new array each render, so the effect keys on the ids.
  const branchKey = branches.map((b) => `${b.id}:${b.code}`).join(",");
  useEffect(() => {
    const fromSwitcher = branches.find((b) => b.code === switcherBranch || b.id === switcherBranch);
    if (fromSwitcher) setBranchId(fromSwitcher.id);
    else setBranchId((current) => current || branches[0]?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchKey, switcherBranch]);

  const { data, isPending, isError, error, refetch } = useBranchClassrooms(branchId);
  const rooms = data ?? [];
  const branchName = branches.find((b) => b.id === branchId)?.name ?? branchId;

  const programsQuery = usePrograms();
  const programs = (programsQuery.data ?? []).filter((p) => p.active);

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<ClassroomForm>(EMPTY_CLASSROOM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = (key: keyof ClassroomForm, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    const next = validateClassroom(form, programs.length > 0);
    setErrors(next);
    if (Object.keys(next).length || !branchId) return;
    setSaving(true);
    try {
      const created = await api.post<ApiClassroom>(branchClassroomsPath(branchId), classroomBody(form));
      toast.success(`Classroom “${created.name ?? form.name}” created`);
      setCreating(false);
      void queryClient.invalidateQueries({ queryKey: ["classrooms"] });
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not create the classroom."));
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof ClassroomForm, label: string, props: { type?: string; placeholder?: string } = {}) => (
    <div>
      <Label htmlFor={`room-${key}`}>{label}</Label>
      <Input
        id={`room-${key}`}
        className="mt-1"
        type={props.type ?? "text"}
        min={props.type === "number" ? 1 : undefined}
        placeholder={props.placeholder}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
      />
      {errors[key] && <p className="mt-1 text-xs text-danger">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Each classroom belongs to a program. The program decides the fee; the classroom decides the room and the seats.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 1 && (
            <Select value={branchId} onValueChange={setBranchId}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Select branch" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {canManage && (
            <Button
              size="sm"
              disabled={!branchId}
              onClick={() => {
                setForm(EMPTY_CLASSROOM);
                setErrors({});
                setCreating(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add classroom
            </Button>
          )}
        </div>
      </div>

      {!branchId ? (
        <p className="text-sm text-muted">{branchesLoading ? "Loading branches…" : "No branch is available for your account."}</p>
      ) : isPending ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading classrooms…
        </div>
      ) : isError ? (
        <div className="flex items-center gap-3 text-sm">
          <span className="text-danger">{apiErrorMessage(error, "Could not load classrooms.")}</span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : rooms.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#DFE3E8] px-4 py-10 text-center text-sm text-muted">
          No classrooms in {branchName} yet.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.map((room) => {
            const enrolled = room.currentEnrolledCount ?? (room.capacity != null && room.availableSeats != null ? room.capacity - room.availableSeats : null);
            return (
              <Link key={room.id} href={`/classrooms/${room.id}`}>
                <Card className="h-full transition hover:shadow-card-hover">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50">
                        <School className="h-5 w-5 text-brand-600" />
                      </div>
                      <div className="flex flex-wrap justify-end gap-1">
                        {room.ageGroupOrGrade && <Badge variant="info">{room.ageGroupOrGrade}</Badge>}
                        {room.active === false && <Badge variant="secondary">Inactive</Badge>}
                      </div>
                    </div>
                    <div>
                      <h3 className="font-heading text-base font-bold text-heading">{room.name || room.code}</h3>
                      <p className="text-xs text-muted">
                        {[room.code, room.roomNumber && `Room ${room.roomNumber}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-heading">
                        <Users className="h-3.5 w-3.5 text-muted" />
                        {enrolled ?? "—"}
                        {room.capacity != null ? ` / ${room.capacity}` : ""} children
                      </span>
                      {room.hasVacancy === false ? (
                        <Badge variant="warning">Full</Badge>
                      ) : room.availableSeats != null ? (
                        <span className="text-xs text-muted">{room.availableSeats} seats free</span>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <ModalPortal open={creating} onClose={saving ? () => {} : () => setCreating(false)} closeOnBackdrop={!saving}>
        <div className="flex shrink-0 items-start justify-between border-b border-[#F1F3F5] px-6 py-5">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-heading">
              <School className="h-5 w-5 text-brand-500" />
              Add classroom
            </h2>
            <p className="mt-1 text-sm text-muted">Branch {branchName}</p>
          </div>
          <button type="button" onClick={() => setCreating(false)} disabled={saving} className="rounded-full p-2 text-muted hover:bg-bg" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Name", { placeholder: "Rose" })}
            {field("code", "Code", { placeholder: "ROSE" })}
            <div className="sm:col-span-2">
              <Label>Program</Label>
              <Select value={form.programId} onValueChange={(v) => set("programId", v)} disabled={programsQuery.isPending}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder={programsQuery.isPending ? "Loading programs…" : "Choose a program"} />
                </SelectTrigger>
                <SelectContent>
                  {programs.map((p) => {
                    const ages = programAgeLabel(p);
                    return (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name}
                        {ages ? ` · ${ages}` : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {programsQuery.isError && (
                <p className="mt-1 text-xs text-danger">{apiErrorMessage(programsQuery.error, "Could not load programs.")}</p>
              )}
              {!programsQuery.isPending && !programsQuery.isError && programs.length === 0 && (
                <p className="mt-1 text-xs text-muted">No programs yet: an admin adds them under Settings → Programs.</p>
              )}
              {errors.programId && <p className="mt-1 text-xs text-danger">{errors.programId}</p>}
            </div>
            {field("roomNumber", "Room number (optional)", { placeholder: "R-1" })}
            {field("capacity", "Seats (optional)", { type: "number", placeholder: "20" })}
          </div>
        </div>
        <div className="flex shrink-0 justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
          <Button type="button" variant="outline" disabled={saving} onClick={() => setCreating(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={saving} onClick={() => void submit()}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Create classroom
          </Button>
        </div>
      </ModalPortal>
    </div>
  );
}
