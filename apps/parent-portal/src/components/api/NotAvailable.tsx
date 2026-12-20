import Link from "next/link";
import { Construction } from "lucide-react";

/** A page the school system does not offer yet. Shown instead of sample data. */
export function NotAvailable({ title, what, header }: { title: string; what: string; header?: React.ReactNode }) {
  return (
    <div className="space-y-4 md:space-y-6">
      {header ?? <h1 className="font-heading text-xl font-bold text-heading md:text-2xl">{title}</h1>}
      <section className="flex flex-col items-center gap-3 rounded-2xl bg-surface p-8 text-center shadow-card">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Construction className="h-6 w-6" />
        </span>
        <p className="text-sm font-bold text-heading">Not available yet</p>
        <p className="max-w-sm text-sm text-muted">{what} The school will share it here once it is ready. Until then, please ask the office in Messages.</p>
        <Link href="/messages" className="text-xs font-bold text-brand-600">
          Write to the school
        </Link>
      </section>
    </div>
  );
}
