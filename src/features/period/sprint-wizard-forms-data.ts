// Reads the form choices of the sprint wizard's "Formlar" step (task 044):
// earlier sprint period questions per iteration and the active question bank.
// The user's session client is used, so RLS applies (no admin client).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { toPeriodAuthorization } from "./period-access";
import {
  loadSprintWizardFormOptions,
  type SprintWizardFormOptions,
  type SprintWizardFormSourceRows,
} from "./sprint-wizard-forms";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Form options per evaluation type. The caller sits in <Suspense>. */
export async function getSprintWizardFormOptions(): Promise<ActionResult<SprintWizardFormOptions>> {
  // Per-user data: wait for a real request (cacheComponents).
  await connection();
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return loadSprintWizardFormOptions({
    async authorize() {
      // Same permission as the wizard's lists (create-choice-data.ts).
      return toPeriodAuthorization(await requirePermission("periods", "create", { supabase: await supabase() }));
    },
    readSources: async () => readSources(await supabase()),
    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getSprintWizardFormOptions]", error);
    },
  });
}

async function readSources(supabase: SupabaseServerClient): Promise<SprintWizardFormSourceRows> {
  const [iterationsRes, periodsRes, bankRes] = await Promise.all([
    supabase.schema("ortak").from("iterations").select("id, name").order("starts_on", { ascending: false }),
    supabase
      .schema("deg360")
      .from("periods")
      .select("id, iteration_id, created_at")
      .eq("source", "system")
      .not("iteration_id", "is", null),
    supabase.schema("deg360").from("question_bank").select("rater_types").is("archived_at", null),
  ]);
  if (iterationsRes.error) throw new Error(iterationsRes.error.message);
  if (periodsRes.error) throw new Error(periodsRes.error.message);
  if (bankRes.error) throw new Error(bankRes.error.message);

  const periods = new Map(periodsRes.data.map((row) => [row.id, row]));
  const periodIds = [...periods.keys()];

  let questionRows: { period_id: string; rater_types: string[] }[] = [];
  if (periodIds.length > 0) {
    // Inventory questions are not sprint forms.
    const questionsRes = await supabase
      .schema("deg360")
      .from("period_questions")
      .select("period_id, rater_types")
      .is("inventory_question_id", null)
      .in("period_id", periodIds);
    if (questionsRes.error) throw new Error(questionsRes.error.message);
    questionRows = questionsRes.data;
  }

  return {
    iterations: iterationsRes.data.map((row) => ({ id: row.id, name: row.name })),
    periodQuestions: questionRows.flatMap((row) => {
      const period = periods.get(row.period_id);
      if (!period) return [];
      return [
        {
          periodId: row.period_id,
          iterationId: period.iteration_id,
          periodCreatedAt: period.created_at,
          raterTypes: row.rater_types,
        },
      ];
    }),
    bankQuestions: bankRes.data.map((row) => ({ raterTypes: row.rater_types })),
  };
}
