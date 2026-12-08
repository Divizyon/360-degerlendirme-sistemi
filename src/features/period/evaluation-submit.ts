// US 1.5.1 – sending the evaluation form.
// Pure business logic: no database or Next.js imports. Everything that needs
// Supabase comes in through `deps`; the real deps are built in
// evaluation-actions.ts. Required questions are checked here on the server,
// against the answers already saved, not against what the browser says.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { EVALUATION_ACTION_MESSAGES } from "./evaluation-answer-save";
import { buildAnswersSchema } from "./evaluation-answer-schemas";
import {
  buildInitialAnswers,
  findRaterAssignment,
  isAssignmentLocked,
  loadRaterQuestions,
  readSignedInUser,
  type EvaluationReadDeps,
} from "./evaluation-form-data";

export type SubmitEvaluationInput = { assignmentId: string };

export type SubmitEvaluationDeps = EvaluationReadDeps & {
  /** deg360.submit_assignment: marks the assignment as sent. */
  submitAssignment: (assignmentId: string) => Promise<void>;
  now: () => Date;
  logError: (error: unknown) => void;
};

const inputSchema = z.object({ assignmentId: z.uuid() });

/** Sends the form if every required question has a saved answer. */
export async function submitEvaluation(
  input: unknown,
  deps: SubmitEvaluationDeps,
): Promise<ActionResult> {
  try {
    const signedIn = readSignedInUser(await deps.getCurrentUser());
    if (!signedIn.ok) return signedIn;

    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: EVALUATION_ACTION_MESSAGES.notFound };
    const { assignmentId } = parsed.data;

    const found = await findRaterAssignment(assignmentId, signedIn.userId, deps);
    if (!found) return { ok: false, message: EVALUATION_ACTION_MESSAGES.notFound };
    if (isAssignmentLocked(found, deps.now())) {
      return { ok: false, message: EVALUATION_ACTION_MESSAGES.locked };
    }

    const [questions, responses] = await Promise.all([
      loadRaterQuestions(found.assignment, deps),
      deps.fetchResponses(assignmentId),
    ]);
    const savedAnswers = buildInitialAnswers(questions, responses);

    const checked = buildAnswersSchema(questions).safeParse(savedAnswers);
    if (!checked.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of checked.error.issues) {
        const questionId = String(issue.path[0] ?? "");
        if (questionId === "") continue;
        (fieldErrors[questionId] ??= []).push(issue.message);
      }
      return { ok: false, message: EVALUATION_ACTION_MESSAGES.missingRequired, fieldErrors };
    }

    await deps.submitAssignment(assignmentId);
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: EVALUATION_ACTION_MESSAGES.submitFailed };
  }
}
