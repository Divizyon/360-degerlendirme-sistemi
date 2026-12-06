// Period status as the program team sees it (US 1.1.2).
// The database keeps two columns: `status` (draft | active | closed) and
// `result_status` (pending | approved | published, only past 'pending' once the
// period is closed). The screen shows one combined status.

import type { BadgeProps } from "@/components/ui/badge";

export const PERIOD_STATUSES = [
  "draft",
  "open",
  "closed",
  "approved",
  "published",
] as const;

export type PeriodStatus = (typeof PERIOD_STATUSES)[number];

/** `deg360.periods.status` */
export type DbPeriodStatus = "draft" | "active" | "closed";
/** `deg360.periods.result_status` */
export type DbResultStatus = "pending" | "approved" | "published";

export const PERIOD_STATUS_LABELS: Record<PeriodStatus, string> = {
  draft: "Taslak",
  open: "Açık",
  closed: "Kapandı",
  approved: "Onaylandı",
  published: "Yayımlandı",
};

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

// Badge variants follow docs/design/design-rules.md, section 6 ("Dönem durumları").
// Design Rules does not define `approved` yet; it uses `neutral` for now and
// will be asked in the PR.
export const PERIOD_STATUS_BADGE_VARIANTS: Record<PeriodStatus, BadgeVariant> = {
  draft: "neutral",
  open: "success",
  closed: "neutral",
  approved: "neutral",
  published: "info",
};

// Which periods can be edited or deleted (US 1.1.3 AC4): drafts only.
// The database does not enforce this, so the update and delete queries also
// filter on it. Both values below say the same thing; keep them together.

/** `deg360.periods.status` of a period that can be edited or deleted. */
export const EDITABLE_DB_STATUS: DbPeriodStatus = "draft";

/** True when the list may show edit and delete for a period of this status. */
export function isEditablePeriodStatus(status: PeriodStatus): boolean {
  return status === "draft";
}

export function isPeriodStatus(value: string): value is PeriodStatus {
  return (PERIOD_STATUSES as readonly string[]).includes(value);
}

/**
 * Combines the two database columns into the status shown on screen.
 * Throws for a combination the database check does not allow
 * (e.g. active + approved), so bad data is not shown as a wrong status.
 */
export function toPeriodStatus(status: string, resultStatus: string): PeriodStatus {
  if (status === "draft" && resultStatus === "pending") return "draft";
  if (status === "active" && resultStatus === "pending") return "open";
  if (status === "closed") {
    if (resultStatus === "pending") return "closed";
    if (resultStatus === "approved") return "approved";
    if (resultStatus === "published") return "published";
  }
  throw new Error(
    `Unexpected period status combination: ${status} / ${resultStatus}`,
  );
}

/** The other direction, for filtering: which column values a status means. */
export function periodStatusFilter(periodStatus: PeriodStatus): {
  status: DbPeriodStatus;
  result_status?: DbResultStatus;
} {
  switch (periodStatus) {
    case "draft":
      return { status: "draft" };
    case "open":
      return { status: "active" };
    case "closed":
      return { status: "closed", result_status: "pending" };
    case "approved":
      return { status: "closed", result_status: "approved" };
    case "published":
      return { status: "closed", result_status: "published" };
  }
}
