// Period status as the program team sees it (US 1.1.2).
// The database keeps two columns: `status` (draft | active | closed) and
// `result_status` (pending | approved | published, only past 'pending' once the
// period is closed). The screen shows one combined status.

import type { VariantProps } from "class-variance-authority";

import type { badgeVariants } from "@/components/ui/badge";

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

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

// Karar bekliyor: durum renkleri Yusuf'un Design Rules (T0.1.1-1) ve tablo
// kuralları (T0.1.1-4) task'larında belirlenecek.
// Until then only existing badge variants are used, no new colors. "link" is
// avoided (it looks clickable) and "ghost" is too faint; some statuses share a
// look, the label text tells them apart.
export const PERIOD_STATUS_BADGE_VARIANTS: Record<PeriodStatus, BadgeVariant> = {
  draft: "outline",
  open: "default",
  closed: "secondary",
  approved: "outline",
  published: "secondary",
};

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
