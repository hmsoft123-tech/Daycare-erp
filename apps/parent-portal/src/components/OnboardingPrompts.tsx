"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileSignature, X } from "lucide-react";
import { useHome } from "@/components/api/ui";

const DISMISS_KEY = "kp-forms-prompt-dismissed";

/**
 * Reminds the parent of school forms still to answer (`policiesToAnswer` in the start data).
 * It can be hidden for the rest of the browser session.
 */
export function OnboardingPrompts() {
  const home = useHome();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  const waiting = (home.data?.children ?? []).filter((c) => (c.policiesToAnswer?.length ?? 0) > 0);
  if (dismissed || !waiting.length) return null;
  const count = waiting.reduce((n, c) => n + (c.policiesToAnswer?.length ?? 0), 0);
  const first = waiting[0];

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* private mode */
    }
  };

  return (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4">
      <FileSignature className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-heading">
          {count === 1 ? "1 school form needs your answer" : `${count} school forms need your answer`}
        </p>
        <p className="mt-0.5 text-xs text-muted">For {waiting.map((c) => c.name.split(" ")[0]).join(", ")}.</p>
        <Link href={`/school/forms?child=${first.studentId}`} onClick={dismiss} className="mt-2 inline-block text-xs font-bold text-brand-600">
          Read and answer
        </Link>
      </div>
      <button type="button" aria-label="Hide" className="rounded-lg p-1 text-muted hover:bg-white/60" onClick={dismiss}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
