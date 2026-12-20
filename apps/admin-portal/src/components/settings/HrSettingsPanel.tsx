"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCan } from "@/components/security/Can";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { query } from "@/lib/billing-api";
import { WEEK_DAYS, type HrSettingsResponse, type HrSettingsValues, type WeekDay } from "@/lib/hr-people-api";
import { useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";

const COMPANY = "__company";
const INHERIT = "__inherit";
const dayLabel = (d: WeekDay) => d.charAt(0) + d.slice(1).toLowerCase();

/**
 * HR settings (`/school-settings/hr`): work days (they decide working and paid days on the
 * salary sheet) and the two-person rule for payroll. PUT replaces every value.
 */
export function HrSettingsPanel() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const { branches } = useBranches();
  const canView = useCan("hr.settingsView");
  const canEdit = useCan("settings.school");
  const [scope, setScope] = useState(COMPANY);
  const branchId = scope === COMPANY ? undefined : scope;
  const queryKey = ["hr-settings", tenantId, branchId ?? null];
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<HrSettingsResponse>(`/school-settings/hr${query({ branchId })}`),
    enabled: canView,
  });

  /** null = use the company's (branches only) */
  const [days, setDays] = useState<Set<WeekDay> | null>(null);
  const [twoPerson, setTwoPerson] = useState<"" | "true" | "false">("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const own = data?.own;
    setDays(own?.workDays?.length ? new Set(own.workDays) : branchId ? null : new Set(data?.effective.workDays ?? []));
    setTwoPerson(own?.payrollTwoPerson == null ? (branchId ? "" : data?.effective.payrollTwoPerson === false ? "false" : "true") : own.payrollTwoPerson ? "true" : "false");
  }, [data, branchId]);

  if (!canView) {
    return <p className="rounded-2xl bg-surface p-6 text-sm text-muted shadow-card">HR settings need the settings or HR permission.</p>;
  }

  const eff = data?.effective;
  const isBranch = !!branchId;

  const save = async () => {
    if (days && days.size === 0) return toast.error("Choose at least one work day.");
    const body: HrSettingsValues = {
      workDays: days ? WEEK_DAYS.filter((d) => days.has(d)) : undefined,
      payrollTwoPerson: twoPerson === "" ? undefined : twoPerson === "true",
    };
    setSaving(true);
    try {
      const r = await api.put<HrSettingsResponse>(`/school-settings/hr${query({ branchId })}`, body);
      queryClient.setQueryData(queryKey, r);
      void queryClient.invalidateQueries({ queryKey: ["hr-settings", tenantId] });
      toast.success("HR settings saved");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the HR settings."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-heading">
              <UserCog className="h-4 w-4 text-brand-500" />
              HR and payroll
            </h2>
            <p className="text-xs text-muted">{isBranch ? "Empty values use the company's." : "Branches use these unless they set their own."}</p>
          </div>
          <div className="w-56">
            <Label>Settings for</Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={COMPANY}>Whole company</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        ) : isError ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-danger">{apiErrorMessage(error, "Could not load the settings.")}</span>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button>
          </div>
        ) : (
          <fieldset disabled={!canEdit || saving} className="space-y-5">
            <div>
              <Label>Work days</Label>
              <p className="text-[11px] text-muted">They decide the working and paid days on the salary sheet, and which days count for leave.</p>
              {isBranch && (
                <label className="mt-2 flex items-center gap-2 text-sm text-heading">
                  <Checkbox checked={days === null} onCheckedChange={(v) => setDays(v ? null : new Set(eff?.workDays ?? []))} />
                  Same as company ({(eff?.workDays ?? []).map((d) => dayLabel(d).slice(0, 3)).join(", ") || "—"})
                </label>
              )}
              {days && (
                <div className="mt-2 flex flex-wrap gap-3">
                  {WEEK_DAYS.map((d) => (
                    <label key={d} className="flex items-center gap-1.5 text-sm text-heading">
                      <Checkbox
                        checked={days.has(d)}
                        onCheckedChange={(v) => {
                          const next = new Set(days);
                          if (v) next.add(d);
                          else next.delete(d);
                          setDays(next);
                        }}
                      />
                      {dayLabel(d)}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="max-w-md">
              <Label>Two people for payroll</Label>
              <Select value={twoPerson || INHERIT} onValueChange={(v) => setTwoPerson(v === INHERIT ? "" : (v as "true" | "false"))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {isBranch && <SelectItem value={INHERIT}>Same as company ({eff?.payrollTwoPerson ? "on" : "off"})</SelectItem>}
                  <SelectItem value="true">On: the reviewer cannot also approve</SelectItem>
                  <SelectItem value="false">Off: one person may review and approve</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-[11px] text-muted">Applies to locking and paying payroll, and approving final settlements.</p>
            </div>
            {canEdit ? (
              <Button onClick={() => void save()} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save
              </Button>
            ) : (
              <p className="text-xs text-muted">Changing these needs the settings permission.</p>
            )}
          </fieldset>
        )}
      </CardContent>
    </Card>
  );
}
