// Reads the sprint page (/donemler/sprint/[sprintId], 038 EK 2). Read only.
// Role check first (`program_ekibi`, the same as the period page), then the
// period list loader of /donemler for the sprint's program period; no new
// query. The squad sections, inventories and the summary row are built from that list.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requireRole } from "@/lib/auth/guard";

import { getPeriodList } from "./period-list-data";
import { sprintDisplayName, sprintOrdinal } from "./sprint-ordinal";
import { buildOverviewRows, type OverviewRow } from "./period-overview-table";
import { buildSprintSections, type SprintSections } from "./sprint-sections";

export type SprintPageData = {
  sprint: { id: number; name: string };
  iteration: { id: number; name: string } | null;
  /** The sprint's row of the summary table: dates, "4 squad • 46 kişi", shared status. */
  row: OverviewRow | null;
  /** Every squad and inventory of the sprint; the view applies the filters. */
  sections: SprintSections;
  /** periods:update, as on /donemler ("Sprinti yönet" menu actions). */
  canManage: boolean;
  /** periods:delete: "Sil" on the squad cards (task 048). Missing = false. */
  canDeletePeriods?: boolean;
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

  const sections = buildSprintSections(periods, sprintId, participationByPeriodId);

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
      sections,
      canManage: list.data.canUpdatePeriods,
      canDeletePeriods,
    },
  };
}

