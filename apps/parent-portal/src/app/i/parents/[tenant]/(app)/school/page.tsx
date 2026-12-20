import Link from "next/link";
import {
  Baby,
  CalendarCheck,
  FileText,
  FolderOpen,
  FormInput,
  Megaphone,
  AlertTriangle,
} from "lucide-react";
import { SchoolPageHeader } from "@/components/school/SchoolPageHeader";

const modules = [
  { href: "/school/attendance", title: "Attendance", desc: "Check-in times, absences and leave by month", icon: CalendarCheck, color: "bg-soft-green text-[#0E9F6E]" },
  { href: "/school/progress", title: "Progress report", desc: "Reports the school has published", icon: FileText, color: "bg-soft-yellow text-[#B76E00]" },
  { href: "/school/milestones", title: "Milestones", desc: "What your child can do", icon: Baby, color: "bg-soft-blue text-[#4C8BF5]" },
  { href: "/school/incidents", title: "Incidents", desc: "Reports from the classroom to confirm", icon: AlertTriangle, color: "bg-soft-red text-danger" },
  { href: "/school/notices", title: "Notices", desc: "School & class announcements", icon: Megaphone, color: "bg-soft-red text-danger" },
  { href: "/school/documents", title: "Documents", desc: "Letters, certificates and report cards", icon: FolderOpen, color: "bg-brand-50 text-brand-600" },
  { href: "/school/forms", title: "Forms", desc: "Policies and consents to answer", icon: FormInput, color: "bg-soft-green text-[#0E9F6E]" },
];

export default function SchoolHubPage() {
  return (
    <div className="space-y-4 md:space-y-6">
      <SchoolPageHeader
        title="School"
        subtitle="Attendance, progress, incidents, notices, forms and documents"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {modules.map((m) => {
          const Icon = m.icon;
          return (
            <Link
              key={m.href}
              href={m.href}
              className="flex gap-3 rounded-2xl bg-surface p-4 shadow-card transition hover:shadow-[0_8px_28px_rgba(31,41,51,0.1)]"
            >
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${m.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-heading">{m.title}</p>
                <p className="mt-0.5 text-xs text-muted">{m.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
