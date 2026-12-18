"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import {
  saveEvaluationAnswerAction,
  submitEvaluationAction,
} from "@/features/period/evaluation-actions";
import { EvaluationForm } from "@/features/period/evaluation-form";
import {
  EvaluationFormHeader,
  type EvaluationFormHeaderProps,
} from "@/features/period/evaluation-form-header";
import type { EvaluationQuestion, FormAnswers } from "@/features/period/evaluation-form-types";

type EvaluationFormClientProps = {
  assignmentId: string;
  questions: EvaluationQuestion[];
  initialAnswers: FormAnswers;
  readOnly: boolean;
  /** Prototype header (ratee card); counts come from the live form. */
  header: Omit<EvaluationFormHeaderProps, "answered" | "total">;
  /** Anonymity and read-only notes, shown under the header. */
  notices?: ReactNode;
};

/** Client shell wiring EvaluationForm autosave, draft save and submit to Server Actions. */
export function EvaluationFormClient({
  assignmentId,
  questions,
  initialAnswers,
  readOnly,
  header,
  notices,
}: EvaluationFormClientProps) {
  const router = useRouter();

  return (
    <EvaluationForm
      questions={questions}
      initialAnswers={initialAnswers}
      readOnly={readOnly}
      renderSummary={(counts) => (
        <>
          <EvaluationFormHeader {...header} {...counts} />
          {notices}
        </>
      )}
      onDraftSaved={() => router.push("/degerlendirmelerim")}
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
