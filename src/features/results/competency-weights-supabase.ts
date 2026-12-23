// Supabase read for the competency weights (PO, 23 Aralık 2026). Normal server client (the user's
// session); RLS applies (ADR-0005), with the same permission as the type weights.
import "server-only";

import type { createClient } from "@/lib/supabase/server";

import type { ResultSourceDeps } from "./compute-results";
import { check } from "./supabase-deps";

type Deg360 = ReturnType<Awaited<ReturnType<typeof createClient>>["schema"]>;

// Not in the generated types yet (database.ts is not edited by hand); compute-results.ts checks
// the rows with zod.
type UntypedSelect = {
  from(table: "period_competency_weights"): {
    select(columns: string): {
      eq(column: string, value: string): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
    };
  };
};

export function competencyWeightDeps(deg360: () => Promise<Deg360>): Pick<ResultSourceDeps, "listCompetencyWeights"> {
  return {
    async listCompetencyWeights(periodId) {
      const db = (await deg360()) as unknown as UntypedSelect;
      return check(await db.from("period_competency_weights").select("competency_id, weight").eq("period_id", periodId));
    },
  };
}
