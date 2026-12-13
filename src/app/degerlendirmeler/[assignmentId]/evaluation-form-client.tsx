"use client";

import { useRouter } from "next/navigation";

import {
  saveEvaluationAnswerAction,
  submitEvaluationAction,
} from "@/features/period/evaluation-actions";
import { EvaluationForm } from "@/features/period/evaluation-form";
import type { EvaluationQuestion, FormAnswers } from "@/features/period/evaluation-form-types";

type EvaluationFormClientProps = {
  assignmentId: string;
  questions: EvaluationQuestion[];
  initialAnswers: FormAnswers;
  readOnly: boolean;
};

/** Client shell wiring EvaluationForm autosave and submit to Server Actions. */
export function EvaluationFormClient({
  assignmentId,
  questions,
  initialAnswers,
  readOnly,
}: EvaluationFormClientProps) {
  const router = useRouter();

  return (
    <EvaluationForm
      questions={questions}
      initialAnswers={initialAnswers}
      readOnly={readOnly}
      onAutosave={async (questionId, answer, durationMs) => {
        const result = await saveEvaluationAnswerAction({
          assignmentId,
          questionId,
          answer,
          durationMs,
        });
        if (!result.ok) {
          throw new Error(result.message);
        }
      }}
      onSubmit={async () => {
        const result = await submitEvaluationAction({ assignmentId });
        if (result.ok) {
          router.refresh();
        }
        return result;
      }}
    />
  );
}
