"use client";

import Link from "next/link";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getInitials, cn } from "@/lib/utils";
import type { HrKanbanCard } from "@/lib/hr-recruitment-api";
import { Clock, FileText, GraduationCap, Mail, Phone } from "lucide-react";

function priorityStyle(badge: string): string {
  const b = badge.toLowerCase();
  if (b.includes("high") || b.includes("urgent") || b.includes("hot")) return "bg-soft-red text-danger";
  if (b.includes("low")) return "bg-bg text-muted";
  return "bg-soft-yellow text-[#B76E00]";
}

export function StaffInquiryCardView({ card, branchName }: { card: HrKanbanCard; branchName?: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: String(card.id),
    data: { card },
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}>
      <Card className="cursor-grab shadow-card transition-shadow active:cursor-grabbing hover:shadow-card-hover">
        <CardContent className="p-4">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {card.priorityBadge && (
              <span
                className={cn(
                  "inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                  priorityStyle(card.priorityBadge)
                )}
              >
                {card.priorityBadge}
              </span>
            )}
            {card.positionApplied && (
              <Badge variant="secondary" className="max-w-full truncate text-[10px]">
                {card.positionApplied}
              </Badge>
            )}
          </div>

          <div className="flex items-start gap-3">
            <Avatar className="h-9 w-9">
              <AvatarFallback className="bg-brand-50 text-xs font-semibold text-brand-700">
                {getInitials(card.applicantName || "?")}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <Link
                href={`/hr/inquiries/${card.id}`}
                className="font-semibold text-heading hover:text-brand-500"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {card.applicantName || "Unnamed candidate"}
              </Link>
              <p className="text-xs text-muted">
                {card.yearsOfExperience ? `${card.yearsOfExperience} experience` : "Experience not given"}
                {branchName ? ` · ${branchName}` : ""}
              </p>
            </div>
          </div>

          {card.highestQualification && (
            <p className="mt-2 flex items-center gap-1.5 truncate text-xs text-muted">
              <GraduationCap className="h-3 w-3 shrink-0" />
              <span className="truncate">{card.highestQualification}</span>
            </p>
          )}

          <div className="mt-2 space-y-1">
            {card.email && (
              <div className="flex items-center gap-1.5 truncate text-xs text-heading">
                <Mail className="h-3 w-3 shrink-0 text-muted" />
                <span className="truncate">{card.email}</span>
              </div>
            )}
            {card.phone && (
              <div className="flex items-center gap-1.5 truncate text-xs text-muted">
                <Phone className="h-3 w-3 shrink-0" />
                <span className="truncate">{card.phone}</span>
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-xs font-medium text-[#919EAB]">
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {card.daysInStage ?? 0} days in stage
            </span>
            {card.resumeUrl && (
              <a
                href={card.resumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-brand-600 hover:underline"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <FileText className="h-3 w-3" />
                CV
              </a>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
