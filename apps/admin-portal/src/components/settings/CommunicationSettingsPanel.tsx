"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageSquare, Send, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import {
  PARENT_MESSAGING_LABEL,
  type AccountChannel,
  type AccountRequest,
  type AccountsResponse,
  type ApiAccount,
  type CommunicationSettingsResponse,
  type CommunicationValues,
  type ParentMessaging,
} from "@/lib/comms-api";
import { useBranches } from "@/lib/hooks/use-branches";
import { useTenantStore } from "@/lib/tenant-store";

const COMPANY = "__company";
const INHERIT = "__inherit";
/** Tri-state switch for branches: empty = same as the company. */
type Tri = "" | "true" | "false";

/**
 * Communication settings (`/school-settings/communication`) and SMS / WhatsApp accounts
 * (`/message-accounts`). PUT replaces every value, so the whole form is sent. The
 * account secret is never sent back: the field stays empty and is left out unless changed.
 */
export function CommunicationSettingsPanel() {
  const { branches } = useBranches();
  const [scope, setScope] = useState(COMPANY);
  const branchId = scope === COMPANY ? undefined : scope;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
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
      <MessagingSettings branchId={branchId} />
      <MessageAccounts branchId={branchId} />
    </div>
  );
}

function MessagingSettings({ branchId }: { branchId?: string }) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canEdit = useCan("settings.school");
  const isBranch = !!branchId;
  const queryKey = ["communication-settings", tenantId, branchId ?? null];
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<CommunicationSettingsResponse>(`/school-settings/communication${query({ branchId })}`),
  });

  const [messaging, setMessaging] = useState<string>("");
  const [sms, setSms] = useState<Tri>("");
  const [whatsapp, setWhatsapp] = useState<Tri>("");
  const [quietFrom, setQuietFrom] = useState("");
  const [quietTo, setQuietTo] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [error2, setError2] = useState("");

  useEffect(() => {
    const own = data?.own;
    setMessaging(own?.parentMessaging ?? "");
    setSms(own?.smsEnabled == null ? "" : own.smsEnabled ? "true" : "false");
    setWhatsapp(own?.whatsappEnabled == null ? "" : own.whatsappEnabled ? "true" : "false");
    setQuietFrom(own?.quietFrom?.slice(0, 5) ?? "");
    setQuietTo(own?.quietTo?.slice(0, 5) ?? "");
    setCountryCode(own?.phoneCountryCode ?? "");
  }, [data]);

  const eff = data?.effective;
  const available = data?.availableChannels ?? [];
  const smsAvailable = available.includes("SMS");
  const waAvailable = available.includes("WHATSAPP");

  const save = async () => {
    if ((quietFrom && !quietTo) || (!quietFrom && quietTo)) return setError2("Give both quiet-hour times, or neither.");
    if (countryCode && !/^\d{1,4}$/.test(countryCode)) return setError2("Country code: digits only, such as 92.");
    if (!isBranch && !messaging) return setError2("Choose who parents can write to.");
    setError2("");
    const body: CommunicationValues = {
      parentMessaging: (messaging || undefined) as ParentMessaging | undefined,
      smsEnabled: sms === "" ? undefined : sms === "true",
      whatsappEnabled: whatsapp === "" ? undefined : whatsapp === "true",
      quietFrom: quietFrom || undefined,
      quietTo: quietTo || undefined,
      phoneCountryCode: countryCode || undefined,
    };
    setSaving(true);
    try {
      const r = await api.put<CommunicationSettingsResponse>(`/school-settings/communication${query({ branchId })}`, body);
      queryClient.setQueryData(queryKey, r);
      void queryClient.invalidateQueries({ queryKey: ["communication-settings", tenantId] });
      toast.success("Communication settings saved");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the communication settings."));
    } finally {
      setSaving(false);
    }
  };

  const channelSwitch = (label: string, value: Tri, set: (v: Tri) => void, availableNow: boolean, effective?: boolean | null) => (
    <div>
      <Label>{label}</Label>
      {isBranch ? (
        <Select value={value || INHERIT} onValueChange={(v) => set(v === INHERIT ? "" : (v as Tri))} disabled={!availableNow}>
          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={INHERIT}>Same as company ({effective ? "on" : "off"})</SelectItem>
            <SelectItem value="true">On</SelectItem>
            <SelectItem value="false">Off</SelectItem>
          </SelectContent>
        </Select>
      ) : (
        <div className="mt-2">
          <Switch checked={value === "true"} disabled={!availableNow} onCheckedChange={(c) => set(c ? "true" : "false")} />
        </div>
      )}
      {!availableNow && <p className="mt-1 text-[11px] text-muted">Add an account below first.</p>}
    </div>
  );

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-heading">
            <MessageSquare className="h-4 w-4 text-brand-500" />
            Messages and notifications
          </h2>
          <p className="text-xs text-muted">
            {isBranch ? "Empty values use the company's." : "Branches use these unless they set their own."}
          </p>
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
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <Label>Parents can write</Label>
                <Select value={messaging || INHERIT} onValueChange={(v) => setMessaging(v === INHERIT ? "" : v)}>
                  <SelectTrigger className="mt-1 max-w-md"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {isBranch && (
                      <SelectItem value={INHERIT}>
                        Same as company ({eff?.parentMessaging ? PARENT_MESSAGING_LABEL[eff.parentMessaging].toLowerCase() : "—"})
                      </SelectItem>
                    )}
                    {(Object.keys(PARENT_MESSAGING_LABEL) as ParentMessaging[]).map((k) => (
                      <SelectItem key={k} value={k}>{PARENT_MESSAGING_LABEL[k]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {channelSwitch("Send SMS", sms, setSms, smsAvailable, eff?.smsEnabled)}
              {channelSwitch("Send WhatsApp", whatsapp, setWhatsapp, waAvailable, eff?.whatsappEnabled)}
              <div>
                <Label htmlFor="ccCode">Phone country code</Label>
                <Input
                  id="ccCode"
                  className="mt-1"
                  maxLength={4}
                  placeholder={isBranch && eff?.phoneCountryCode ? `Company: ${eff.phoneCountryCode}` : "92"}
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.replace(/\D/g, ""))}
                />
                <p className="mt-1 text-[11px] text-muted">Lets parents enter local numbers.</p>
              </div>
              <div>
                <Label htmlFor="quietFrom">Quiet from</Label>
                <Input id="quietFrom" type="time" className="mt-1" value={quietFrom} onChange={(e) => setQuietFrom(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="quietTo">Quiet until</Label>
                <Input id="quietTo" type="time" className="mt-1" value={quietTo} onChange={(e) => setQuietTo(e.target.value)} />
              </div>
              <p className="self-end text-[11px] text-muted">
                No SMS or WhatsApp in quiet hours{eff?.timeZone ? ` (${eff.timeZone})` : ""}, except emergencies.
              </p>
            </div>
            {error2 && <p className="text-xs text-danger">{error2}</p>}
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

function MessageAccounts({ branchId }: { branchId?: string }) {
  const api = useApiClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  const canEdit = useCan("settings.school");
  const q = useQuery({
    queryKey: ["message-accounts", tenantId, branchId ?? null],
    queryFn: () => api.get<AccountsResponse>(`/message-accounts${query({ branchId })}`),
    enabled: canEdit,
    retry: 0,
  });
  if (!canEdit) return null;

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-heading">
            <Smartphone className="h-4 w-4 text-brand-500" />
            SMS and WhatsApp accounts
          </h2>
          <p className="text-xs text-muted">
            The provider account that sends messages{branchId ? " for this branch. Without one, the company's is used." : "."}
          </p>
        </div>
        {q.isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        ) : q.isError ? (
          <p className="text-sm text-danger">{apiErrorMessage(q.error, "Could not load the accounts.")}</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {(["SMS", "WHATSAPP"] as AccountChannel[]).map((ch) => (
              <AccountForm
                key={`${ch}-${branchId ?? ""}`}
                channel={ch}
                branchId={branchId}
                account={q.data?.accounts?.find((a) => a.channel === ch) ?? null}
                providers={q.data?.providers ?? []}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AccountForm({
  channel,
  branchId,
  account,
  providers,
}: {
  channel: AccountChannel;
  branchId?: string;
  account: ApiAccount | null;
  providers: string[];
}) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((s) => s.tenantId) ?? "";
  /** An account inherited from the company is shown, but saving here creates the branch's own. */
  const own = account?.own ?? false;
  const [provider, setProvider] = useState(account?.provider ?? providers[0] ?? "");
  const [accountId, setAccountId] = useState(account?.accountId ?? "");
  const [secret, setSecret] = useState("");
  const [sender, setSender] = useState(account?.sender ?? "");
  const [templateId, setTemplateId] = useState(account?.templateId ?? "");
  const [active, setActive] = useState(account?.active ?? true);
  const [testPhone, setTestPhone] = useState("");
  const [busy, setBusy] = useState<"save" | "delete" | "test" | null>(null);
  const [error, setError] = useState("");
  const label = channel === "SMS" ? "SMS" : "WhatsApp";
  const path = `/message-accounts/${channel}${query({ branchId })}`;
  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: ["message-accounts", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["communication-settings", tenantId] });
  };

  const save = async () => {
    if (!provider || !accountId.trim() || !sender.trim()) return setError("Provider, account id and sender are required.");
    if (channel === "WHATSAPP" && !templateId.trim()) return setError("WhatsApp also needs the approved template id.");
    if (!own && !secret) return setError("Enter the secret for a new account.");
    setError("");
    setBusy("save");
    try {
      const body: AccountRequest = {
        provider,
        accountId: accountId.trim(),
        secret: secret || undefined,
        sender: sender.trim(),
        templateId: templateId.trim() || undefined,
        active,
      };
      await api.put<ApiAccount>(path, body);
      setSecret("");
      toast.success(`${label} account saved`);
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, `Could not save the ${label} account.`));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete the ${label} account${branchId ? " of this branch" : ""}?`)) return;
    setBusy("delete");
    try {
      await api.delete(path);
      toast.success(`${label} account deleted`);
      reload();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not delete the account."));
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    if (!testPhone.trim()) return setError("Enter a phone number for the test.");
    setError("");
    setBusy("test");
    try {
      const r = await api.post<{ reference?: string }>(`/message-accounts/${channel}/test${query({ branchId })}`, { phone: testPhone.trim() });
      toast.success(`Test sent${r?.reference ? ` · reference ${r.reference}` : ""}`);
    } catch (e) {
      toast.error(apiErrorMessage(e, "The test message failed."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-heading">{label}</h3>
        {account ? (
          <Badge variant={own ? (account.active ? "success" : "secondary") : "info"}>
            {own ? (account.active ? "Active" : "Off") : "Company account in use"}
          </Badge>
        ) : (
          <Badge variant="secondary">Not set up</Badge>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Provider</Label>
          <Select value={provider} onValueChange={setProvider}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Pick" /></SelectTrigger>
            <SelectContent>
              {providers.map((p) => (
                <SelectItem key={p} value={p}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Account id</Label>
          <Input className="mt-1" maxLength={100} value={accountId} onChange={(e) => setAccountId(e.target.value)} />
        </div>
        <div>
          <Label>Secret</Label>
          <Input
            className="mt-1"
            type="password"
            autoComplete="new-password"
            maxLength={500}
            placeholder={own ? "Unchanged" : ""}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
        </div>
        <div>
          <Label>Sender</Label>
          <Input className="mt-1" maxLength={100} placeholder="+1500…" value={sender} onChange={(e) => setSender(e.target.value)} />
        </div>
        {channel === "WHATSAPP" && (
          <div className="sm:col-span-2">
            <Label>Template id</Label>
            <Input className="mt-1" maxLength={100} value={templateId} onChange={(e) => setTemplateId(e.target.value)} />
          </div>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm text-heading">
        <Switch checked={active} onCheckedChange={setActive} />
        Use this account
      </label>
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!!busy} onClick={() => void save()}>
          {busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />}
          Save
        </Button>
        {own && (
          <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void remove()}>
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        )}
      </div>
      {account && (
        <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <div className="flex-1">
            <Label>Send a test to</Label>
            <Input className="mt-1" maxLength={30} placeholder="+92…" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} />
          </div>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void test()}>
            {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Test
          </Button>
        </div>
      )}
    </div>
  );
}
