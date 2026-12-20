/**
 * Signed session cookie — Web Crypto only, so it runs in Edge middleware and Node.
 *
 * Two HttpOnly cookies are issued at login:
 *   kp_at   — the backend JWT, forwarded as `Authorization: Bearer` by the BFF proxy
 *   kp_sess — HMAC-signed profile (roles, permissions, tenant) used by middleware and
 *             server components for routing/UI. Tampering breaks the signature.
 * Neither is readable from JavaScript, so XSS cannot steal the token.
 */

export const ACCESS_COOKIE = "kp_at";
export const SESSION_COOKIE = "kp_sess";

/** The pair of cookies one app signs in with. */
export type CookieNames = { access: string; session: string };

/** Staff portal (the defaults above). */
export const STAFF_COOKIES: CookieNames = { access: ACCESS_COOKIE, session: SESSION_COOKIE };

/**
 * Family app. Its own names, so a parent signing in does not replace a staff session in
 * the same browser: on localhost the two apps differ only by port, and cookies ignore ports.
 */
export const PARENT_COOKIES: CookieNames = { access: "kpp_at", session: "kpp_sess" };

/** A branch from the login response (`BranchDto`). */
export type SessionBranch = {
  id: string;
  /** What the API's `branchId` / `branchCode` params expect, e.g. ISB-01 */
  code: string;
  name: string;
};

export type SessionUser = {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  tenantId: string;
  branchId: string | null;
  /** Codes of every branch the user can work in (all of the company's for an admin) — absent in older cookies */
  branchIds?: string[];
  /** The same branches with their names, for dropdowns — absent in older cookies */
  branches?: SessionBranch[];
  roles: string[];
  permissions: string[];
  /** Expiry, epoch seconds — mirrors the JWT */
  exp: number;
};

const DEV_SECRET ="kp-dev-only-session-secret-change-me-0123456789";

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set (32+ random characters) in production");
  }
  return DEV_SECRET;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let keyPromise: Promise<CryptoKey> | null = null;
function hmacKey(): Promise<CryptoKey> {
  keyPromise ??= crypto.subtle.importKey(
    "raw",
    encoder.encode(sessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
  return keyPromise;
}

export async function sealSession(session: SessionUser): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

/** Returns the session only if the signature is valid and it has not expired. */
export async function unsealSession(value: string | undefined | null): Promise<SessionUser | null> {
  if (!value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  try {
    // crypto.subtle.verify is constant-time.
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(),
      fromBase64Url(sig),
      encoder.encode(payload)
    );
    if (!ok) return null;
    const session = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as SessionUser;
    if (!session.exp || session.exp * 1000 <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

/**
 * Signed, expiring token for shareable links (e.g. hire invites) — stateless, so
 * it works on any server instance. The signature covers `purpose`, so a token
 * minted for one use (or a session cookie) never verifies as another.
 */
export async function sealToken<T extends object>(purpose: string, data: T, exp: number): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ exp, data })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), encoder.encode(`${purpose}.${payload}`));
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

/** Token data only if the signature matches `purpose` and it has not expired. */
export async function unsealToken<T>(
  purpose: string,
  value: string | undefined | null
): Promise<{ data: T; exp: number } | null> {
  if (!value || value.length > 4096) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(),
      fromBase64Url(sig),
      encoder.encode(`${purpose}.${payload}`)
    );
    if (!ok) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as {
      exp?: number;
      data?: T;
    };
    if (!parsed.exp || parsed.exp * 1000 <= Date.now() || !parsed.data) return null;
    return { data: parsed.data, exp: parsed.exp };
  } catch {
    return null;
  }
}

/** Reads `exp` from a JWT without verifying it — the backend verifies on every call. */
export function jwtExpiry(token: string): number | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as { exp?: unknown };
    return typeof claims.exp === "number" ? claims.exp : null;
  } catch {
    return null;
  }
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
  };
}
