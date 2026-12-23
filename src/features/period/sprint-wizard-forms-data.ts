// Reads what the sprint wizard's questions need (task 044, Efe 21 Ara): the active
// question bank (ids and relations, with the page) and, for the Kontrol preview, the
// texts and options of the questions a type asks. The user's session client is used,
// so RLS applies (no admin client). Lists are read page by page (fetchAllPages):
// PostgREST cuts a request at 1000 rows without an error, which would drop questions.
import "server-only";

import { connection } from "next/server";

import { parseStoredOptions } from "@/features/question-bank/schemas";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { EvaluationOption, QuestionType } from "./evaluation-form-types";
import { toPeriodAuthorization } from "./period-access";
import {
  loadSprintWizardFormPreview,
  loadSprintWizardQuestionPool,
  toQuestionPool,
  type SprintWizardFormPreviewInput,
  type SprintWizardPreviewQuestion,
  type SprintWizardQuestionPool,
} from "./sprint-wizard-forms";
import { hasMissingScore } from "./sprint-wizard-scores";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Active bank questions (ids and relations), the types' default questions. The caller sits in <Suspense>. */
export async function getSprintWizardQuestionPool(): Promise<ActionResult<SprintWizardQuestionPool>> {
  // Per-user data: wait for a real request (cacheComponents).
  await connection();
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return loadSprintWizardQuestionPool({
    async authorize() {
      // Same permission as the wizard's lists (create-choice-data.ts).
      return toPeriodAuthorization(await requirePermission("periods", "create", { supabase: await supabase() }));
    },
    readPool: async () => readQuestionPool(await supabase()),
    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getSprintWizardQuestionPool]", error);
    },
  });
}

/** The questions the Kontrol preview shows for one type (called by the wizard's Server Action). */
export async function getSprintWizardFormPreview(
  input: unknown,
): Promise<ActionResult<SprintWizardPreviewQuestion[]>> {
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return loadSprintWizardFormPreview(input, {
    async authorize() {
      return toPeriodAuthorization(await requirePermission("periods", "create", { supabase: await supabase() }));
    },
    readQuestions: async (parsed) => readPreviewQuestions(await supabase(), parsed),
    logError(error) {
      console.error("[getSprintWizardFormPreview]", error);
    },
  });
}

/** Active bank questions in the bank's order (created_at, id), as the bank preview lists them, with what the weights need. */
async function readQuestionPool(supabase: SupabaseServerClient): Promise<SprintWizardQuestionPool> {
  const rows = await fetchAllPages(async (from, to) => {
    const { data, error } = await supabase
      .schema("deg360")
      .from("question_bank")
      .select("id, rater_types, question_type, competency_id, body, options")
      .is("archived_at", null)
      .order("created_at")
      .order("id")
      .range(from, to);
    if (error) throw new Error(error.message);
    return data;
  });
  const competenciesRes = await supabase.schema("deg360").from("competencies").select("id, name, is_active");
  if (competenciesRes.error) throw new Error(competenciesRes.error.message);
  const unscored = new Set(rows.filter((row) => hasMissingScore(row.question_type, row.options)).map((row) => row.id));
  return toQuestionPool(rows, competenciesRes.data).map((question) => ({ ...question, missingScore: unscored.has(question.id) }));
}

type QuestionBase = {
  id: string;
  body: string;
  question_type: QuestionType;
  competency_id: string | null;
  rater_types: string[];
};

export async function readPreviewQuestions(
  supabase: SupabaseServerClient,
  input: SprintWizardFormPreviewInput,
): Promise<SprintWizardPreviewQuestion[]> {
  const competenciesRes = await supabase.schema("deg360").from("competencies").select("id, name");
  if (competenciesRes.error) throw new Error(competenciesRes.error.message);
  const competencyNames = new Map(competenciesRes.data.map((row) => [row.id, row.name]));
  const toQuestion = (row: QuestionBase, position: number, options: EvaluationOption[]): SprintWizardPreviewQuestion => ({
    id: row.id,
    body: row.body,
    position,
    question_type: row.question_type,
    competencyName: row.competency_id === null ? null : (competencyNames.get(row.competency_id) ?? null),
    options,
    raterTypes: row.rater_types,
  });

  // The type's bank questions, in the given order; archived ones are left out.
  const picked: (QuestionBase & { options: unknown })[] = [];
  for (let start = 0; start < input.questionIds.length; start += 100) {
    const { data, error } = await supabase
      .schema("deg360")
      .from("question_bank")
      .select("id, body, question_type, competency_id, rater_types, options")
      .is("archived_at", null)
      .in("id", input.questionIds.slice(start, start + 100));
    if (error) throw new Error(error.message);
    picked.push(...data);
  }
  const byId = new Map(picked.map((row) => [row.id, row]));
  return input.questionIds.flatMap((id, index) => {
    const row = byId.get(id);
    return row ? [toQuestion(row, index + 1, bankOptions(row.id, row.options))] : [];
  });
}

/**
 * A bank question's stored options (jsonb, label + score) as form options. They
 * have no row id yet, so the preview gives each a local one; no routing rules.
 * A scale question stores none: the form shows the fixed 1–5 levels itself.
 */
function bankOptions(questionId: string, stored: unknown): EvaluationOption[] {
  return parseStoredOptions(stored).map((option, index) => ({
    id: `${questionId}:${index}`,
    label: option.label,
    position: index + 1,
    score: option.score,
    next_question_id: null,
    ends_form: false,
  }));
}
