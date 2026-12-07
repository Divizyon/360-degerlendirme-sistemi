"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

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
import { EvaluationSubmitDialog } from "./evaluation-submit-dialog";
import { EvaluationSubmitted } from "./evaluation-submitted";

type EvaluationFormProps = {
  questions: EvaluationQuestion[];
  /** Saved answers to start from (e.g. when the form is opened again). */
  initialAnswers?: FormAnswers;
  /** Called a short time after an answer changes. The form does not write to the database. */
  onAutosave: SaveAnswer;
  /** Called with valid answers when the form is sent. */
  onSubmit: (answers: FormAnswers) => Promise<ActionResult | void> | ActionResult | void;
  /** When true, fields cannot be edited and submit/autosave are disabled. */
  readOnly?: boolean;
};

/** Shows the questions in `position` order and validates them with Zod. */
export function EvaluationForm({
  questions,
  initialAnswers,
  onAutosave,
  onSubmit,
  readOnly = false,
}: EvaluationFormProps) {
  const sortedQuestions = useMemo(
    () => [...questions].sort((a, b) => a.position - b.position),
    [questions],
  );
  const schema = useMemo(() => buildAnswersSchema(sortedQuestions), [sortedQuestions]);

  const {
    control,
    handleSubmit,
    setError,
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
    if (readOnly) return;
    const autosaver = createAutosaver({
      save: (questionId, answer) => onAutosaveRef.current(questionId, answer),
      onStatusChange: setAutosaveStatus,
    });
    autosaverRef.current = autosaver;
    return () => {
      autosaver.cancel();
      autosaverRef.current = null;
    };
  }, [readOnly]);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAnswers, setPendingAnswers] = useState<FormAnswers | null>(null);
  const [isConfirmSubmitting, setIsConfirmSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  function openConfirmDialog(answers: FormAnswers) {
    if (readOnly) return;
    setSubmitError(null);
    setPendingAnswers(answers);
    setConfirmOpen(true);
  }

  async function confirmSubmit() {
    if (readOnly || !pendingAnswers || isConfirmSubmitting) return;
    setIsConfirmSubmitting(true);
    setSubmitError(null);
    try {
      await autosaverRef.current?.flush();
      if (autosaverRef.current?.getStatus() === "error") {
        setConfirmOpen(false);
        setSubmitError("Bazı cevapların kaydedilemedi. Göndermeden önce tekrar dene.");
        return;
      }
      const result = await onSubmit(pendingAnswers);
      if (result && !result.ok) {
        setConfirmOpen(false);
        setSubmitError(result.message);
        if (result.fieldErrors) {
          for (const [questionId, messages] of Object.entries(result.fieldErrors)) {
            const message = messages[0];
            if (message) {
              setError(questionId, { message });
            }
          }
        }
        return;
      }
      setConfirmOpen(false);
      setSubmitted(true);
    } catch {
      setConfirmOpen(false);
      setSubmitError("Form gönderilemedi. Lütfen tekrar dene.");
    } finally {
      setIsConfirmSubmitting(false);
    }
  }

  if (submitted) {
    return <EvaluationSubmitted />;
  }

  const submitting = isSubmitting || isConfirmSubmitting;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        if (readOnly) {
          event.preventDefault();
          return;
        }
        void handleSubmit(openConfirmDialog)(event);
      }}
      className="flex flex-col gap-6"
    >
      {!readOnly && (
        <p className="rounded-sm border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          Formun ilk açılış ve gönderim zamanı kaydedilir.
        </p>
      )}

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
                if (readOnly) return;
                field.onChange(answer);
                autosaverRef.current?.change(question.id, answer);
              }}
              onBlur={field.onBlur}
              error={readOnly ? undefined : fieldState.error?.message}
              readOnly={readOnly}
            />
          )}
        />
      ))}

      {submitError && (
        <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </p>
      )}

      {!readOnly && (
        <>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p
              role="status"
              aria-live="polite"
              className={
                autosaveStatus === "error"
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {AUTOSAVE_STATUS_LABELS[autosaveStatus]}
            </p>
            <Button
              type="submit"
              disabled={submitting}
              aria-disabled={submitting || undefined}
              className="h-11 rounded-sm px-5 font-semibold"
            >
              {submitting ? "Gönderiliyor…" : "Gönder"}
            </Button>
          </div>
          <EvaluationSubmitDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            onConfirm={() => void confirmSubmit()}
            isSubmitting={submitting}
          />
        </>
      )}
    </form>
  );
}
