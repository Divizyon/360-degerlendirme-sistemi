// Editing the options of a multiple choice question (US 1.2.1 AC4).
// Business rules only; the real `deps` are in `actions.ts`.
//
// Options are matched by their id, never by position. Other tasks hang data on
// an option row: its score (T1.2.3) and where it routes to (next_question_id,
// T1.2.2). Renaming or moving an option keeps that data with the option;
// removing an option removes it. Only `label` and `position` are written here.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { MESSAGES } from "./messages";
import { optionsFormSchema, type QuestionType } from "./schemas";

export type QuestionState = {
  questionType: QuestionType | "true_false";
  periodStatus: "draft" | "active" | "closed";
  /** Ids of the options saved now. */
  optionIds: string[];
  /** Highest position used now (0 when there are no options). */
  maxPosition: number;
};

export type OptionSaveRow = {
  id: string;
  period_question_id: string;
  label: string;
  position: number;
};

export type SavedOption = { id: string; label: string };

export interface UpdateOptionsDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'question_options', 'update'). */
  canEditOptions(): Promise<boolean>;
  /** Null when the question does not exist or the user cannot read it. */
  getQuestion(questionId: string): Promise<QuestionState | null>;
  deleteOptions(questionId: string, optionIds: string[]): Promise<void>;
  /** Insert or update by id; writes only the columns in the rows. */
  saveOptions(rows: OptionSaveRow[]): Promise<void>;
  newId(): string;
  logError?(error: unknown): void;
}

const questionIdSchema = z.guid();

export async function updateOptions(
  questionId: unknown,
  input: unknown,
  deps: UpdateOptionsDeps,
): Promise<ActionResult<{ options: SavedOption[] }>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: MESSAGES.notSignedIn };
    if (!(await deps.canEditOptions())) return { ok: false, message: MESSAGES.forbidden };

    const parsedId = questionIdSchema.safeParse(questionId);
    if (!parsedId.success) return { ok: false, message: MESSAGES.questionNotFound };
    const id = parsedId.data;

    const parsed = optionsFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const question = await deps.getQuestion(id);
    if (!question) return { ok: false, message: MESSAGES.questionNotFound };
    if (question.questionType !== "multiple_choice") {
      return { ok: false, message: MESSAGES.notMultipleChoice };
    }
    if (question.periodStatus !== "draft") return { ok: false, message: MESSAGES.periodNotDraft };

    // An id that is not one of this question's options means the form is stale
    // (someone else removed it) or was tampered with.
    const saved = new Set(question.optionIds);
    if (parsed.data.options.some((option) => option.optionId && !saved.has(option.optionId))) {
      return { ok: false, message: MESSAGES.optionsStale };
    }

    const options: SavedOption[] = parsed.data.options.map((option) => ({
      id: option.optionId ?? deps.newId(),
      label: option.label,
    }));
    const kept = new Set(options.map((option) => option.id));
    const removed = question.optionIds.filter((optionId) => !kept.has(optionId));

    // 1. Removed options go first so their positions are free.
    if (removed.length > 0) await deps.deleteOptions(id, removed);

    // 2. Park above every position in use (updates kept options, inserts new
    // ones). (period_question_id, position) is unique and checked row by row,
    // so moving straight to 1..n could clash (A takes 2 while B still holds it).
    // Parking above the current maximum never clashes, even after an earlier
    // save stopped half way. If step 3 fails the order is still right and
    // saving again fixes it.
    const rows = (offset: number) =>
      options.map((option, index) => ({
        id: option.id,
        period_question_id: id,
        label: option.label,
        position: offset + index + 1,
      }));
    await deps.saveOptions(rows(question.maxPosition));

    // 3. Final positions 1..n.
    await deps.saveOptions(rows(0));

    return { ok: true, data: { options } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.optionsSaveFailed };
  }
}
