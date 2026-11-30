"use client";

/**
 * Staff PDFs from the HR API (module 7.7). The JSON API client cannot read binary
 * bodies, so these go through the BFF with fetch directly and are saved as files.
 */
export type HrPdfKind = "id-card" | "offer-letter" | "experience-certificate" | "warning-letter";

export const HR_PDF_LABEL: Record<HrPdfKind, string> = {
  "id-card": "ID card",
  "offer-letter": "Offer letter",
  "experience-certificate": "Experience certificate",
  "warning-letter": "Warning letter",
};

export async function downloadHrPdf(staffId: number, kind: HrPdfKind, opts: { reason?: string; staffName?: string } = {}) {
  const qs = kind === "warning-letter" && opts.reason ? `?reason=${encodeURIComponent(opts.reason)}` : "";
  const res = await fetch(`/api/bff/hr/documents/staff/${staffId}/${kind}${qs}`, {
    method: kind === "warning-letter" ? "POST" : "GET",
    credentials: "same-origin",
    headers: { Accept: "application/pdf, application/json", "X-Requested-With": "XMLHttpRequest" },
  });
  if (!res.ok) {
    let message = `Could not generate the ${HR_PDF_LABEL[kind].toLowerCase()} (HTTP ${res.status})`;
    try {
      const body = (await res.json()) as { message?: string; error?: string };
      message = body.message || body.error || message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: "application/pdf" }));
  const safeName = (opts.staffName ?? `staff-${staffId}`).replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}-${kind}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
