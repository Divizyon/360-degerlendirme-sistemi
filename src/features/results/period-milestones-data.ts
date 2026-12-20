// Reads the stages of a period for the overview calendar (Efe rev42). See period-milestones.ts:
// the table exists only in the local database, so any error (e.g. the table is missing)
// returns no stages and the page carries on without the card.
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";

import { toPeriodMilestones, type PeriodMilestone } from "./period-milestones";

type QueryResponse = { data: unknown; error: { message: string; code?: string } | null };

/** `deg360.period_milestones`, which the generated types do not have yet. */
type UntypedMilestonesTable = {
  select(columns: string): {
    eq(column: string, value: string): { order(column: string): PromiseLike<QueryResponse> };
  };
};
type UntypedSchema = { from(table: string): UntypedMilestonesTable };

export async function getPeriodMilestones(periodId: string | null): Promise<PeriodMilestone[]> {
  await connection();
  if (!periodId) return [];

  try {
    const auth = await requireRole(["program_ekibi"]);
    if (!auth.ok) return [];

    const schema = auth.supabase.schema("deg360") as unknown as UntypedSchema;
    const { data, error } = await schema
      .from("period_milestones")
      .select("title, subtitle, starts_on, ends_on, sort_order")
      .eq("period_id", periodId)
      .order("sort_order");
    if (error) {
      // Expected outside the local database (no such table): no stages, no error page.
      console.warn("[getPeriodMilestones] stages not read:", error.code ?? error.message);
      return [];
    }
    return toPeriodMilestones(data);
  } catch (error) {
    console.error("[getPeriodMilestones]", error);
    return [];
  }
}
