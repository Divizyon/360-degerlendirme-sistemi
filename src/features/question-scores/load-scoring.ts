// Data for the scoring page of a period (US 1.2.3, T1.2.3-01).
// Rules only; the real `deps` are in data.ts.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { checkScoresComplete, checkScoringEditable } from "./rules";
import { isScoredQuestionType, type ScoredQuestionType } from "./schemas";
import { SCORING_MESSAGES } from "./save-scoring";

export type ScoringQuestionView = {
  id: string;
  position: number;
  body: string;
  questionType: ScoredQuestionType;
  weight: number;
  options: { optionId: string; label: string; score: number | null }[];
};

export type ScoringPageData = {
  period: { id: string; title: string | null };
  /** Only in a draft period and with permission to edit (AC5, AC6). */
  editable: boolean;
  /** Scale and multiple choice questions, in question order. */
  questions: ScoringQuestionView[];
  /** Questions with missing scores: the period cannot start until they are filled in (AC2). */
  missingQuestionIds: string[];
  /** Open ended questions are listed only as a count: they are never scored (AC3). */
  openEndedCount: number;
};

export interface LoadScoringDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'period_questions', 'read'). */
  canReadQuestions(): Promise<boolean>;
  /** Update permission on both period_questions and question_options. */
  canEditScoring(): Promise<boolean>;
  getPeriod(periodId: string): Promise<unknown>;
  /** Questions of the period with weight and options (with score), as raw rows. */
  listQuestions(periodId: string): Promise<unknown>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();
const periodRowSchema = z.object({ id: z.string(), title: z.string().nullable(), status: z.string() });
const questionRowsSchema = z.array(
  z.object({
    id: z.string(),
    position: z.number(),
    body: z.string(),
    question_type: z.enum(["scale", "multiple_choice", "open_ended", "true_false"]),
    weight: z.coerce.number(),
    question_options: z.array(
      z.object({ id: z.string(), label: z.string(), position: z.number(), score: z.number().nullable() }),
    ),
  }),
);

export async function loadScoring(
  periodId: unknown,
  deps: LoadScoringDeps,
): Promise<ActionResult<ScoringPageData>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: SCORING_MESSAGES.notSignedIn };
    if (!(await deps.canReadQuestions())) return { ok: false, message: SCORING_MESSAGES.forbidden };

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: SCORING_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: SCORING_MESSAGES.periodNotFound };
    const period = periodRowSchema.parse(periodRow);

    const [canEdit, questionRows] = await Promise.all([deps.canEditScoring(), deps.listQuestions(id.data)]);
    const rows = questionRowsSchema.parse(questionRows).toSorted((a, b) => a.position - b.position);

    const questions: ScoringQuestionView[] = [];
    for (const row of rows) {
      // Open ended questions have no score (AC3); true_false is not offered yet.
      if (row.question_type === "true_false" || !isScoredQuestionType(row.question_type)) continue;
      questions.push({
        id: row.id,
        position: row.position,
        body: row.body,
        questionType: row.question_type,
        weight: row.weight,
        options: row.question_options
          .toSorted((a, b) => a.position - b.position)
          .map((option) => ({ optionId: option.id, label: option.label, score: option.score })),
      });
    }

    const complete = checkScoresComplete(
      questions.map((question) => ({
        id: question.id,
        questionType: question.questionType,
        options: question.options,
      })),
    );

    return {
      ok: true,
      data: {
        period: { id: period.id, title: period.title },
        editable: canEdit && checkScoringEditable(period.status).ok,
        questions,
        missingQuestionIds: complete.ok ? [] : complete.questionIds,
        openEndedCount: rows.filter((row) => row.question_type === "open_ended").length,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SCORING_MESSAGES.loadFailed };
  }
}
