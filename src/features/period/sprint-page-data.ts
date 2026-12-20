// Reads the sprint page (/donemler/sprint/[sprintId], 038 EK 2). Read only.
// Role check first (`program_ekibi`, the same as the period page), then the
// period list loader of /donemler for the sprint's program period; no new
// query. The squad cards and the summary row are built from that list.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import { checkPermission, requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { countDeletionImpactByPeriod, type DeletionImpact } from "./delete-period-impact";
import { buildSquadCards, type SquadCard } from "./period-groups";
import { getPeriodList } from "./period-list-data";
import { sprintDisplayName, sprintOrdinal } from "./sprint-ordinal";
import { buildOverviewRows, type OverviewRow } from "./period-overview-table";

export type SprintPageData = {
  sprint: { id: number; name: string };
  iteration: { id: number; name: string } | null;
  /** The sprint's row of the summary table: dates, "4 squad • 46 kişi", shared status. */
  row: OverviewRow | null;
  cards: SquadCard[];
  /** periods:update, as on /donemler ("Sprinti yönet" menu actions). */
  canManage: boolean;
  /** periods:delete: "Sil" on the squad cards (task 048). Missing = false. */
  canDeletePeriods?: boolean;
  /** Counts for the strong delete confirmation of started periods, by period id. */
  deleteImpactByPeriodId?: Record<string, DeletionImpact>;
};

/**
 * `null` data: the sprint is not in the program period (unknown id or another
 * period); the page shows "not found".
 */
export async function getSprintPageData(
  sprintId: number,
  iterationId: number | undefined,
): Promise<ActionResult<SprintPageData | null>> {
  await connection();

  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) return { ok: false, message: auth.message };

  const [list, canDeletePeriods] = await Promise.all([
    getPeriodList(iterationId === undefined ? {} : { iterationId }),
    // Only decides whether "Sil" is shown; deletePeriodAction checks on its own.
    checkPermission("periods", "delete"),
  ]);
  if (!list.ok) return list;
  const { periods, iterations, iterationSprints, selectedIterationId, participationByPeriodId } = list.data;

  const sprint = iterationSprints.find((item) => item.id === sprintId);
  if (!sprint) return { ok: true, data: null };

  const iterationName = iterations.find((item) => item.id === String(selectedIterationId))?.name ?? null;
  const sprintPeriods = periods.filter((period) => period.sprintId === sprintId);

  const cards = buildSquadCards(sprintPeriods, sprintId, participationByPeriodId);
  // Started periods only, and only for someone who may delete (task 048 EK 1).
  const startedIds = canDeletePeriods ? cards.filter((card) => card.status !== "draft").map((card) => card.periodId) : [];
  const deleteImpactByPeriodId = countDeletionImpactByPeriod(await listAssignmentStatuses(startedIds));

  return {
    ok: true,
    data: {
      // 038 EK 6: "Sprint 1 · Divizyon Günlüğü".
      sprint: { id: sprint.id, name: sprintDisplayName(sprintOrdinal(iterationSprints, sprint.id), sprint.name) },
      iteration:
        selectedIterationId === null || iterationName === null
          ? null
          : { id: selectedIterationId, name: iterationName },
      row:
        buildOverviewRows(sprintPeriods, iterationSprints, selectedIterationId, participationByPeriodId).find(
          (item) => item.sprintId === sprintId,
        ) ?? null,
      cards,
      canManage: list.data.canUpdatePeriods,
      canDeletePeriods,
      deleteImpactByPeriodId,
    },
  };
}

/** Active tasks' statuses of a few periods (the user's session, so RLS applies). */
async function listAssignmentStatuses(periodIds: readonly string[]): Promise<{ periodId: string; status: string }[]> {
  if (periodIds.length === 0) return [];
  const client = await createClient();
  const rows = await fetchAllPages(async (from, to) => {
    const { data, error } = await client
      .schema("deg360")
      .from("assignments")
      .select("period_id, status")
      .in("period_id", [...periodIds])
      .is("removed_at", null)
      .order("id")
      .range(from, to);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
  return rows.map((row) => ({ periodId: row.period_id, status: row.status }));
}
