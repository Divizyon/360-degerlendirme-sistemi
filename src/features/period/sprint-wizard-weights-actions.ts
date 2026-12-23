"use server";

// Sprint wizard: writes the Kontrol step's scoring weights into one new draft period
// (Efe, 21 Ara). The rules are in sprint-wizard-weights.ts; the first step there is
// the session and permission check. The user's session client is used, so RLS applies.
import "server-only";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { saveSprintWizardWeights } from "./sprint-wizard-weights";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

// deg360.period_competency_weights is not in the generated types yet (database.ts is not edited by hand).
type UntypedCompetencyWeights = {
  from(table: "period_competency_weights"): {
    insert(rows: readonly object[]): PromiseLike<{ error: { message: string } | null }>;
  };
};

export async function saveSprintWizardWeightsAction(periodId: string, input: unknown): Promise<ActionResult> {
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());
  const deg360 = async () => (await supabase()).schema("deg360");

  return saveSprintWizardWeights(periodId, input, {
    async authorize() {
      const db = await supabase();
      const auth = await requirePermission("period_type_weights", "create", { supabase: db });
      if (!auth.ok) return { ok: false, message: auth.message };
      return { ok: true };
    },

    async readPeriod(id) {
      const db = await deg360();
      const [period, questions] = await Promise.all([
        db.from("periods").select("status").eq("id", id).maybeSingle(),
        db.from("period_questions").select("competency_id").eq("period_id", id),
      ]);
      if (period.error) throw new Error(period.error.message);
      if (questions.error) throw new Error(questions.error.message);
      if (!period.data) return null;
      return {
        status: period.data.status,
        competencyIds: questions.data.flatMap((row) => (row.competency_id ? [row.competency_id] : [])),
      };
    },

    async writeCompetencyWeights(id, rows) {
      const db = (await deg360()) as unknown as UntypedCompetencyWeights;
      const { error } = await db
        .from("period_competency_weights")
        .insert(rows.map((row) => ({ period_id: id, competency_id: row.competencyId, weight: row.weight })));
      if (error) throw new Error(error.message);
    },

    async writeTypeWeights(id, rows) {
      const db = await deg360();
      const { error } = await db
        .from("period_type_weights")
        .insert(rows.map((row) => ({ period_id: id, evaluation_type: row.evaluationType, weight: row.weight })));
      if (error) throw new Error(error.message);
    },

    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[saveSprintWizardWeightsAction]", error);
    },
  });
}
