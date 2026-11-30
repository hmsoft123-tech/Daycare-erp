"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type OpsField = {
  name: string;
  label: string;
  /** `checkbox` values are "true" or "" */
  type?: "text" | "date" | "number" | "url" | "email" | "textarea" | "select" | "checkbox";
  required?: boolean;
  placeholder?: string;
  options?: { id: string; label: string }[];
  /** Spans both columns */
  wide?: boolean;
  defaultValue?: string;
  min?: number;
  max?: number;
  step?: string;
};

type Props = {
  fields: OpsField[];
  submitLabel: string;
  disabled?: boolean;
  /** Extra validation across fields; return field → message */
  validate?: (values: Record<string, string>) => Record<string, string | undefined>;
  /** Resolve true to clear the form */
  onSubmit: (values: Record<string, string>) => Promise<boolean>;
  className?: string;
};

const initial = (fields: OpsField[]) => Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? ""]));

/** Small two-column form for one `/hr/operations/**` write. */
export function OpsForm({ fields, submitLabel, disabled, validate, onSubmit, className }: Props) {
  const [values, setValues] = useState<Record<string, string>>(() => initial(fields));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = (name: string, value: string) => setValues((v) => ({ ...v, [name]: value }));

  const submit = async () => {
    const next: Record<string, string> = {};
    for (const f of fields) {
      const v = (values[f.name] ?? "").trim();
      if (f.required && !v) next[f.name] = `${f.label} is required`;
      else if (v && f.type === "number" && Number.isNaN(Number(v))) next[f.name] = "Enter a number";
      else if (v && f.type === "url" && !/^https?:\/\//i.test(v)) next[f.name] = "Must start with http(s)://";
    }
    for (const [k, msg] of Object.entries(validate?.(values) ?? {})) if (msg) next[k] = msg;
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const trimmed = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
      if (await onSubmit(trimmed)) setValues(initial(fields));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => {
          const id = `ops-${f.name}`;
          if (f.type === "checkbox") {
            return (
              <label key={f.name} htmlFor={id} className="flex items-start gap-2 text-sm sm:col-span-2">
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  checked={values[f.name] === "true"}
                  onCheckedChange={(v) => set(f.name, v === true ? "true" : "")}
                />
                <span>{f.label}</span>
              </label>
            );
          }
          return (
            <div key={f.name} className={f.wide || f.type === "textarea" ? "sm:col-span-2" : undefined}>
              <Label htmlFor={id}>
                {f.label}
                {f.required && <span className="text-danger"> *</span>}
              </Label>
              {f.type === "select" ? (
                <Select value={values[f.name]} onValueChange={(v) => set(f.name, v)}>
                  <SelectTrigger id={id} className="mt-1"><SelectValue placeholder={f.placeholder ?? "Select"} /></SelectTrigger>
                  <SelectContent>
                    {(f.options ?? []).map((o) => (
                      <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : f.type === "textarea" ? (
                <Textarea id={id} className="mt-1" rows={2} placeholder={f.placeholder} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} />
              ) : (
                <Input
                  id={id}
                  className="mt-1"
                  type={f.type === "url" ? "url" : f.type ?? "text"}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  placeholder={f.placeholder}
                  value={values[f.name]}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              )}
              {errors[f.name] && <p className="mt-1 text-xs text-danger">{errors[f.name]}</p>}
            </div>
          );
        })}
      </div>
      <Button type="button" size="sm" onClick={() => void submit()} disabled={saving || disabled}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        {submitLabel}
      </Button>
    </div>
  );
}
