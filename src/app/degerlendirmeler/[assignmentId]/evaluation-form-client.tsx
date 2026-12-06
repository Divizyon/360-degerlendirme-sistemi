"use client";

import { EvaluationForm } from "@/features/period/evaluation-form";
import type { EvaluationQuestion, FormAnswers } from "@/features/period/evaluation-form-types";

type EvaluationFormClientProps = {
  questions: EvaluationQuestion[];
  initialAnswers: FormAnswers;
  readOnly: boolean;
};

/** Client shell around EvaluationForm until Server Actions are wired up. */
export function EvaluationFormClient({
  questions,
  initialAnswers,
  readOnly,
}: EvaluationFormClientProps) {
  return (
    <EvaluationForm
      questions={questions}
      initialAnswers={initialAnswers}
      readOnly={readOnly}
      // TODO(US-1.5.1): Server Action gelince
      onAutosave={() => {
        throw new Error("Evaluation autosave action is not connected yet.");
      }}
      // TODO(US-1.5.1): Server Action gelince
      onSubmit={() => {
        throw new Error("Evaluation submit action is not connected yet.");
      }}
    />
  );
}
