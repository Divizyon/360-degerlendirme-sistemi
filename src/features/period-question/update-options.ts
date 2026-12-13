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

    const options = await applyOptionChanges(id, question, parsed.data.options, deps);
    if (!options) return { ok: false, message: MESSAGES.optionsStale };

    return { ok: true, data: { options } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.optionsSaveFailed };
  }
}

export type OptionChangeDeps = Pick<UpdateOptionsDeps, "deleteOptions" | "saveOptions" | "newId">;

/**
 * Saves a multiple choice question's new option list, matching options by id.
 * Shared by the options editor (US 1.2.1 AC4) and the question edit form
 * (US 1.2.7 AC1). Returns null, and writes nothing, when an id is not one of
 * the question's saved options (the form is stale or was tampered with).
 */
export async function applyOptionChanges(
  questionId: string,
  saved: Pick<QuestionState, "optionIds" | "maxPosition">,
  input: { optionId?: string; label: string }[],
  deps: OptionChangeDeps,
): Promise<SavedOption[] | null> {
  const savedIds = new Set(saved.optionIds);
  if (input.some((option) => option.optionId && !savedIds.has(option.optionId))) return null;

  const options: SavedOption[] = input.map((option) => ({
    id: option.optionId ?? deps.newId(),
    label: option.label,
  }));
  const kept = new Set(options.map((option) => option.id));
  const removed = saved.optionIds.filter((optionId) => !kept.has(optionId));

  // 1. Removed options go first so their positions are free.
  if (removed.length > 0) await deps.deleteOptions(questionId, removed);

  // 2. Park above every position in use (updates kept options, inserts new
  // ones). (period_question_id, position) is unique and checked row by row,
  // so moving straight to 1..n could clash (A takes 2 while B still holds it).
  // Parking above the current maximum never clashes, even after an earlier
  // save stopped half way. If step 3 fails the order is still right and
  // saving again fixes it.
  const rows = (offset: number): OptionSaveRow[] =>
    options.map((option, index) => ({
      id: option.id,
      period_question_id: questionId,
      label: option.label,
      position: offset + index + 1,
    }));
  await deps.saveOptions(rows(saved.maxPosition));

  // 3. Final positions 1..n.
  await deps.saveOptions(rows(0));

  return options;
}
