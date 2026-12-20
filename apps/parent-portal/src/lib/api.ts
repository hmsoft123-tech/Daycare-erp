"use client";

import { createApiClient } from "@kinder-pilot/api-client";

function redirectToLogin() {
  if (typeof window === "undefined" || window.location.pathname === "/login") return;
  window.location.assign("/login");
}

/**
 * Browser client for the family app's BFF (`/api/bff/*` → KinderPilot `/api/v1/*`).
 * The JWT stays in an HttpOnly cookie that the proxy attaches.
 */
export const api = createApiClient({ baseUrl: "/api/bff", onUnauthorized: redirectToLogin });

/** The backend's `message` when it sent one (e.g. a 409 business rule), otherwise the fallback. */
export function apiErrorMessage(error: unknown, fallback = "Something went wrong."): string {
  const body = (error as { body?: { message?: unknown; error?: unknown } } | null)?.body;
  if (typeof body?.message === "string" && body.message) return body.message;
  if (typeof body?.error === "string" && body.error) return body.error;
  const status = (error as { status?: number } | null)?.status;
  if (status === 403) return "You can't do this for this child.";
  return status ? `${fallback} (error ${status})` : fallback;
}

/** Downloads a PDF from `/api/bff{path}` (receipts, challans, documents). */
export async function downloadPdf(path: string, fileName: string) {
  const res = await fetch(`/api/bff${path}`, {
    credentials: "same-origin",
    headers: { Accept: "application/pdf, application/json", "X-Requested-With": "XMLHttpRequest" },
  });
  if (!res.ok) {
    let message = `Could not open the PDF (error ${res.status})`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName.replace(/[^\w.-]+/g, "-")}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** "?a=1&b=2" from the defined values. */
export function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `?${s}` : "";
}
