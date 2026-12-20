// Reads the stages of a program period's evaluations for the overview calendar (Efe rev42).
// See period-milestones.ts: the table exists only in the local database, so any error
// (e.g. the table is missing) returns no stages and the page carries on without the card.
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";

import { mergeMilestoneGroups, toPeriodMilestones, type PeriodMilestone } from "./period-milestones";

type QueryResponse = { data: unknown; error: { message: string; code?: string } | null };

/** `deg360.period_milestones`, which the generated types do not have yet. */
type UntypedMilestonesTable = {
  select(columns: string): {
    in(column: string, values: string[]): { order(column: string): PromiseLike<QueryResponse> };
  };
};
type UntypedSchema = { from(table: string): UntypedMilestonesTable };

/**
 * Efe (21 Ara): the stages of every given (non-draft) evaluation, merged into one
 * calendar: identical stages once, the others with the team they belong to
 * (`labelOfTeam`; a period without a team gets "Program geneli").
 */
export async function getScopeMilestones(
  periodIds: readonly string[],
  labelOfTeam: (teamId: number) => string,
): Promise<PeriodMilestone[]> {
  await connection();
  if (periodIds.length === 0) return [];

  try {
    const auth = await requireRole(["program_ekibi"]);
    if (!auth.ok) return [];

    const ids = [...periodIds];
    const schema = auth.supabase.schema("deg360") as unknown as UntypedSchema;
    const [milestones, periods] = await Promise.all([
      schema.from("period_milestones").select("period_id, title, subtitle, starts_on, ends_on, sort_order").in("period_id", ids).order("sort_order"),
      auth.supabase.schema("deg360").from("periods").select("id, team_id").in("id", ids),
    ]);
    if (milestones.error) {
      // Expected outside the local database (no such table): no stages, no error page.
      console.warn("[getScopeMilestones] stages not read:", milestones.error.code ?? milestones.error.message);
      return [];
    }
    if (periods.error) throw new Error(`Could not read periods: ${periods.error.message}`);

    const rows = Array.isArray(milestones.data) ? (milestones.data as { period_id?: unknown }[]) : [];
    return mergeMilestoneGroups(
      periods.data.map((period) => ({
        label: period.team_id === null ? "Program geneli" : labelOfTeam(period.team_id),
        milestones: toPeriodMilestones(rows.filter((row) => row.period_id === period.id)),
      })),
    );
  } catch (error) {
    console.error("[getScopeMilestones]", error);
    return [];
  }
}
