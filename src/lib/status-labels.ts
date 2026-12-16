// Shared period lifecycle status labels and Badge variants (US 0.1.1, T0.1.1-3).
// Source of truth: docs/design/design-rules.md (Section 6) and deg360 enums.

import type { BadgeProps } from "@/components/ui/badge";
import type { Database } from "@/types/database";

export type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];
export type DbResultStatus = Database["deg360"]["Enums"]["result_status"];
export type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];

export const PERIOD_DISPLAY_STATUSES = [
  "draft",
  "active",
  "closed",
  "approved",
  "published",
] as const;

export type PeriodDisplayStatus = (typeof PERIOD_DISPLAY_STATUSES)[number];

export type StatusBadgeVariant = NonNullable<BadgeProps["variant"]>;

export type StatusBadgeMeta = {
  label: string;
  variant: StatusBadgeVariant;
  className?: string;
};

/**
 * Period status labels and Badge variants.
 * `approved` ("Onaylandı") uses `warning` pending PO confirmation (design-rules.md Section 10).
 * `closed` ("Kapandı") uses muted secondary gray to stay distinct from `draft` (`neutral`).
 */
export const PERIOD_STATUS_META: Record<PeriodDisplayStatus, StatusBadgeMeta> = {
  draft: { label: "Taslak", variant: "neutral" },
  active: { label: "Açık", variant: "success" },
  closed: {
    label: "Kapandı",
    variant: "neutral",
    className:
      "bg-[color-mix(in_srgb,var(--text-secondary)_12%,var(--bg-page))] text-[var(--text-secondary)]",
  },
  approved: { label: "Onaylandı", variant: "warning" },
  published: { label: "Yayımlandı", variant: "info" },
};

/**
 * Derives the user-facing period lifecycle status from `deg360.periods.status`
 * and `deg360.periods.result_status`.
 */
export function derivePeriodDisplayStatus(
  periodStatus: DbPeriodStatus,
  resultStatus: DbResultStatus = "pending",
): PeriodDisplayStatus {
  if (periodStatus === "closed") {
    if (resultStatus === "published") return "published";
    if (resultStatus === "approved") return "approved";
  }
  return periodStatus;
}

export function getPeriodStatusMeta(status: PeriodDisplayStatus): StatusBadgeMeta {
  return PERIOD_STATUS_META[status];
}

export function isPeriodDisplayStatus(value: string): value is PeriodDisplayStatus {
  return (PERIOD_DISPLAY_STATUSES as readonly string[]).includes(value);
}

/**
 * Evaluation task (assignment) status labels and Badge variants.
 * PO decision (14 Dec): only the names shown in the UI change; the technical
 * values of `deg360.assignments.status` stay the same (design-rules.md Section 6,
 * AGENTS.md Section 6). Every screen takes the names from here.
 */
export const ASSIGNMENT_STATUS_META: Record<DbAssignmentStatus, StatusBadgeMeta> = {
  pending: { label: "Bekliyor", variant: "neutral" },
  draft: { label: "Devam ediyor", variant: "warning" },
  completed: { label: "Tamamlandı", variant: "success" },
  not_completed: { label: "Süresi geçti", variant: "error" },
};

/** Answered and total question counts of a task, for "Devam ediyor (3/8 soru)". */
export type AssignmentProgress = { answered: number; total: number };

/**
 * The task status name shown in the UI. A task in progress also shows how many
 * questions are answered, when that is known: "Devam ediyor (3/8 soru)".
 */
export function assignmentStatusLabel(
  status: DbAssignmentStatus,
  progress?: AssignmentProgress | null,
): string {
  const label = ASSIGNMENT_STATUS_META[status].label;
  if (status !== "draft" || !progress || progress.total <= 0) return label;
  const answered = Math.min(Math.max(progress.answered, 0), progress.total);
  return `${label} (${answered}/${progress.total} soru)`;
}
