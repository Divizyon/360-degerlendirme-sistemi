"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";

import {
  AUTOSAVE_STATUS_LABELS,
  createAutosaver,
  type Autosaver,
  type AutosaveStatus,
  type SaveAnswer,
} from "./evaluation-autosave";
import { buildAnswersSchema } from "./evaluation-answer-schemas";
import type { EvaluationQuestion, FormAnswers } from "./evaluation-form-types";
import { QuestionField } from "./evaluation-question-field";

type EvaluationFormProps = {
  questions: EvaluationQuestion[];
  /** Saved answers to start from (e.g. when the form is opened again). */
  initialAnswers?: FormAnswers;
  /** Called a short time after an answer changes. The form does not write to the database. */
  onAutosave: SaveAnswer;
  /** Called with valid answers when the form is sent. */
  onSubmit: (answers: FormAnswers) => Promise<void> | void;
};

/** Shows the questions in `position` order and validates them with Zod. */
export function EvaluationForm({ questions, initialAnswers, onAutosave, onSubmit }: EvaluationFormProps) {
  const sortedQuestions = useMemo(
    () => [...questions].sort((a, b) => a.position - b.position),
    [questions],
  );
  const schema = useMemo(() => buildAnswersSchema(sortedQuestions), [sortedQuestions]);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<FormAnswers>({
    resolver: zodResolver(schema),
    defaultValues: initialAnswers ?? {},
  });

  // Keep the latest callback without re-creating the autosaver.
  const onAutosaveRef = useRef(onAutosave);
  useEffect(() => {
    onAutosaveRef.current = onAutosave;
  }, [onAutosave]);

  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>("idle");
  const autosaverRef = useRef<Autosaver | null>(null);
  useEffect(() => {
    const autosaver = createAutosaver({
      save: (questionId, answer) => onAutosaveRef.current(questionId, answer),
      onStatusChange: setAutosaveStatus,
    });
    autosaverRef.current = autosaver;
    return () => {
      autosaver.cancel();
      autosaverRef.current = null;
    };
  }, []);

  async function submit(answers: FormAnswers) {
    await autosaverRef.current?.flush();
    await onSubmit(answers);
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(submit)(event)} className="flex flex-col gap-6">
      <p className="rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
        Formun ilk açılış ve gönderim zamanı kaydedilir.
      </p>

      {sortedQuestions.map((question, index) => (
        <Controller
          key={question.id}
          control={control}
          name={question.id}
          render={({ field, fieldState }) => (
            <QuestionField
              question={question}
              number={index + 1}
              value={field.value}
              onChange={(answer) => {
                field.onChange(answer);
                autosaverRef.current?.change(question.id, answer);
              }}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Gönderiliyor…" : "Gönder"}
        </Button>
        <p
          role="status"
          aria-live="polite"
          className={
            autosaveStatus === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"
          }
        >
          {AUTOSAVE_STATUS_LABELS[autosaveStatus]}
        </p>
      </div>
    </form>
  );
}
