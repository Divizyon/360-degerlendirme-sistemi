// Removing a question from a draft period (US 1.2.7 AC2, AC3).
// Business rules only; the real `deps` are in `actions.ts`.
//
// Only the period's copy (deg360.period_questions) and its own options are
// deleted. The question bank row it may have come from is never touched, so
// the same question can be added to this or another period again (AC2).

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { MESSAGES } from "./messages";

export type RemovableQuestion = { periodStatus: "draft" | "active" | "closed" };

export interface RemoveQuestionDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'period_questions', 'delete'). */
  canRemoveQuestion(): Promise<boolean>;
  /** Null when the question is not in this period or the user cannot read it. */
  getQuestion(periodId: string, questionId: string): Promise<RemovableQuestion | null>;
  /**
   * Other questions of the period may route to this one (T1.2.2: an option's
   * next_question_id or a question's default_next_question_id). Those links
   * are cleared so they do not point to a removed question.
   */
  clearRoutesTo(periodId: string, questionId: string): Promise<void>;
  deleteAllOptions(questionId: string): Promise<void>;
  /** False when no row was deleted (e.g. already removed, or RLS refused). */
  deleteQuestion(questionId: string): Promise<boolean>;
  logError?(error: unknown): void;
}

const idSchema = z.guid();

export async function removeQuestion(
  periodId: unknown,
  questionId: unknown,
  deps: RemoveQuestionDeps,
): Promise<ActionResult> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: MESSAGES.notSignedIn };
    if (!(await deps.canRemoveQuestion())) return { ok: false, message: MESSAGES.forbidden };

    const parsedPeriodId = idSchema.safeParse(periodId);
    if (!parsedPeriodId.success) return { ok: false, message: MESSAGES.periodNotFound };
    const parsedQuestionId = idSchema.safeParse(questionId);
    if (!parsedQuestionId.success) return { ok: false, message: MESSAGES.questionNotFound };
    const id = parsedQuestionId.data;

    // AC3: only a draft period's questions can be removed.
    const question = await deps.getQuestion(parsedPeriodId.data, id);
    if (!question) return { ok: false, message: MESSAGES.questionNotFound };
    if (question.periodStatus !== "draft") return { ok: false, message: MESSAGES.periodNotDraft };

    await deps.clearRoutesTo(parsedPeriodId.data, id);
    await deps.deleteAllOptions(id);
    if (!(await deps.deleteQuestion(id))) return { ok: false, message: MESSAGES.questionNotFound };

    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.removeFailed };
  }
}
