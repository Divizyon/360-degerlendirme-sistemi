// Data for the period's question page (US 1.2.1 AC6).
// Rules only; the real `deps` are in `data.ts`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { MESSAGES } from "./messages";
import { RELATIONS, type QuestionType, type Relation } from "./schemas";

export type SelectOption = { id: string; name: string };

export type QuestionView = {
  id: string;
  position: number;
  body: string;
  questionType: QuestionType | "true_false";
  /**
   * Pre-fills the edit form (US 1.2.7). Null for a copy of the iteration's inventory set:
   * the database refuses to change it, so the page shows no edit or remove action.
   */
  competencyId: string | null;
  competencyName: string;
  relations: Relation[];
  /** More than one option can be chosen (inventory questions only). */
  allowMultiple: boolean;
  /**
   * nextQuestionId and endsForm: the option's routing rule (US 1.2.2).
   * score: for the start check of the preview (US 1.2.8 AC4); null = no score.
   */
  options: {
    id: string;
    label: string;
    nextQuestionId: string | null;
    endsForm: boolean;
    score: number | null;
  }[];
};

export type PeriodView = {
  id: string;
  title: string | null;
  status: "draft" | "active" | "closed";
};

export type QuestionPageData = {
  period: PeriodView;
  /** True only for a draft period without inventory set questions (questions can be added, edited and removed). */
  canEdit: boolean;
  /** The questions come from the iteration's inventory set; the database keeps them read-only here. */
  fromInventorySet: boolean;
  /**
   * A baseline or end inventory period (CU-z8r3fece71): its questions are defined once for the
   * iteration, so none are added here. Questions added by hand earlier can still be removed.
   */
  isInventory: boolean;
  /** The period's iteration, to open its inventory questions; null when it has none. */
  iterationId: number | null;
  competencies: SelectOption[];
  questions: QuestionView[];
};

export interface LoadQuestionsDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'period_questions', 'read'). */
  canReadQuestions(): Promise<boolean>;
  getPeriod(periodId: string): Promise<unknown>;
  /** Active competencies, as raw rows. */
  listCompetencies(): Promise<unknown>;
  /** Questions of the period with competency and options, as raw rows. */
  listQuestions(periodId: string): Promise<unknown>;
  logError?(error: unknown): void;
}

// Rows are checked with Zod here (they can move to src/types/database.ts in a
// later PR). A row in an unexpected shape is a bug, not a user error.
const periodRowSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  status: z.enum(["draft", "active", "closed"]),
  source: z.string(),
  iteration_id: z.number().nullable(),
});

const competencyRowsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

const questionRowsSchema = z.array(
  z.object({
    id: z.string(),
    position: z.number(),
    body: z.string(),
    question_type: z.enum(["scale", "multiple_choice", "open_ended", "true_false"]),
    competency_id: z.string().nullable(),
    allow_multiple: z.boolean(),
    // Values added to the enum later are skipped rather than breaking the page.
    rater_types: z.array(z.string()),
    competencies: z.object({ name: z.string() }).nullable(),
    question_options: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        position: z.number(),
        next_question_id: z.string().nullable(),
        ends_form: z.boolean(),
        score: z.number().nullable(),
      }),
    ),
  }),
);

const periodIdSchema = z.guid();

export async function loadQuestions(
  periodId: unknown,
  deps: LoadQuestionsDeps,
): Promise<ActionResult<QuestionPageData>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: MESSAGES.notSignedIn };
    if (!(await deps.canReadQuestions())) return { ok: false, message: MESSAGES.forbidden };

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: MESSAGES.periodNotFound };
    const { source, iteration_id: iterationId, ...period } = periodRowSchema.parse(periodRow);

    const [competencyRows, questionRows] = await Promise.all([
      deps.listCompetencies(),
      deps.listQuestions(id.data),
    ]);

    const questions = questionRowsSchema
      .parse(questionRows)
      .toSorted((a, b) => a.position - b.position)
      .map(
        (row): QuestionView => ({
          id: row.id,
          position: row.position,
          body: row.body,
          questionType: row.question_type,
          competencyId: row.competency_id,
          competencyName: row.competencies?.name ?? "—",
          // Shown in the fixed AC2 order, whatever order the database keeps.
          relations: RELATIONS.filter((relation) => row.rater_types.includes(relation)),
          allowMultiple: row.allow_multiple,
          options: row.question_options
            .toSorted((a, b) => a.position - b.position)
            .map((option) => ({
              id: option.id,
              label: option.label,
              nextQuestionId: option.next_question_id,
              endsForm: option.ends_form,
              score: option.score,
            })),
        }),
      );

    const fromInventorySet = questions.some((question) => question.competencyId === null);

    return {
      ok: true,
      data: {
        period,
        canEdit: period.status === "draft" && !fromInventorySet,
        fromInventorySet,
        isInventory: source === "baseline_inventory" || source === "end_inventory",
        iterationId,
        competencies: competencyRowsSchema
          .parse(competencyRows)
          .toSorted((a, b) => a.name.localeCompare(b.name, "tr")),
        questions,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.loadFailed };
  }
}
