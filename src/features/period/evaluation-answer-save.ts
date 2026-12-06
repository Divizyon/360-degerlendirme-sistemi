// US 1.5.1 – saving one answer of the evaluation form (autosave).
// Pure business logic: no database or Next.js imports. Everything that needs
// Supabase comes in through `deps`; the real deps are built in
// evaluation-actions.ts. The assignment, period and question checks are the
// same ones loading uses (evaluation-form-data.ts).

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { checkAnswerText } from "@/lib/answer-rules";

import { buildAnswerSchema } from "./evaluation-answer-schemas";
import {
  findRaterAssignment,
  isAssignmentLocked,
  loadRaterQuestions,
  readSignedInUser,
  type EvaluationReadDeps,
} from "./evaluation-form-data";
import type { FormAnswer } from "./evaluation-form-types";

export const EVALUATION_ACTION_MESSAGES = {
  notFound: "Değerlendirme bulunamadı.",
  locked: "Bu değerlendirme artık değiştirilemez.",
  invalid: "Cevabın geçerli değil. Lütfen kontrol et.",
  notSupportedYet: "Bu cevap türü henüz kaydedilemiyor.",
  saveFailed: "Cevabın kaydedilemedi. Lütfen tekrar dene.",
  missingRequired: "Göndermeden önce zorunlu soruların hepsini yanıtla.",
  submitFailed: "Form gönderilemedi. Lütfen tekrar dene.",
} as const;

export type SaveEvaluationAnswerInput = {
  assignmentId: string;
  questionId: string;
  answer: FormAnswer | undefined;
};

/** Arguments of deg360.submit_response, with the nulls it accepts. */
export type SubmitResponseArgs = {
  assignmentId: string;
  questionId: string;
  optionId: string | null;
  text: string | null;
  durationMs: number;
};

export type SaveEvaluationAnswerDeps = Pick<
  EvaluationReadDeps,
  "getCurrentUser" | "fetchAssignment" | "fetchPeriod" | "fetchQuestions" | "fetchOptions"
> & {
  /** deg360.submit_response: saves the answer (adds duration_ms to the stored one). */
  submitResponse: (args: SubmitResponseArgs) => Promise<void>;
  now: () => Date;
  logError: (error: unknown) => void;
};

const inputSchema = z.object({
  assignmentId: z.uuid(),
  questionId: z.uuid(),
  answer: z.unknown(),
});

/** Saves one answer. Expected problems come back as `ok: false` with a Turkish message. */
export async function saveEvaluationAnswer(
  input: unknown,
  deps: SaveEvaluationAnswerDeps,
): Promise<ActionResult> {
  try {
    const signedIn = readSignedInUser(await deps.getCurrentUser());
    if (!signedIn.ok) return signedIn;

    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: EVALUATION_ACTION_MESSAGES.notFound };
    const { assignmentId, questionId, answer } = parsed.data;

    const found = await findRaterAssignment(assignmentId, signedIn.userId, deps);
    if (!found) return { ok: false, message: EVALUATION_ACTION_MESSAGES.notFound };
    if (isAssignmentLocked(found, deps.now())) {
      return { ok: false, message: EVALUATION_ACTION_MESSAGES.locked };
    }

    // The question must be in this period and asked in this relation (AC1).
    const questions = await loadRaterQuestions(found.assignment, deps);
    const question = questions.find((item) => item.id === questionId);
    if (!question) return { ok: false, message: EVALUATION_ACTION_MESSAGES.notFound };

    const checked = buildAnswerSchema(question).safeParse(answer);
    if (!checked.success) {
      return {
        ok: false,
        message: EVALUATION_ACTION_MESSAGES.invalid,
        fieldErrors: { [questionId]: checked.error.issues.map((issue) => issue.message) },
      };
    }

    let optionId: string | null = null;
    let text: string | null = null;
    const value = checked.data;

    if (value?.kind === "option") {
      optionId = value.optionId;
    } else if (value?.kind === "score" || value?.kind === "cannotEvaluate") {
      // TODO(US-1.5.1): Ahmet'in cevabı bekleniyor. submit_response ölçek
      // puanını ve "Değerlendiremiyorum"u nasıl alacak, henüz belli değil.
      return { ok: false, message: EVALUATION_ACTION_MESSAGES.notSupportedYet };
    } else {
      // Open ended. An empty or missing text clears the answer (both null).
      const textResult = checkAnswerText("open_ended", value?.text);
      if (!textResult.ok) {
        return {
          ok: false,
          message: EVALUATION_ACTION_MESSAGES.invalid,
          fieldErrors: { [questionId]: [textResult.message] },
        };
      }
      text = textResult.text;
    }

    await deps.submitResponse({
      assignmentId,
      questionId,
      optionId,
      text,
      // TODO(US-3.1.8): soru süresi ölçme (question-timer) bağlanınca gerçek süre gönderilecek.
      durationMs: 0,
    });
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: EVALUATION_ACTION_MESSAGES.saveFailed };
  }
}
