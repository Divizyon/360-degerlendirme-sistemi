// Supabase reads for the technical and inventory type scores (rev25b). Thin: the rules are in
// external-type-scores.ts. Normal server client (the user's session); RLS applies (ADR-0005).
// Program team reads participant_technical_areas, period_type_weights and the inventory section
// scores (get_inventory_section_progress: closed inventory periods with participant_results read).
import "server-only";

import type { createClient } from "@/lib/supabase/server";

import type { ResultSourceDeps } from "./compute-results";
import { check } from "./supabase-deps";

type Deg360 = ReturnType<Awaited<ReturnType<typeof createClient>>["schema"]>;

type Untyped = { data: unknown; error: { message: string; code?: string } | null };

// participant_technical_areas.technical_score (CU-z8r3fecdtr) and period_type_weights.source_period_id
// (REV27) are not in the generated types yet (database.ts is not edited by hand), so these two reads
// are untyped; compute-results.ts checks the rows with zod.
type UntypedSelect = {
  from(table: "participant_technical_areas" | "period_type_weights"): {
    select(columns: string): {
      eq(column: string, value: string): {
        not(column: string, operator: string, value: null): PromiseLike<Untyped>;
        in(column: string, values: readonly string[]): PromiseLike<Untyped>;
      };
    };
  };
};

export function externalScoreSourceDeps(
  deg360: () => Promise<Deg360>,
): Pick<ResultSourceDeps, "listTechnicalScores" | "listInventorySources" | "listInventorySectionScores"> {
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

    async listInventorySources(periodId) {
      const db = (await deg360()) as unknown as UntypedSelect;
      return check(
        await db
          .from("period_type_weights")
          .select("evaluation_type, source_period_id")
          .eq("period_id", periodId)
          .in("evaluation_type", ["baseline_inventory", "end_inventory"]),
      );
    },

    async listInventorySectionScores(sourcePeriodId) {
      return check(
        await (await deg360())
          .rpc("get_inventory_section_progress")
          .or(`baseline_period_id.eq.${sourcePeriodId},end_period_id.eq.${sourcePeriodId}`),
      );
    },
  };
}
