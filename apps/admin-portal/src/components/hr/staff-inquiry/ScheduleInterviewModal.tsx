"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { INTERVIEW_TYPES, toLocalTime, type InterviewType } from "@/lib/hr-recruitment-api";

/** Body for `POST /hr/recruitment/inquiries/{id}/schedule-interview` */
export type ScheduleInterviewBody = {
  interviewType: InterviewType;
  scheduledDate: string;
  scheduledTime: string;
  interviewerNames: string;
  classroomId?: string;
  notes?: string;
};

type Props = {
  open: boolean;
  candidateName: string | null;
  /** Pre-selects the classroom demo when the card was dropped on Demo / Assessment */
  defaultType?: InterviewType;
  onCancel: () => void;
  onConfirm: (body: ScheduleInterviewBody) => Promise<void>;
};

export function ScheduleInterviewModal({ open, candidateName, defaultType = "IN_PERSON", onCancel, onConfirm }: Props) {
  const [interviewType, setInterviewType] = useState<InterviewType>(defaultType);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("11:00");
  const [interviewers, setInterviewers] = useState("");
  const [classroomId, setClassroomId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setInterviewType(defaultType);
    setDate("");
    setTime("11:00");
    setInterviewers("");
    setClassroomId("");
    setNotes("");
    setErrors({});
  }, [open, defaultType]);

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!date) next.date = "Date required";
    if (!time) next.time = "Time required";
    if (!interviewers.trim()) next.interviewers = "Add at least one interviewer";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      await onConfirm({
        interviewType,
        scheduledDate: date,
        scheduledTime: toLocalTime(time),
        interviewerNames: interviewers.trim(),
        classroomId: classroomId.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal open={open && !!candidateName} onClose={saving ? () => undefined : onCancel}>
      <div className="flex shrink-0 items-start justify-between border-b border-[#F1F3F5] px-6 py-5">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-heading">
            <CalendarClock className="h-5 w-5 text-brand-500" />
            Schedule interview
          </h2>
          {candidateName && (
            <p className="mt-1 text-sm text-muted">
              For <span className="font-semibold text-heading">{candidateName}</span>
            </p>
          )}
        </div>
        <button type="button" onClick={onCancel} disabled={saving} className="rounded-full p-2 text-muted hover:bg-bg" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div>
          <Label>Interview type</Label>
          <Select value={interviewType} onValueChange={(v) => setInterviewType(v as InterviewType)}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              {INTERVIEW_TYPES.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {interviewType === "CLASSROOM_DEMO" && (
            <p className="mt-1 text-xs text-muted">A classroom demo moves the candidate to Demo / Assessment.</p>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="interviewDate">Date</Label>
            <Input id="interviewDate" type="date" className="mt-1" value={date} onChange={(e) => setDate(e.target.value)} />
            {errors.date && <p className="mt-1 text-xs text-danger">{errors.date}</p>}
          </div>
          <div>
            <Label htmlFor="interviewTime">Time</Label>
            <Input id="interviewTime" type="time" className="mt-1" value={time} onChange={(e) => setTime(e.target.value)} />
            {errors.time && <p className="mt-1 text-xs text-danger">{errors.time}</p>}
          </div>
        </div>
        <div>
          <Label htmlFor="interviewers">Interviewers</Label>
          <Input
            id="interviewers"
            className="mt-1"
            placeholder="e.g. Principal Fatima, Head Teacher Sara"
            value={interviewers}
            onChange={(e) => setInterviewers(e.target.value)}
          />
          {errors.interviewers && <p className="mt-1 text-xs text-danger">{errors.interviewers}</p>}
        </div>
        {interviewType === "CLASSROOM_DEMO" && (
          <div>
            <Label htmlFor="classroomId">Classroom (optional)</Label>
            <Input
              id="classroomId"
              className="mt-1"
              placeholder="e.g. TODDLER-A"
              value={classroomId}
              onChange={(e) => setClassroomId(e.target.value)}
            />
          </div>
        )}
        <div>
          <Label htmlFor="interviewNotes">Notes (optional)</Label>
          <Textarea
            id="interviewNotes"
            className="mt-1"
            rows={3}
            placeholder="Bring certificates, prepare a 10-minute phonics lesson…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>

      <div className="flex shrink-0 justify-end gap-3 border-t border-[#F1F3F5] bg-bg/40 px-6 py-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="button" onClick={() => void submit()} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Save &amp; schedule
        </Button>
      </div>
    </ModalPortal>
  );
}
