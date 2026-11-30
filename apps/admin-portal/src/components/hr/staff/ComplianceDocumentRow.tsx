"use client";

import { useState } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { documentLabel, type ComplianceDoc, type ComplianceDocStatus } from "@/lib/hr-recruitment-api";

const DOC_STYLE: Record<ComplianceDocStatus, string> = {
  PENDING: "bg-soft-yellow text-[#B76E00]",
  VERIFIED: "bg-soft-green text-brand-700",
  REJECTED: "bg-soft-red text-danger",
};

/** One compliance document with View / Verify / Reject (`PUT /hr/staff/{staffId}/documents/{docId}/verify`). */
export function ComplianceDocumentRow({
  doc,
  canVerify,
  onVerify,
}: {
  doc: ComplianceDoc;
  canVerify: boolean;
  onVerify: (status: ComplianceDocStatus, reason?: string) => Promise<void>;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const act = async (status: ComplianceDocStatus, why?: string) => {
    setSaving(true);
    try {
      await onVerify(status, why);
      setRejecting(false);
      setReason("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold capitalize text-heading">{documentLabel(doc.documentType)}</p>
          <p className="truncate text-xs text-muted">
            {doc.documentName || "Uploaded file"}
            {doc.verifiedBy ? ` · checked by ${doc.verifiedBy}` : ""}
          </p>
          {doc.status === "REJECTED" && doc.rejectionReason && (
            <p className="mt-0.5 text-xs text-danger">Reason: {doc.rejectionReason}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${DOC_STYLE[doc.status] ?? ""}`}>
            {doc.status}
          </span>
          {doc.documentUrl && (
            <Button asChild size="sm" variant="outline">
              <a href={doc.documentUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                View
              </a>
            </Button>
          )}
          {canVerify && doc.status !== "VERIFIED" && (
            <Button type="button" size="sm" variant="success" disabled={saving} onClick={() => void act("VERIFIED")}>
              <Check className="h-3.5 w-3.5" />
              Verify
            </Button>
          )}
          {canVerify && doc.status !== "REJECTED" && !rejecting && (
            <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => setRejecting(true)}>
              <X className="h-3.5 w-3.5" />
              Reject
            </Button>
          )}
        </div>
      </div>
      {rejecting && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            className="min-w-[200px] flex-1"
            placeholder="Reason, e.g. unclear scan"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={saving || !reason.trim()}
            onClick={() => void act("REJECTED", reason.trim())}
          >
            Reject document
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>
            Cancel
          </Button>
        </div>
      )}
    </li>
  );
}
