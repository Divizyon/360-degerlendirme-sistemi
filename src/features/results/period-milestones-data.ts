// Reads what the overview calendar is computed from (Efe, 21 Ara): the program period
// (ortak.iterations), its sprints (ortak.sprints) and its non-draft evaluations
// (deg360.periods). User session (RLS applies; these rows are readable by every
// signed-in user), program team only. Any error gives no stages: the page carries on
// without the calendar card.
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";

import { computeIterationMilestones } from "./iteration-calendar";
import type { PeriodMilestone } from "./period-milestones";

/** deg360.period_source of a sprint evaluation. */
const SPRINT_EVALUATION_SOURCE = "system";

/**
 * Stages of the program period `iterationId`, from its sprints and the given
 * (non-draft) evaluations. Only sprint evaluations (source 'system') count for
 * "Değerlendirmeler": inventories and imports of the same program period carry its
 * iteration_id too and would stretch the stage over "Ana Envanter" (review O-1). With `teamId`, only that team's evaluations and the
 * sprints they belong to (team detail).
 */
export async function getIterationMilestones(
  iterationId: number | null,
  periodIds: readonly string[],
  teamId?: number | null,
): Promise<PeriodMilestone[]> {
  await connection();
  if (iterationId === null) return [];

  try {
    const auth = await requireRole(["program_ekibi"]);
    if (!auth.ok) return [];

    const ortak = auth.supabase.schema("ortak");
    const [iteration, sprints, periods] = await Promise.all([
      ortak.from("iterations").select("starts_on, ends_on").eq("id", iterationId).maybeSingle(),
      ortak.from("sprints").select("id, starts_on, ends_on").eq("iteration_id", iterationId),
      periodIds.length === 0
        ? Promise.resolve({ data: [], error: null })
        : auth.supabase
            .schema("deg360")
            .from("periods")
            .select("id, sprint_id, team_id, source, starts_at, ends_at")
            .in("id", [...periodIds])
            // Same rule as the sprint wizard: sprint evaluations only.
            .eq("source", SPRINT_EVALUATION_SOURCE),
    ]);
    if (iteration.error) throw new Error(`Could not read iteration: ${iteration.error.message}`);
    if (sprints.error) throw new Error(`Could not read sprints: ${sprints.error.message}`);
    if (periods.error) throw new Error(`Could not read periods: ${periods.error.message}`);
    if (!iteration.data) return [];

    // Checked here as well, so a row of another source never reaches the calendar.
    const sprintPeriods = periods.data.filter((period) => period.source === SPRINT_EVALUATION_SOURCE);
    const teamPeriods =
      teamId === undefined ? sprintPeriods : sprintPeriods.filter((period) => period.team_id === teamId);
    const teamSprintIds = new Set(teamPeriods.map((period) => period.sprint_id));
    const teamSprints =
      teamId === undefined ? sprints.data : sprints.data.filter((sprint) => teamSprintIds.has(sprint.id));

    return computeIterationMilestones({
      iteration: { startsOn: iteration.data.starts_on, endsOn: iteration.data.ends_on },
      sprints: teamSprints.map((sprint) => ({ startsOn: sprint.starts_on, endsOn: sprint.ends_on })),
      periods: teamPeriods.map((period) => ({ startsAt: period.starts_at, endsAt: period.ends_at })),
    });
  } catch (error) {
    console.error("[getIterationMilestones]", error);
    return [];
  }
}
