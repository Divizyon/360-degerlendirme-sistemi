// Supabase reads for the technical and inventory type scores (rev25b). Thin: the rules are in
// external-type-scores.ts. Normal server client (the user's session); RLS applies (ADR-0005).
// Program team reads participant_technical_areas and participant_type_scores (role permissions).
import "server-only";

import type { createClient } from "@/lib/supabase/server";

import type { ResultSourceDeps } from "./compute-results";
import { check } from "./supabase-deps";

type Deg360 = ReturnType<Awaited<ReturnType<typeof createClient>>["schema"]>;

// participant_technical_areas.technical_score (divizyon-veri CU-z8r3fecdtr) is not in the
// generated types yet (database.ts is not edited by hand), so this one read is untyped;
// compute-results.ts checks the rows with zod.
type UntypedSelect = {
  from(table: "participant_technical_areas"): {
    select(columns: string): {
      eq(column: string, value: string): {
        not(column: string, operator: string, value: null): PromiseLike<{
          data: unknown;
          error: { message: string; code?: string } | null;
        }>;
      };
    };
  };
};

export function externalScoreSourceDeps(
  deg360: () => Promise<Deg360>,
): Pick<ResultSourceDeps, "listTechnicalScores" | "listInventoryScores" | "getIterationId"> {
  return {
    async listTechnicalScores(periodId) {
      const db = (await deg360()) as unknown as UntypedSelect;
      return check(
        await db
          .from("participant_technical_areas")
          .select("participant_id, technical_score")
          .eq("period_id", periodId)
          .not("technical_score", "is", null),
      );
    },

    async listInventoryScores(kind) {
      const db = await deg360();
      const periods = check(await db.from("periods").select("id, iteration_id, ends_at").eq("source", kind)) ?? [];
      if (periods.length === 0) return [];
      const byId = new Map(periods.map((period) => [period.id, period]));
      // The inventory score is the participant's overall score (evaluation_type null) in that period.
      const rows =
        check(
          await db
            .from("participant_type_scores")
            .select("participant_id, period_id, score")
            .in("period_id", [...byId.keys()])
            .is("evaluation_type", null),
        ) ?? [];
      return rows.map((row) => ({
        participant_id: row.participant_id,
        period_id: row.period_id,
        score: row.score,
        iteration_id: byId.get(row.period_id)?.iteration_id ?? null,
        ends_at: byId.get(row.period_id)?.ends_at ?? null,
      }));
    },

    async getIterationId(periodId) {
      const row = check(await (await deg360()).from("periods").select("iteration_id").eq("id", periodId).maybeSingle());
      return row?.iteration_id ?? null;
    },
  };
}
