// Saving the routing rule of one option (US 1.2.2 AC1, AC2).
// Business rules only; the real `deps` are in `actions.ts`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { ROUTE_PROBLEM_MESSAGES, ROUTING_MESSAGES } from "./messages";
import { checkRoute, type RoutingQuestion } from "./routing-rules";
import { routeFormSchema } from "./schemas";

export type PeriodRouting = {
  status: "draft" | "active" | "closed";
  /** All questions of the period with their options and rules. */
  questions: RoutingQuestion[];
};

export interface SaveRouteDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'question_options', 'update'). */
  canEditRoutes(): Promise<boolean>;
  /** Null when the period does not exist or the user cannot read it. */
  getPeriodRouting(periodId: string): Promise<PeriodRouting | null>;
  /** Writes question_options.next_question_id of one option only. */
  setNextQuestion(questionId: string, optionId: string, targetQuestionId: string | null): Promise<void>;
  logError?(error: unknown): void;
}

const idSchema = z.guid();

export async function saveRoute(
  periodId: unknown,
  questionId: unknown,
  optionId: unknown,
  input: unknown,
  deps: SaveRouteDeps,
): Promise<ActionResult<{ targetQuestionId: string | null }>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: ROUTING_MESSAGES.notSignedIn };
    if (!(await deps.canEditRoutes())) return { ok: false, message: ROUTING_MESSAGES.forbidden };

    const period = idSchema.safeParse(periodId);
    if (!period.success) return { ok: false, message: ROUTING_MESSAGES.periodNotFound };
    const question = idSchema.safeParse(questionId);
    if (!question.success) return { ok: false, message: ROUTING_MESSAGES.questionNotFound };
    const option = idSchema.safeParse(optionId);
    if (!option.success) return { ok: false, message: ROUTING_MESSAGES.optionNotFound };

    const parsed = routeFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: ROUTING_MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const { targetQuestionId } = parsed.data;

    const routing = await deps.getPeriodRouting(period.data);
    if (!routing) return { ok: false, message: ROUTING_MESSAGES.periodNotFound };
    if (routing.status !== "draft") return { ok: false, message: ROUTING_MESSAGES.periodNotDraft };

    const source = routing.questions.find((candidate) => candidate.id === question.data);
    if (!source) return { ok: false, message: ROUTING_MESSAGES.questionNotFound };
    if (!source.options.some((candidate) => candidate.id === option.data)) {
      return { ok: false, message: ROUTING_MESSAGES.optionNotFound };
    }

    // AC2: an invalid rule is not saved. Removing a rule is always allowed.
    if (targetQuestionId !== null) {
      const problem = checkRoute(routing.questions, source, targetQuestionId);
      if (problem) {
        const message = ROUTE_PROBLEM_MESSAGES[problem];
        return { ok: false, message, fieldErrors: { targetQuestionId: [message] } };
      }
    }

    await deps.setNextQuestion(source.id, option.data, targetQuestionId);
    return { ok: true, data: { targetQuestionId } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: ROUTING_MESSAGES.saveFailed };
  }
}
