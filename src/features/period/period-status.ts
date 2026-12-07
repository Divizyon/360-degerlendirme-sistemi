// Period status in the period list (US 1.1.2).
// Statuses, labels and badge colours come from the shared source
// `@/lib/status-labels` (Tech Lead decision). This file keeps only what the
// list needs on top of it:
// - which database combinations are valid, and an "unknown" status for the
//   rest, so one bad row does not break the whole list;
// - the reverse mapping for the status filter (screen status -> columns);
// - which statuses can be edited or deleted (US 1.1.3).

import {
  derivePeriodDisplayStatus,
  getPeriodStatusMeta,
  type DbPeriodStatus,
  type DbResultStatus,
  type PeriodDisplayStatus,
  type StatusBadgeMeta,
} from "@/lib/status-labels";

/** Shown for a row whose database values are not a valid combination. */
export const UNKNOWN_PERIOD_STATUS = "unknown";

/** A status in the list: one of the shared statuses, or "unknown". */
export type PeriodListStatus = PeriodDisplayStatus | typeof UNKNOWN_PERIOD_STATUS;

const UNKNOWN_STATUS_META: StatusBadgeMeta = { label: "Bilinmiyor", variant: "neutral" };

// Which periods can be edited or deleted (US 1.1.3 AC4): drafts only.
// The database does not enforce this, so the update and delete queries also
// filter on it. Both values below say the same thing; keep them together.

/** `deg360.periods.status` of a period that can be edited or deleted. */
export const EDITABLE_DB_STATUS: DbPeriodStatus = "draft";

/** True when the list may show edit and delete for a period of this status (never for "unknown"). */
export function isEditablePeriodStatus(status: PeriodListStatus): boolean {
  return status === "draft";
}

/**
 * True for the combinations the database check allows: `result_status` is
 * 'pending', or `status` is 'closed'. Also false for text outside the enums.
 */
export function isValidPeriodStatusCombination(
  status: string,
  resultStatus: string,
): boolean {
  if (resultStatus === "pending") {
    return status === "draft" || status === "active" || status === "closed";
  }
  return (
    status === "closed" && (resultStatus === "approved" || resultStatus === "published")
  );
}

/**
 * The status shown in the list for a row's two columns. A combination the
 * database should not allow (e.g. draft + published) becomes "unknown"; the
 * caller logs it.
 */
export function toPeriodListStatus(status: string, resultStatus: string): PeriodListStatus {
  if (!isValidPeriodStatusCombination(status, resultStatus)) return UNKNOWN_PERIOD_STATUS;
  return derivePeriodDisplayStatus(status as DbPeriodStatus, resultStatus as DbResultStatus);
}

/** Label and badge colour: shared ones, plus "Bilinmiyor" (neutral). */
export function getPeriodListStatusMeta(status: PeriodListStatus): StatusBadgeMeta {
  return status === UNKNOWN_PERIOD_STATUS ? UNKNOWN_STATUS_META : getPeriodStatusMeta(status);
}

/** The other direction, for filtering: which column values a status means. */
export function periodStatusFilter(periodStatus: PeriodDisplayStatus): {
  status: DbPeriodStatus;
  result_status?: DbResultStatus;
} {
  switch (periodStatus) {
    case "draft":
      return { status: "draft" };
    case "active":
      return { status: "active" };
    case "closed":
      return { status: "closed", result_status: "pending" };
    case "approved":
      return { status: "closed", result_status: "approved" };
    case "published":
      return { status: "closed", result_status: "published" };
  }
}
