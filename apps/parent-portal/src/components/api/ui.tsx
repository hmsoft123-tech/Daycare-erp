"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, FileDown, Loader2 } from "lucide-react";
import { cn } from "@kinder-pilot/ui";
import { api, apiErrorMessage, downloadPdf } from "@/lib/api";
import { childColor, initials, type HomeResponse } from "@/lib/parent-api";

/** The parent's start data (`GET /parent/home`): children, today, fees, unread counts. */
export function useHome() {
  return useQuery({
    queryKey: ["parent-home"],
    queryFn: () => api.get<HomeResponse>("/parent/home"),
    staleTime: 30_000,
  });
}

export function Card({ title, hint, action, className, children }: {
  title?: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl bg-surface p-4 shadow-card sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && <h2 className="text-sm font-bold text-heading">{title}</h2>}
            {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <section>
      <h1 className="font-heading text-2xl font-bold text-heading lg:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </section>
  );
}

export function LoadState({ q, empty, emptyText, children }: {
  q: { isPending: boolean; isError: boolean; error: unknown; refetch?: () => unknown };
  empty?: boolean;
  emptyText?: string;
  children: React.ReactNode;
}) {
  if (q.isPending)
    return (
      <p className="flex items-center gap-2 py-4 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading…
      </p>
    );
  if (q.isError)
    return (
      <div className="flex flex-wrap items-center gap-3 py-3 text-sm">
        <span className="flex items-center gap-1.5 text-danger">
          <AlertCircle className="h-4 w-4" />
          {apiErrorMessage(q.error, "Could not load this.")}
        </span>
        {q.refetch && (
          <button type="button" className="text-xs font-bold text-brand-600" onClick={() => void q.refetch?.()}>
            Try again
          </button>
        )}
      </div>
    );
  if (empty) return <p className="py-3 text-sm text-muted">{emptyText ?? "Nothing here yet."}</p>;
  return <>{children}</>;
}

const PILL = {
  default: "bg-bg text-muted",
  success: "bg-soft-green text-success",
  warning: "bg-soft-yellow text-warning",
  danger: "bg-soft-red text-danger",
  brand: "bg-brand-50 text-brand-600",
} as const;

export function Pill({ tone = "default", children, className }: { tone?: keyof typeof PILL; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold", PILL[tone], className)}>{children}</span>;
}

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost"; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition disabled:opacity-60",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-brand-500 text-white hover:bg-brand-600",
        variant === "outline" && "border border-border bg-surface text-heading hover:bg-bg",
        variant === "ghost" && "text-brand-600 hover:bg-brand-50",
        className
      )}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function PdfButton({ path, fileName, label }: { path: string; fileName: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <Button
        size="sm"
        variant="outline"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await downloadPdf(path, fileName);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {!busy && <FileDown className="h-3.5 w-3.5" />}
        {label}
      </Button>
      {error && <span className="mt-1 text-[11px] text-danger">{error}</span>}
    </span>
  );
}

export function Avatar({ id, name, size = "md" }: { id: number; name: string; size?: "sm" | "md" | "lg" }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-bold text-white",
        size === "sm" ? "h-8 w-8 text-xs" : size === "lg" ? "h-16 w-16 text-lg" : "h-12 w-12 text-sm"
      )}
      style={{ backgroundColor: childColor(id) }}
    >
      {initials(name)}
    </div>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-heading outline-none transition focus:border-brand-400 focus:ring-4 focus:ring-brand-50";
export const textareaClass =
  "w-full rounded-xl border border-border bg-surface p-3 text-sm text-heading outline-none transition focus:border-brand-400 focus:ring-4 focus:ring-brand-50";

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export function Notice({ tone = "success", children }: { tone?: "success" | "error"; children: React.ReactNode }) {
  return (
    <p className={cn("rounded-xl px-3 py-2 text-xs font-medium", tone === "success" ? "bg-soft-green text-success" : "bg-soft-red text-danger")}>
      {children}
    </p>
  );
}

/** Tabs that pick one of the parent's children. */
export function ChildChips({ items, value, onChange }: { items: { studentId: number; name: string }[]; value: number | null; onChange: (id: number) => void }) {
  if (items.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((c) => (
        <button
          key={c.studentId}
          type="button"
          onClick={() => onChange(c.studentId)}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-bold transition",
            value === c.studentId ? "bg-brand-500 text-white" : "bg-surface text-heading shadow-card hover:bg-bg"
          )}
        >
          {c.name.split(" ")[0]}
        </button>
      ))}
    </div>
  );
}
