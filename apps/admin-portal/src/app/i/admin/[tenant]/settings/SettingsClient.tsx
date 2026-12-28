"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useUIStore } from "@/lib/store";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { RolesPrivileges } from "@/components/settings/RolesPrivileges";
import { WidgetSettings } from "@/components/settings/WidgetSettings";
import { BillingSettingsPanel } from "@/components/settings/BillingSettingsPanel";
import { CommunicationSettingsPanel } from "@/components/settings/CommunicationSettingsPanel";
import { HrSettingsPanel } from "@/components/settings/HrSettingsPanel";
import { ProgramsPanel } from "@/components/settings/ProgramsPanel";

const TABS = [
  { id: "organization", label: "Organization" },
  { id: "users", label: "Users & roles" },
  { id: "programs", label: "Programs" },
  { id: "notifications", label: "Notifications" },
  { id: "billing", label: "Billing" },
  { id: "communication", label: "Communication" },
  { id: "hr", label: "HR" },
  { id: "website", label: "Website widget" },
  { id: "integrations", label: "Integrations" },
  { id: "operations", label: "Operations" },
  { id: "security", label: "Security" },
  { id: "preferences", label: "Preferences" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function SettingsClient() {
  const { sidebarCollapsed, setSidebarCollapsed } = useUIStore();
  const [tab, setTab] = useState<TabId>("organization");

  const save = () => toast.success("Settings saved (demo)");

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
              tab === t.id ? "bg-brand-500 text-white" : "bg-white text-muted border border-[#F1F3F5]"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "organization" && (
        <Card>
          <CardHeader>
            <CardTitle>Organization & branches</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field id="orgName" label="Organization name" defaultValue="Kinder Pilot" />
            <Field id="timezone" label="Timezone" defaultValue="Asia/Karachi" />
            <Field id="hq" label="Head office" defaultValue="North Nazimabad HQ" />
            <p className="text-xs text-muted">
              Branch list is managed via the top branch switcher. Multi-branch setup is demo-ready.
            </p>
            <Button onClick={save}>Save Changes</Button>
          </CardContent>
        </Card>
      )}

      {tab === "users" && <RolesPrivileges />}

      {tab === "programs" && <ProgramsPanel />}

      {tab === "notifications" && (
        <Card>
          <CardHeader>
            <CardTitle>Notification settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ToggleRow label="In-app parent alerts" defaultChecked />
            <ToggleRow label="Staff digests" defaultChecked />
            <ToggleRow label="Fee overdue reminders" defaultChecked />
            <ToggleRow label="Incident escalation to HO" defaultChecked />
            <Button onClick={save}>Save</Button>
          </CardContent>
        </Card>
      )}

      {tab === "billing" && <BillingSettingsPanel />}

      {tab === "communication" && <CommunicationSettingsPanel />}

      {tab === "hr" && <HrSettingsPanel />}

      {tab === "website" && <WidgetSettings />}

      {tab === "integrations" && (
        <Card>
          <CardHeader>
            <CardTitle>Integrations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {[
              { name: "Payment (JazzCash / card / bank)", status: "Demo UX only" },
              { name: "SMS provider", status: "Not connected · Phase 2" },
              { name: "WhatsApp Business", status: "Not connected · Phase 2" },
              { name: "Email (transactional)", status: "Not connected · Phase 2" },
              { name: "Biometric attendance", status: "Config placeholder" },
              { name: "CCTV consent & access", status: "Parent consent gate demo" },
            ].map((i) => (
              <div key={i.name} className="flex items-center justify-between rounded-xl border border-[#F1F3F5] px-3 py-2.5">
                <p className="font-medium">{i.name}</p>
                <span className="text-[11px] text-muted">{i.status}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "operations" && (
        <Card>
          <CardHeader>
            <CardTitle>Operational setup</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-xs text-muted">
              SDLC: meals, transport, facilities, cleaning, calendars, rooms, and maintenance stay under Settings — not separate sidebar categories.
            </p>
            {[
              "Meals & kitchen menus",
              "Transport routes & vehicles",
              "Facilities & rooms",
              "Cleaning & hygiene checklists",
              "Calendars & annual planner",
              "Equipment register",
              "Maintenance schedules & vendor history",
              "Recurring service reminders",
            ].map((item) => (
              <div key={item} className="rounded-xl border border-[#F1F3F5] px-3 py-2.5 font-medium">
                {item}
                <span className="ml-2 text-[11px] font-normal text-muted">· demo tab</span>
              </div>
            ))}
            <Button onClick={save}>Save ops preferences</Button>
          </CardContent>
        </Card>
      )}

      {tab === "security" && (
        <Card>
          <CardHeader>
            <CardTitle>Security & data</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ToggleRow label="Require two-factor authentication" defaultChecked={false} />
            <Field id="retention" label="Data retention (months)" defaultValue="36" />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => toast.message("Export queued (demo)")}>
                Export data
              </Button>
              <Button variant="secondary" onClick={() => toast.message("Backup started (demo)")}>
                Backup now
              </Button>
            </div>
            <p className="text-xs text-muted">Audit log viewer · Phase 2 deep dive</p>
          </CardContent>
        </Card>
      )}

      {tab === "preferences" && (
        <Card>
          <CardHeader>
            <CardTitle>Workspace preferences</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label>Appearance</Label>
                <p className="text-xs text-muted">Light or dark mode for the ERP console</p>
              </div>
              <ThemeToggle showLabel />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label>Collapsed Sidebar</Label>
                <p className="text-xs text-muted">Start with sidebar collapsed</p>
              </div>
              <Switch checked={sidebarCollapsed} onCheckedChange={setSidebarCollapsed} />
            </div>
            <Button onClick={save}>Save Changes</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Field({ id, label, defaultValue }: { id: string; label: string; defaultValue: string }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} defaultValue={defaultValue} className="mt-1" />
    </div>
  );
}

function ToggleRow({ label, defaultChecked = false }: { label: string; defaultChecked?: boolean }) {
  const [on, setOn] = useState(defaultChecked);
  return (
    <div className="flex items-center justify-between gap-3">
      <Label>{label}</Label>
      <Switch checked={on} onCheckedChange={setOn} />
    </div>
  );
}
