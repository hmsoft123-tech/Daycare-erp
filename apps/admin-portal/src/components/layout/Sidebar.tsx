"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  ShieldAlert,
  GraduationCap,
  CalendarCheck,
  BookOpen,
  Layers,
  School,
  FileText,
  Receipt,
  UserCog,
  Package,
  Boxes,
  Warehouse,
  BarChart3,
  ShoppingCart,
  Undo2,
  Wallet,
  Settings,
  LogOut,
  ClipboardList,
  UserPlus,
  Video,
  HeartPulse,
  UsersRound,
  Palette,
  Briefcase,
  ChevronLeft,
  BadgeCheck,
  Lock,
  X,
  MessageSquare,
  Library,
  AlertTriangle,
  CalendarOff,
  GitBranch,
  MonitorPlay,
  Wrench,
  Tent,
  BookMarked,
  ShieldPlus,
  KeyRound,
  Settings2,
  CalendarRange,
  UserCircle,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import { useUIStore } from "@/lib/store";
import { logout } from "@/lib/auth-client";
import { roleLabel as describeRoles, routeCapability } from "@/lib/rbac";
import { useAccess } from "@/components/security/Can";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const navGroups = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Admissions",
    items: [
      { href: "/admissions", label: "Inquiries & Leads", icon: ClipboardList },
      { href: "/admissions/new", label: "Enrollment Wizard", icon: UserPlus },
      { href: "/admissions/branch-fee-approvals", label: "Branch Fee Approval", icon: BadgeCheck },
      { href: "/admissions/company-fee-approvals", label: "Company Fee Approval", icon: Lock },
    ],
  },
  {
    label: "Students",
    items: [
      { href: "/students", label: "All Students", icon: GraduationCap },
      { href: "/classrooms", label: "Classrooms", icon: School },
      { href: "/services", label: "Services & Classes", icon: Layers },
      { href: "/attendance", label: "Attendance", icon: CalendarCheck },
      { href: "/academics", label: "Academics", icon: BookOpen },
      { href: "/academics/virtual", label: "Virtual Classroom", icon: MonitorPlay },
      { href: "/incidents", label: "ABC Incidents", icon: AlertTriangle },
      { href: "/library", label: "Digital Library", icon: Library },
      { href: "/therapy", label: "Therapy", icon: HeartPulse },
    ],
  },
  {
    label: "Programs & Activities",
    items: [{ href: "/special-programs", label: "Camps, Trips & Events", icon: Tent }],
  },
  {
    label: "Courses & Syllabus",
    items: [
      { href: "/courses", label: "Course Outline", icon: BookMarked },
      { href: "/inventory/items", label: "Course Inventory", icon: Boxes },
    ],
  },
  {
    label: "Health & Safety",
    items: [{ href: "/health", label: "Health & Safety", icon: ShieldPlus }],
  },
  {
    label: "Family",
    items: [
      { href: "/parents", label: "Parent Management", icon: UsersRound },
      { href: "/communications", label: "Communications", icon: MessageSquare },
    ],
  },
  {
    label: "Finance",
    items: [
      { href: "/billing/fee-structures", label: "Fee Structures", icon: Settings2 },
      { href: "/billing/monthly-challans", label: "Monthly Challans", icon: CalendarRange },
      { href: "/billing/payments", label: "Payments", icon: Wallet },
      { href: "/billing/adjustments", label: "Refunds & Corrections", icon: Undo2 },
      { href: "/billing/expenses", label: "Expenses", icon: ShoppingCart },
      { href: "/billing/reports", label: "Finance Reports", icon: BarChart3 },
      { href: "/billing", label: "Billing & Invoices", icon: Receipt },
      { href: "/billing/ops", label: "HO Billing Pipeline", icon: Receipt },
      { href: "/billing/fee-locks", label: "HO Fee Approvals", icon: Lock },
      { href: "/finance", label: "Finance & Accounts", icon: Receipt },
    ],
  },
  {
    label: "Documents",
    items: [{ href: "/documents", label: "Letters & Certificates", icon: FileText }],
  },
  {
    label: "HR & Staff",
    items: [
      { href: "/hr/me", label: "My HR", icon: UserCircle },
      { href: "/hr/dashboard", label: "HR Dashboard", icon: LayoutDashboard },
      { href: "/hr/reports", label: "HR Reports", icon: BarChart3 },
      { href: "/hr/inquiries", label: "Staff Inquiries", icon: Briefcase },
      { href: "/hr/requisitions", label: "Job Requisitions", icon: ClipboardList },
      { href: "/hr/hire", label: "Hiring Wizard", icon: UserPlus },
      { href: "/hr/staff", label: "Staff Directory", icon: UserCog },
      { href: "/hr/users", label: "User Accounts", icon: KeyRound },
      { href: "/hr/leave", label: "Leave Management", icon: CalendarOff },
      { href: "/hr/incidents", label: "Staff Incidents", icon: ShieldAlert },
      { href: "/hr/payroll", label: "Payroll", icon: Receipt },
      { href: "/hr/training", label: "Training & Induction", icon: Video },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/maintenance", label: "Maintenance", icon: Wrench },
      { href: "/inventory/stock", label: "Branch Stock", icon: Warehouse },
      { href: "/inventory", label: "Procurement (PR)", icon: Package },
    ],
  },
  {
    label: "Reports",
    items: [
      { href: "/reports", label: "Analytics", icon: BarChart3 },
      { href: "/workflows", label: "Core Workflows", icon: GitBranch },
    ],
  },
  {
    label: "Design & Layout",
    items: [{ href: "/design/theme", label: "Theme", icon: Palette }],
  },
  {
    label: "Settings",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

export function Sidebar({ schoolName }: { schoolName?: string } = {}) {
  const pathname = usePathname();
  const { sidebarCollapsed, mobileSidebarOpen, setMobileSidebarOpen, toggleSidebar, userName, roles } =
    useUIStore();
  const displayName = schoolName ?? "Kinder Pilot";
  const userLabel = userName?.trim() || "Signed in";
  const roleLabel = describeRoles(roles);
  const access = useAccess();
  // Same rules as the middleware route guard — a link shows only if its page would open.
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => access(routeCapability(item.href))),
    }))
    .filter((group) => group.items.length > 0);

  const content = (
    <div className="flex h-full flex-col border-r border-border bg-surface text-heading">
      <div className={cn("flex h-[72px] items-center gap-2 px-4", sidebarCollapsed && "justify-center")}>
        {!sidebarCollapsed && (
          <Link href="/dashboard" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-sm font-bold text-white shadow-sm">
              KP
            </div>
            <div className="leading-tight">
              <span className="block font-heading text-[15px] font-bold tracking-tight truncate max-w-[160px]">
                {displayName}
              </span>
              <span className="block text-[11px] text-muted">ERP Console</span>
            </div>
          </Link>
        )}
        {sidebarCollapsed && (
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-sm font-bold text-white">
            KP
          </div>
        )}
        <button
          className="ml-auto hidden rounded-full p-1.5 text-muted hover:bg-bg lg:inline-flex"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
        >
          <ChevronLeft className={cn("h-4 w-4 transition-transform", sidebarCollapsed && "rotate-180")} />
        </button>
        <button
          className="ml-auto rounded-full p-1.5 text-muted hover:bg-bg lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2">
        <TooltipProvider delayDuration={0}>
          {visibleGroups.map((group) => (
            <div key={group.label} className="mb-5">
              {!sidebarCollapsed && (
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  // Exact match, or nested detail routes — but not sibling pages under the same prefix
                  // (e.g. /inventory must not stay active on /inventory/items or /inventory/stock).
                  const nestedActive =
                    item.href !== "/dashboard" &&
                    item.href !== "/inventory" &&
                    item.href !== "/hr" &&
                    pathname.startsWith(item.href + "/") &&
                    !group.items.some(
                      (other) =>
                        other.href.length > item.href.length &&
                        (pathname === other.href || pathname.startsWith(other.href + "/"))
                    );
                  const inventoryDetail =
                    item.href === "/inventory" &&
                    /^\/inventory\/[^/]+$/.test(pathname) &&
                    !["items", "stock"].includes(pathname.split("/")[2] ?? "");
                  const isActive =
                    pathname === item.href ||
                    nestedActive ||
                    inventoryDetail ||
                    (item.href === "/dashboard" && pathname === "/dashboard");
                  const link = (
                    <Link
                      href={item.href}
                      onClick={() => setMobileSidebarOpen(false)}
                      className={cn(
                        "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                        isActive
                          ? "bg-brand-50 text-brand-700"
                          : "text-muted hover:bg-bg hover:text-heading",
                        sidebarCollapsed && "justify-center px-2"
                      )}
                    >
                      <item.icon
                        className={cn(
                          "h-[22px] w-[22px] shrink-0 transition-colors",
                          isActive ? "text-brand-500" : "text-muted group-hover:text-heading"
                        )}
                      />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </Link>
                  );
                  if (sidebarCollapsed) {
                    return (
                      <li key={item.href}>
                        <Tooltip>
                          <TooltipTrigger asChild>{link}</TooltipTrigger>
                          <TooltipContent side="right">{item.label}</TooltipContent>
                        </Tooltip>
                      </li>
                    );
                  }
                  return <li key={item.href}>{link}</li>;
                })}
              </ul>
            </div>
          ))}
        </TooltipProvider>
      </nav>

      <div className={cn("m-3 rounded-2xl bg-bg p-3", sidebarCollapsed && "flex justify-center p-2")}>
        <div className={cn("flex items-center gap-3", sidebarCollapsed && "flex-col")}>
          <Avatar className="h-9 w-9 ring-2 ring-white">
            <AvatarFallback className="bg-brand-500 text-xs text-white">{getInitials(userLabel)}</AvatarFallback>
          </Avatar>
          {!sidebarCollapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-heading">{userLabel}</p>
                <p className="truncate text-xs text-muted">{roleLabel}</p>
              </div>
              <button
                className="rounded-full p-1.5 text-muted hover:bg-white"
                aria-label="Log out"
                title="Log out"
                onClick={() => void logout()}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <motion.aside
        animate={{ width: sidebarCollapsed ? 72 : 280 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        className="fixed left-0 top-0 z-40 hidden h-screen lg:block"
      >
        {content}
      </motion.aside>

      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-[#161C24]/40 backdrop-blur-sm lg:hidden"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ duration: 0.3 }}
              className="fixed left-0 top-0 z-50 h-screen w-[280px] lg:hidden"
            >
              {content}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
