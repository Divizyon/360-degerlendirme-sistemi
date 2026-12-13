// Editing a question of a draft period (US 1.2.7 AC1, AC3).
// Business rules only; the real `deps` are in `actions.ts`.
//
// The rules are the add rules (US 1.2.1): the same schema, an active
// competency, and a draft period. Only the period's own copy is changed: the
// question bank row it came from (bank_question_id) is never read or written,
// and bank_question_id itself is not sent, so the link stays as it is.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { optionRows, type NewOptionRow } from "./add-question";
import { MESSAGES } from "./messages";
import { editQuestionFormSchema, type QuestionType, type Relation } from "./schemas";
import { applyOptionChanges, type OptionSaveRow, type QuestionState } from "./update-options";

/** Columns written to deg360.period_questions. Nothing else is touched. */
export type QuestionUpdateRow = {
  body: string;
  competency_id: string;
  question_type: QuestionType;
  rater_types: Relation[];
};

export interface EditQuestionDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'period_questions', 'update'). */
  canEditQuestion(): Promise<boolean>;
  /** Null when the question is not in this period or the user cannot read it. */
  getQuestion(periodId: string, questionId: string): Promise<QuestionState | null>;
  /** True when the competency exists and is active. */
  isActiveCompetency(competencyId: string): Promise<boolean>;
  /** False when no row was updated (e.g. it was removed in between, or RLS refused). */
  updateQuestion(questionId: string, row: QuestionUpdateRow): Promise<boolean>;
  deleteOptions(questionId: string, optionIds: string[]): Promise<void>;
  /** Insert or update by id; writes only the columns in the rows. */
  saveOptions(rows: OptionSaveRow[]): Promise<void>;
  insertOptions(rows: NewOptionRow[]): Promise<void>;
  newId(): string;
  logError?(error: unknown): void;
}

const idSchema = z.guid();

export async function editQuestion(
  periodId: unknown,
  questionId: unknown,
  input: unknown,
  deps: EditQuestionDeps,
): Promise<ActionResult<{ id: string }>> {
  try {
    // 1. Session and permission, before reading input or the database.
    if (!(await deps.getUserId())) return { ok: false, message: MESSAGES.notSignedIn };
    if (!(await deps.canEditQuestion())) return { ok: false, message: MESSAGES.forbidden };

    const parsedPeriodId = idSchema.safeParse(periodId);
    if (!parsedPeriodId.success) return { ok: false, message: MESSAGES.periodNotFound };
    const parsedQuestionId = idSchema.safeParse(questionId);
    if (!parsedQuestionId.success) return { ok: false, message: MESSAGES.questionNotFound };
    const id = parsedQuestionId.data;

    // 2. Same rules as adding (AC1).
    const parsed = editQuestionFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const question = parsed.data;

    // 3. Only a draft period's questions can be edited (AC3).
    const saved = await deps.getQuestion(parsedPeriodId.data, id);
    if (!saved) return { ok: false, message: MESSAGES.questionNotFound };
    if (saved.periodStatus !== "draft") return { ok: false, message: MESSAGES.periodNotDraft };

    if (!(await deps.isActiveCompetency(question.competencyId))) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: { competencyId: [MESSAGES.competencyNotFound] },
      };
    }

    const sameType = saved.questionType === question.questionType;

    // 4. A stale options list is refused before anything is written.
    const savedIds = new Set(saved.optionIds);
    if (
      sameType &&
      question.options.some((option) => option.optionId && !savedIds.has(option.optionId))
    ) {
      return { ok: false, message: MESSAGES.optionsStale };
    }

    // 5. The question row.
    const updated = await deps.updateQuestion(id, {
      body: question.body,
      competency_id: question.competencyId,
      question_type: question.questionType,
      rater_types: question.relations,
    });
    if (!updated) return { ok: false, message: MESSAGES.questionNotFound };

    // 6. Options.
    if (sameType) {
      if (question.questionType === "multiple_choice") {
        // Matched by id: a kept option keeps its score and routing.
        await applyOptionChanges(id, saved, question.options, deps);
      } else if (question.questionType === "scale" && saved.optionIds.length === 0) {
        // Repairs a scale question whose 1–5 rows were lost by an earlier
        // save that stopped half way. Without them answers are not scored.
        await deps.insertOptions(optionRows(id, "scale", []));
      }
    } else {
      // The type changed: the old options mean nothing for the new type.
      if (saved.optionIds.length > 0) await deps.deleteOptions(id, saved.optionIds);
      const rows = optionRows(
        id,
        question.questionType,
        question.options.map((option) => option.label),
      );
      if (rows.length > 0) await deps.insertOptions(rows);
    }

    return { ok: true, data: { id } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.questionSaveFailed };
  }
}
