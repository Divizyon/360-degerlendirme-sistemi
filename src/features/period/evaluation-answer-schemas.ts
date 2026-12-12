// US 1.5.1 – answer validation for the evaluation form. The same schema runs in
// the browser (form) and later on the server (Server Action). User-facing
// messages are Turkish (ADR-0007).
import { z } from "zod";

import { countCharacters, OPEN_ENDED_MAX_LENGTH } from "@/lib/answer-rules";

import {
  SCALE_MAX,
  SCALE_MIN,
  type EvaluationQuestion,
  type FormAnswer,
  type FormAnswers,
} from "./evaluation-form-types";

export const REQUIRED_MESSAGE = "Bu soruyu yanıtlamalısın.";

/** Shown above the send button while required questions are unanswered (US 4.5.2 AC2). */
export function missingQuestionsMessage(count: number): string {
  const target = count === 1 ? "İşaretli soruyu" : "İşaretli soruları";
  return `${count} zorunlu soru yanıtlanmadı. ${target} yanıtla ya da “Değerlendiremiyorum” seç.`;
}
export const SCALE_MESSAGE = `${SCALE_MIN} ile ${SCALE_MAX} arasında bir tam sayı puan seç.`;
export const OPTION_MESSAGE = "Bu sorudaki seçeneklerden birini seç.";
export const TEXT_MAX_LENGTH = OPEN_ENDED_MAX_LENGTH;
export const TEXT_MAX_MESSAGE = `Yanıtın en fazla ${TEXT_MAX_LENGTH} karakter olabilir. Metni biraz kısalt.`;

const cannotEvaluateAnswer = z.object({ kind: z.literal("cannotEvaluate") });

const scaleAnswer = z.object({
  kind: z.literal("score"),
  value: z.int({ error: SCALE_MESSAGE }).min(SCALE_MIN, SCALE_MESSAGE).max(SCALE_MAX, SCALE_MESSAGE),
});

const textAnswer = z.object({
  kind: z.literal("text"),
  text: z
    .string()
    .trim()
    .refine((value) => countCharacters(value) <= TEXT_MAX_LENGTH, TEXT_MAX_MESSAGE),
});

function optionAnswer(question: EvaluationQuestion) {
  const ids = new Set(question.options.map((option) => option.id));
  return z.object({
    kind: z.literal("option"),
    optionId: z.string().refine((id) => ids.has(id), OPTION_MESSAGE),
  });
}

/** Schema for one question's answer. */
export function buildAnswerSchema(question: EvaluationQuestion): z.ZodType<FormAnswer | undefined> {
  switch (question.question_type) {
    case "scale":
      return z.discriminatedUnion("kind", [scaleAnswer, cannotEvaluateAnswer], {
        error: REQUIRED_MESSAGE,
      });
    case "multiple_choice":
    case "true_false":
      return z.discriminatedUnion("kind", [optionAnswer(question), cannotEvaluateAnswer], {
        error: REQUIRED_MESSAGE,
      });
    case "open_ended":
      return textAnswer.optional();
  }
}

/**
 * Builds the answers schema for a list of questions: one key per question id.
 * Scored questions are required ("Değerlendiremiyorum" counts as an answer);
 * open ended questions are optional.
 */
export function buildAnswersSchema(
  questions: EvaluationQuestion[],
): z.ZodType<FormAnswers, FormAnswers> {
  const shape: Record<string, z.ZodType<FormAnswer | undefined>> = {};
  for (const question of questions) {
    shape[question.id] = buildAnswerSchema(question);
  }
  return z.object(shape) as unknown as z.ZodType<FormAnswers, FormAnswers>;
}
