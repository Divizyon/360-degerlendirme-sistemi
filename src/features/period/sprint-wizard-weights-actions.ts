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

/** Rows with the same value go in one request; a row not updated is an error. */
function groupIds(rows: readonly { id: string; weight: number }[]): Map<number, string[]> {
  const groups = new Map<number, string[]>();
  for (const row of rows) groups.set(row.weight, [...(groups.get(row.weight) ?? []), row.id]);
  return groups;
}

export async function saveSprintWizardWeightsAction(periodId: string, input: unknown): Promise<ActionResult> {
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());
  const deg360 = async () => (await supabase()).schema("deg360");

  return saveSprintWizardWeights(periodId, input, {
    async authorize() {
      const db = await supabase();
      const checks = [
        ["period_questions", "update"],
        ["period_type_weights", "create"],
      ] as const;
      for (const [resource, action] of checks) {
        const auth = await requirePermission(resource, action, { supabase: db });
        if (!auth.ok) return { ok: false, message: auth.message };
      }
      return { ok: true };
    },

    async readPeriod(id) {
      const db = await deg360();
      const [period, questions] = await Promise.all([
        db.from("periods").select("status").eq("id", id).maybeSingle(),
        db.from("period_questions").select("id, bank_question_id").eq("period_id", id),
      ]);
      if (period.error) throw new Error(period.error.message);
      if (questions.error) throw new Error(questions.error.message);
      if (!period.data) return null;
      return {
        status: period.data.status,
        questions: questions.data.map((row) => ({ id: row.id, bankQuestionId: row.bank_question_id })),
      };
    },

    async writeQuestionWeights(rows) {
      const db = await deg360();
      for (const [weight, ids] of groupIds(rows)) {
        const { data, error } = await db.from("period_questions").update({ weight }).in("id", ids).select("id");
        if (error) throw new Error(error.message);
        if ((data?.length ?? 0) !== ids.length) throw new Error(`weights: ${data?.length ?? 0} of ${ids.length} rows updated`);
      }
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
