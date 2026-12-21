// Reads the form choices of the sprint wizard's "Formlar" step (task 044): the
// active question bank (PR #209 review K-1: only what the save copies).
// The user's session client is used, so RLS applies (no admin client).
//
// The choices need only rater_types; the questions of a form (texts, options)
// are read when "Önizle" is clicked (getSprintWizardFormPreview). Every list is
// read page by page (fetchAllPages): PostgREST cuts a request at 1000 rows
// without an error, which would silently drop questions.
import "server-only";

import { connection } from "next/server";

import { parseStoredOptions } from "@/features/question-bank/schemas";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { EvaluationOption, QuestionType } from "./evaluation-form-types";
import { toPeriodAuthorization } from "./period-access";
import type { EvaluationTypeKey } from "./evaluation-types";
import {
  bankQuestionIdsToCopy,
  loadSprintWizardFormOptions,
  SPRINT_WIZARD_FORMS_MESSAGES,
  loadSprintWizardFormPreview,
  noQuestionsBlocker,
  sprintWizardCopyInputSchema,
  typeQuestionIdsToCopy,
  type SprintWizardFormOptions,
  type SprintWizardFormPreviewInput,
  type SprintWizardFormSourceRows,
  type SprintWizardPreviewQuestion,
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

/**
 * Bank question ids to copy into the wizard's new periods (PR #209 review 2): the active
 * bank questions of the selected types (bankQuestionIdsToCopy). Permission first.
 */
export async function getSprintWizardQuestionIdsToCopy(input: unknown): Promise<ActionResult<string[]>> {
  try {
    const supabase = await createClient();
    const auth = toPeriodAuthorization(await requirePermission("periods", "create", { supabase }));
    if (!auth.ok) return { ok: false, message: auth.message };
    const parsed = sprintWizardCopyInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: SPRINT_WIZARD_FORMS_MESSAGES.questionsUnexpected };
    const keys: EvaluationTypeKey[] = parsed.data.types;
    const picked = parsed.data.picked;
    const rows = await fetchAllPages(async (from, to) => {
      const { data, error } = await supabase
        .schema("deg360")
        .from("question_bank")
        .select("id, rater_types")
        .is("archived_at", null)
        .order("created_at")
        .order("id")
        .range(from, to);
      if (error) throw new Error(error.message);
      return data;
    });
    const bank = rows.map((row) => ({ id: row.id, raterTypes: row.rater_types ?? [] }));
    // K-7: a type without questions would make periods that can never start.
    const empty = keys.filter((key) => typeQuestionIdsToCopy(bank, key, picked).length === 0);
    const blocker = noQuestionsBlocker(empty);
    if (blocker) return { ok: false, message: blocker };
    return { ok: true, data: bankQuestionIdsToCopy(bank, keys, picked) };
  } catch (error) {
    console.error("[getSprintWizardQuestionIdsToCopy]", error);
    return { ok: false, message: SPRINT_WIZARD_FORMS_MESSAGES.questionsUnexpected };
  }
}

/** The questions "Önizle" shows for one option (called by the wizard's Server Action). */
export async function getSprintWizardFormPreview(
  input: unknown,
): Promise<ActionResult<SprintWizardPreviewQuestion[]>> {
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return loadSprintWizardFormPreview(input, {
    async authorize() {
      return toPeriodAuthorization(await requirePermission("periods", "create", { supabase: await supabase() }));
    },
    readQuestions: async (parsed, raterTypes) => readPreviewQuestions(await supabase(), parsed, raterTypes),
    logError(error) {
      console.error("[getSprintWizardFormPreview]", error);
    },
  });
}

async function readSources(supabase: SupabaseServerClient): Promise<SprintWizardFormSourceRows> {
  // Only the bank (PR #209 review K-1): earlier sprint forms are no longer offered.
  const bankRows = await fetchAllPages(async (from, to) => {
    const { data, error } = await supabase
      .schema("deg360")
      .from("question_bank")
      .select("rater_types")
      .is("archived_at", null)
      .order("id")
      .range(from, to);
    if (error) throw new Error(error.message);
    return data;
  });
  return { bankQuestions: bankRows.map((row) => ({ raterTypes: row.rater_types })) };
}

type QuestionBase = {
  id: string;
  body: string;
  question_type: QuestionType;
  competency_id: string | null;
  rater_types: string[];
};

async function readPreviewQuestions(
  supabase: SupabaseServerClient,
  input: SprintWizardFormPreviewInput,
  raterTypes: readonly string[],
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

  if (input.source === "period") {
    const rows = await fetchAllPages(async (from, to) => {
      const { data, error } = await supabase
        .schema("deg360")
        .from("period_questions")
        // The FK is named: question_options has two keys to period_questions (next_question_id too).
        .select(
          "id, body, position, question_type, competency_id, rater_types, question_options!question_options_period_question_id_fkey(id, label, position, score, next_question_id, ends_form)",
        )
        .eq("period_id", input.periodId)
        .is("inventory_question_id", null)
        .order("position")
        .order("id")
        .range(from, to);
      if (error) throw new Error(error.message);
      return data;
    });
    return rows.map((row) =>
      toQuestion(row, row.position, [...row.question_options].sort((a, b) => a.position - b.position)),
    );
  }

  if (input.source === "selected") {
    // The picked bank questions, in the order picked; archived ones are left out.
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

  const rows = await fetchAllPages(async (from, to) => {
    const { data, error } = await supabase
      .schema("deg360")
      .from("question_bank")
      .select("id, body, question_type, competency_id, rater_types, options")
      .is("archived_at", null)
      .overlaps("rater_types", [...raterTypes])
      .order("created_at")
      .order("id")
      .range(from, to);
    if (error) throw new Error(error.message);
    return data;
  });
  return rows.map((row, index) => toQuestion(row, index + 1, bankOptions(row.id, row.options)));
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
