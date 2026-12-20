"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ParentSession = {
  parentName: string;
  email: string;
  username: string;
  /** The parent's user id (a PIN is set for the guardian by this id) */
  userId: string;
};

type LoginResult = { ok: true } | { ok: false; message: string };

type AuthState = {
  isAuthenticated: boolean;
  session: ParentSession | null;
  login: (payload: { usernameOrEmail: string; password: string }) => Promise<LoginResult>;
  logout: () => Promise<void>;
  /** Re-reads the signed session (`/api/auth/session`); signs out locally when it has ended. */
  refresh: () => Promise<void>;
};

type SessionUser = { fullName?: string; email?: string; username?: string; userId?: string };

const toSession = (u: SessionUser | undefined): ParentSession => ({
  parentName: u?.fullName || u?.username || "Parent",
  email: u?.email ?? "",
  username: u?.username ?? "",
  userId: u?.userId ?? "",
});

/**
 * Parent sign-in on the KinderPilot API through this app's BFF. The JWT is kept in an
 * HttpOnly cookie; only the display name and email are stored here (for the header).
 */
export const useParentAuth = create<AuthState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      session: null,

      login: async ({ usernameOrEmail, password }) => {
        let res: Response;
        try {
          res = await fetch("/api/auth/login", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
            body: JSON.stringify({ usernameOrEmail: usernameOrEmail.trim(), password }),
          });
        } catch {
          return { ok: false, message: "No connection. Check your internet and try again." };
        }
        const data = (await res.json().catch(() => ({}))) as { user?: SessionUser; message?: string; error?: string };
        if (!res.ok) {
          return { ok: false, message: data.message || data.error || "Could not sign in. Please try again." };
        }
        set({ isAuthenticated: true, session: toSession(data.user) });
        return { ok: true };
      },

      logout: async () => {
        try {
          await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "same-origin",
            headers: { "X-Requested-With": "XMLHttpRequest" },
          });
        } catch {
          /* the cookies expire anyway */
        }
        set({ isAuthenticated: false, session: null });
      },

      refresh: async () => {
        try {
          const res = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
          if (res.status === 401) {
            set({ isAuthenticated: false, session: null });
            return;
          }
          if (!res.ok) return;
          const data = (await res.json()) as { user?: SessionUser };
          set({ isAuthenticated: true, session: toSession(data.user) });
        } catch {
          /* offline: keep what we have */
        }
      },
    }),
    {
      name: "kp-parent-auth",
      partialize: (s) => ({ isAuthenticated: s.isAuthenticated, session: s.session }),
    }
  )
);
