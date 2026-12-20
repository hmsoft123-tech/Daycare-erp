"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { useParentAuth } from "@/lib/auth-store";

type LoginFormProps = {
  schoolName: string;
};

export function LoginForm({ schoolName }: LoginFormProps) {
  const router = useRouter();
  const login = useParentAuth((s) => s.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    if (forgot) {
      try {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) setError(data.message || "Could not send the email. Please try again.");
        else setNotice(data.message || "If this email belongs to an account, a reset link is on its way.");
      } catch {
        setError("No connection. Check your internet and try again.");
      }
      setLoading(false);
      return;
    }
    const result = await login({ usernameOrEmail: email, password });
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.replace("/home");
    router.refresh();
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(255,106,61,0.12),_transparent_55%)]" />
      <div className="absolute right-3 top-3 z-10 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-[420px] lg:max-w-[440px]"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-xl font-bold text-white shadow-[0_10px_24px_-8px_rgba(255,106,61,0.55)]">
            {schoolName.slice(0, 1)}
          </div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">{schoolName}</h1>
          <p className="mt-1.5 text-sm text-muted">{forgot ? "Reset your password" : "Sign in to your family account"}</p>
        </div>

        <form onSubmit={onSubmit} className="rounded-3xl bg-surface p-6 shadow-card sm:p-8">
          <label className="mb-4 block">
            <span className="mb-1.5 block text-xs font-semibold text-muted">{forgot ? "Email" : "Email or username"}</span>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type={forgot ? "email" : "text"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 w-full rounded-xl border border-border bg-surface pl-10 pr-4 text-sm text-heading outline-none transition focus:border-brand-400 focus:ring-4 focus:ring-brand-50"
                placeholder="you@email.com"
                autoComplete={forgot ? "email" : "username"}
                required
              />
            </div>
          </label>

          {!forgot && (
          <label className="mb-2 block">
            <span className="mb-1.5 block text-xs font-semibold text-muted">Password</span>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 w-full rounded-xl border border-border bg-surface pl-10 pr-12 text-sm text-heading outline-none transition focus:border-brand-400 focus:ring-4 focus:ring-brand-50"
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted"
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          )}

          <div className="mb-5 flex justify-end">
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600"
              onClick={() => {
                setForgot((f) => !f);
                setError(null);
                setNotice(null);
              }}
            >
              {forgot ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to sign in
                </>
              ) : (
                "Forgot password?"
              )}
            </button>
          </div>

          {notice && <p className="mb-3 rounded-xl bg-brand-50 px-3 py-2 text-xs font-medium text-heading">{notice}</p>}

          {error && (
            <p className="mb-3 rounded-xl bg-soft-red px-3 py-2 text-xs font-medium text-danger">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 text-sm font-bold text-white shadow-[0_8px_18px_-6px_rgba(255,106,61,0.55)] transition hover:bg-brand-600 disabled:opacity-70"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {forgot ? (loading ? "Sending…" : "Send reset link") : loading ? "Signing in…" : "Log in"}
          </button>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-muted">
            Use the account the school created for you.
            <br />
            Stay connected to photos, check-ins, and classroom moments.
          </p>
        </form>
      </motion.div>
    </div>
  );
}
