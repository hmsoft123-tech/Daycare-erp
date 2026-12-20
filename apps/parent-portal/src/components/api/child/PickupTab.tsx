"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { KeyRound, RefreshCw } from "lucide-react";
import { Button, Card, Field, inputClass, Notice } from "@/components/api/ui";
import { useParentAuth } from "@/lib/auth-store";
import { api, apiErrorMessage } from "@/lib/api";
import type { PickupCode } from "@/lib/parent-api";

function useSecondsLeft(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return until ? Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000)) : 0;
}

/**
 * Pickup: a one-time code to show at the door (works once, for 5 minutes), and the
 * parent's own 6-digit PIN for the check-out screen.
 */
export function PickupTab({ studentId, childName }: { studentId: number; childName: string }) {
  return (
    <div className="space-y-4">
      <OneTimeCode studentId={studentId} childName={childName} />
      <PinForm studentId={studentId} />
    </div>
  );
}

/** The code as a QR image for the door scanner (drawn in the browser, never sent anywhere). */
function QrImage({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(value, { errorCorrectionLevel: "M", margin: 2, width: 240, color: { dark: "#000000", light: "#ffffff" } })
      .then((url) => live && setSrc(url))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [value]);
  if (!src) return <div className="h-60 w-60 animate-pulse rounded-xl bg-surface" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Pickup QR code" width={240} height={240} className="rounded-xl bg-white p-1" />;
}

function OneTimeCode({ studentId, childName }: { studentId: number; childName: string }) {
  const [code, setCode] = useState<PickupCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = useSecondsLeft(code?.expiresAt ?? null);
  const expired = !!code && left === 0;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      setCode(await api.post<PickupCode>(`/students/${studentId}/pickup-code`));
    } catch (e) {
      setError(apiErrorMessage(e, "Could not make a pickup code."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Pickup code" hint={`Show this at the door when you collect ${childName.split(" ")[0]}. It works once and for 5 minutes.`}>
      {code && !expired ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-bg p-6 text-center">
          <QrImage value={code.code} />
          <p className="select-all break-all font-mono text-lg font-bold tracking-[0.2em] text-heading">{code.code}</p>
          <p className="text-[11px] text-muted">If the scanner does not read it, staff can type the code.</p>
          <p className="text-xs text-muted">
            Valid for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2">
          {expired && <p className="text-xs text-muted">That code has expired.</p>}
          <Button loading={busy} onClick={() => void create()}>
            {expired ? <RefreshCw className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
            {expired ? "New code" : "Show pickup code"}
          </Button>
        </div>
      )}
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    </Card>
  );
}

function PinForm({ studentId }: { studentId: number }) {
  const userId = useParentAuth((s) => s.session?.userId ?? "");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const save = async () => {
    if (!/^\d{6}$/.test(pin)) return setMessage({ tone: "error", text: "The PIN has 6 digits." });
    if (pin !== again) return setMessage({ tone: "error", text: "The two PINs are not the same." });
    setBusy(true);
    setMessage(null);
    try {
      await api.put(`/students/${studentId}/pickup-pin`, { guardianUserId: /^\d+$/.test(userId) ? Number(userId) : undefined, pin });
      setPin("");
      setAgain("");
      setMessage({ tone: "success", text: "Your pickup PIN is set." });
    } catch (e) {
      setMessage({ tone: "error", text: apiErrorMessage(e, "Could not set the PIN.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="My pickup PIN" hint="Type it on the school's check-out screen. Five wrong tries lock it for 15 minutes.">
      <div className="grid max-w-md gap-3 sm:grid-cols-2">
        <Field label="New PIN">
          <input className={inputClass} type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label="Again">
          <input className={inputClass} type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={again} onChange={(e) => setAgain(e.target.value.replace(/\D/g, ""))} />
        </Field>
      </div>
      {message && <div className="mt-3 max-w-md"><Notice tone={message.tone}>{message.text}</Notice></div>}
      <Button className="mt-3" loading={busy} onClick={() => void save()}>Save PIN</Button>
    </Card>
  );
}
