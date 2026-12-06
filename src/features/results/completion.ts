// Pure calculation and loading logic for program-wide evaluation completion
// rate (US 3.4.1, AC1–AC3). No Supabase/Next.js imports for direct unit testing.

import type { ActionResult } from "@/lib/action-result";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";
import type { Database } from "@/types/database";

export type DbPeriodStatus = Database["deg360"]["Enums"]["period_status"];
export type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];

export type VisiblePeriodStatus = Exclude<DbPeriodStatus, "draft">;

export const PERIOD_STATUS_LABELS: Record<VisiblePeriodStatus, string> = {
  active: "Açık",
  closed: "Geçmiş",
};

export type CompletionRate = {
  assigned: number;
  completed: number;
  remaining: number;
  percent: number | null;
};

export type RawPeriodRow = {
  id: string;
  title: string | null;
  status: DbPeriodStatus;
  startsAt: string;
};

export type SelectablePeriod = {
  id: string;
  title: string;
  status: VisiblePeriodStatus;
  statusLabel: string;
  startsAt: string;
};

export type OverallCompletionData = {
  periods: SelectablePeriod[];
  selectedPeriod: SelectablePeriod | null;
  completion: CompletionRate | null;
};

export type AssignmentCounts = {
  assigned: number;
  completed: number;
};

export type LoadOverallCompletionDeps = {
  getCurrentUser: () => Promise<
    | { status: "signed-out" }
    | { status: "no-role"; id: string }
    | { status: "ok"; user: { id: string; role: Role } }
  >;
  fetchPeriods: () => Promise<RawPeriodRow[]>;
  fetchAssignmentCounts: (periodId: string) => Promise<AssignmentCounts>;
};

/**
 * Computes assigned, completed, remaining counts and percentage (AC1, AC2, AC4).
 * Returns `percent: null` when `assigned === 0`; otherwise rounds to nearest integer.
 */
export function calculateCompletionRate(
  completed: number,
  assigned: number,
): CompletionRate {
  if (assigned <= 0) {
    return { assigned: 0, completed: 0, remaining: 0, percent: null };
  }

  const safeCompleted = Math.min(Math.max(0, completed), assigned);
  const remaining = assigned - safeCompleted;
  const percent = Math.round((safeCompleted / assigned) * 100);
  return {
    assigned,
    completed: safeCompleted,
    remaining,
    percent,
  };
}

/** Excludes draft periods (AC1) and orders active periods first, then newest first. */
export function selectVisiblePeriods(
  rows: readonly RawPeriodRow[],
): SelectablePeriod[] {
  const visible: SelectablePeriod[] = [];

  for (const row of rows) {
    if (row.status === "draft") continue;
    visible.push({
      id: row.id,
      title: row.title?.trim() || "Değerlendirme dönemi",
      status: row.status,
      statusLabel: PERIOD_STATUS_LABELS[row.status],
      startsAt: row.startsAt,
    });
  }

  visible.sort((a, b) => {
    const aActive = a.status === "active" ? 0 : 1;
    const bActive = b.status === "active" ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;

    const timeDiff = Date.parse(b.startsAt) - Date.parse(a.startsAt);
    if (!Number.isNaN(timeDiff) && timeDiff !== 0) return timeDiff;

    return a.title.localeCompare(b.title, "tr");
  });

  return visible;
}

/** Picks the requested period if present, otherwise defaults to the first visible period. */
export function resolveSelectedPeriod(
  periods: readonly SelectablePeriod[],
  requestedPeriodId?: string | null,
): SelectablePeriod | null {
  if (periods.length === 0) return null;
  const trimmed = requestedPeriodId?.trim();
  if (trimmed) {
    const match = periods.find((period) => period.id === trimmed);
    if (match) return match;
  }
  return periods[0];
}

/** Loads visible periods and overall completion rate for the program team. */
export async function loadOverallCompletion(
  requestedPeriodId: string | undefined,
  deps: LoadOverallCompletionDeps,
): Promise<ActionResult<OverallCompletionData>> {
  try {
    const current = await deps.getCurrentUser();
    if (current.status === "signed-out") {
      return { ok: false, message: AUTH_MESSAGES.notSignedIn };
    }
    if (current.status === "no-role") {
      return { ok: false, message: AUTH_MESSAGES.noRole };
    }
    if (current.user.role !== "program_ekibi") {
      return { ok: false, message: AUTH_MESSAGES.forbidden };
    }

    const rawPeriods = await deps.fetchPeriods();
    const periods = selectVisiblePeriods(rawPeriods);
    const selectedPeriod = resolveSelectedPeriod(periods, requestedPeriodId);

    if (!selectedPeriod) {
      return {
        ok: true,
        data: {
          periods: [],
          selectedPeriod: null,
          completion: null,
        },
      };
    }

    const { assigned, completed } = await deps.fetchAssignmentCounts(
      selectedPeriod.id,
    );
    const completion = calculateCompletionRate(completed, assigned);

    return {
      ok: true,
      data: {
        periods,
        selectedPeriod,
        completion,
      },
    };
  } catch (error) {
    console.error("Failed to load overall completion rate", error);
    return {
      ok: false,
      message: "Tamamlama oranı yüklenemedi. Lütfen tekrar deneyin.",
    };
  }
}
