"use client";

import { useEffect } from "react";
import { HEAD_OFFICE_ID } from "@/data/branches";
import { useUIStore } from "@/lib/store";
import { useBranches } from "@/lib/hooks/use-branches";
import { Building2, MapPin } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * Head Office / branch switcher. Branches come from the login response
 * (`branchIds: BranchDto[]`) or the school's branch list; the value is the branch
 * code the API filters by. A school with no branches yet lists none.
 */
export function ContextSwitcher() {
  const { contextId, setContext } = useUIStore();
  const { branches, isLoading } = useBranches();
  const options = branches.map((b) => ({ value: b.code, name: b.name }));

  // A branch that is not this school's (e.g. after switching schools) goes back to Head Office.
  useEffect(() => {
    if (isLoading || contextId === HEAD_OFFICE_ID) return;
    if (!options.some((b) => b.value === contextId)) setContext(HEAD_OFFICE_ID, "head_office");
  }, [isLoading, contextId, options, setContext]);

  const handleChange = (value: string) => {
    if (value === HEAD_OFFICE_ID) {
      setContext(HEAD_OFFICE_ID, "head_office");
    } else {
      setContext(value, "branch");
    }
  };

  const currentLabel =
    contextId === HEAD_OFFICE_ID
      ? "Head Office"
      : options.find((b) => b.value === contextId)?.name ?? "Select Branch";

  return (
    <Select value={contextId} onValueChange={handleChange}>
      <SelectTrigger className="h-10 w-[260px] rounded-xl border-0 bg-white shadow-card">
        <div className="flex items-center gap-2 truncate">
          {contextId === HEAD_OFFICE_ID ? (
            <Building2 className="h-4 w-4 shrink-0 text-brand-500" />
          ) : (
            <MapPin className="h-4 w-4 shrink-0 text-brand-500" />
          )}
          <SelectValue>{currentLabel}</SelectValue>
        </div>
      </SelectTrigger>
      <SelectContent className="rounded-xl border-0 shadow-card">
        <SelectItem value={HEAD_OFFICE_ID}>
          <span className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-brand-500" /> Head Office
          </span>
        </SelectItem>
        <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#919EAB]">
          Branches
        </div>
        {options.length === 0 && (
          <div className="px-2 py-1.5 text-xs text-muted">
            {isLoading ? "Loading branches…" : "No branches set up yet"}
          </div>
        )}
        {options.map((branch) => (
          <SelectItem key={branch.value} value={branch.value}>
            <span className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-brand-500" /> {branch.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
