"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, CircleX, Send } from "lucide-react";
import {
  Controller,
  useForm,
  useWatch,
  type FieldErrors,
  type Resolver,
} from "react-hook-form";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import type { FormReturn } from "@/features/evaluation/form-return";
import type { ActionResult } from "@/lib/action-result";

import {
  AUTOSAVE_STATUS_LABELS,
  createAutosaver,
  type Autosaver,
  type AutosaveStatus,
} from "./evaluation-autosave";
import {
  EVALUATION_ACTION_MESSAGES,
  MAX_SAVE_DURATION_MS,
} from "./evaluation-answer-save";
import {
  buildAnswersSchema,
  missingQuestionsMessage,
} from "./evaluation-answer-schemas";
import { evaluationFormPath, shownAnswers } from "./evaluation-form-path";
import type {
  EvaluationQuestion,
  FormAnswer,
  FormAnswers,
} from "./evaluation-form-types";
import { missingQuestionIds } from "./evaluation-missing-questions";
import {
  isPeriodClosedFailure,
  PERIOD_CLOSED_MESSAGE,
} from "./evaluation-period-closed";
import { QuestionField } from "./evaluation-question-field";
import { EvaluationSubmitDialog } from "./evaluation-submit-dialog";
import { EvaluationSubmitted } from "./evaluation-submitted";
import type { SubmitEvaluationOutcome } from "./next-evaluation";
import { createQuestionTimer, type QuestionTimer } from "./question-timer";

/** Saves one answer with the time spent on the question since its last save (US 3.1.8). */
export type SaveAnswerWithDuration = (
  questionId: string,
  answer: FormAnswer | undefined,
  durationMs: number,
) => Promise<void> | void;

type EvaluationFormProps = {
  questions: EvaluationQuestion[];
  /** Saved answers to start from (e.g. when the form is opened again). */
  initialAnswers?: FormAnswers;
  /**
   * Called a short time after an answer changes, with the time spent on that
   * question since its last save. The form does not write to the database.
   */
  onAutosave: SaveAnswerWithDuration;
  /** Called with valid answers when the form is sent. */
  onSubmit: (
    answers: FormAnswers,
  ) =>
    | Promise<ActionResult<SubmitEvaluationOutcome> | ActionResult | void>
    | ActionResult<SubmitEvaluationOutcome>
    | ActionResult
    | void;
  /** When true, fields cannot be edited and submit/autosave are disabled. */
  readOnly?: boolean;
  /** Top of the form (prototype: ratee card with "Yanıtlanan x/n"); gets the live counts. */
  renderSummary?: (counts: { answered: number; total: number }) => ReactNode;
  /**
   * "Taslak olarak kaydet" (prototype): waiting answers are saved with the same
   * autosave, then this is called (e.g. go back to the task list). No button when absent.
   */
  onDraftSaved?: () => void;
  /** The list the form was opened from, for the "Gönderildi" screen; the task list when absent. */
  back?: FormReturn;
  /**
   * Preview of the form for the program team (sprint wizard, Efe 21 Ara): answers
   * can be clicked, but nothing is saved or sent. No autosave, no timer, no draft
   * button, "Gönder" is disabled and the bar says so. onAutosave / onSubmit are never called.
   */
  preview?: boolean;
  /**
   * Extra controls at the top of each question box (sprint wizard Kontrol step, Efe 21 Ara:
   * move, take out and weight a question in the preview). Nothing extra when absent.
   */
  renderQuestionTools?: (question: EvaluationQuestion) => ReactNode;
};

/** Text in the bottom bar of a preview, in place of the autosave status. */
export const PREVIEW_NOT_SENT_LABEL = "Önizleme — gönderilmez";

/** Id of the box around one question; the target when moving to a missing question. */
function questionBlockId(questionId: string): string {
  return `question-block-${questionId}`;
}

/**
 * The element to focus for a question: its first control (scale button, radio
 * or text area), so a screen reader reads the question and its error. Falls
 * back to the box around the question.
 */
function questionFocusTarget(questionId: string): HTMLElement | null {
  const block = document.getElementById(questionBlockId(questionId));
  if (!block) return null;
  const control = block.querySelector<HTMLElement>(
    'button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea, [tabindex="0"]',
  );
  return control ?? block;
}

/** Scrolls the question into view; no animation if the user asked for less motion. */
function scrollToQuestion(questionId: string) {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  document.getElementById(questionBlockId(questionId))?.scrollIntoView({
    behavior: reduceMotion ? "auto" : "smooth",
    block: "start",
  });
}

/** Scrolls to the question and focuses it (US 4.5.2 AC2). */
function moveToQuestion(questionId: string) {
  scrollToQuestion(questionId);
  questionFocusTarget(questionId)?.focus({ preventScroll: true });
}

/**
 * Shows the questions in `position` order and validates them with Zod.
 * Answer-based routing (US 1.2.2) decides which questions are shown: a skipped
 * question is hidden, not required and not sent. Its answer stays in the form,
 * so changing the routing answer back brings it back (US 4.3.1).
 */
export function EvaluationForm({
  questions,
  initialAnswers,
  onAutosave,
  onSubmit,
  readOnly = false,
  renderSummary,
  onDraftSaved,
  back,
  preview = false,
  renderQuestionTools,
}: EvaluationFormProps) {
  const sortedQuestions = useMemo(
    () => [...questions].sort((a, b) => a.position - b.position),
    [questions],
  );
  // Only the questions shown for the current answers are validated (AC3).
  const resolver = useCallback<Resolver<FormAnswers>>(
    (values, context, options) => {
      const { shown } = evaluationFormPath(sortedQuestions, values);
      return zodResolver(buildAnswersSchema(shown))(
        shownAnswers(sortedQuestions, values),
        context,
        options,
      );
    },
    [sortedQuestions],
  );

  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, errors },
  } = useForm<FormAnswers>({
    resolver,
    defaultValues: initialAnswers ?? {},
  });

  // The path is worked out again on every answer change (AC4).
  const answers = useWatch({ control });
  const shownQuestions = useMemo(
    () => evaluationFormPath(sortedQuestions, answers as FormAnswers).shown,
    [sortedQuestions, answers],
  );

  // Keep the latest callback without re-creating the autosaver.
  const onAutosaveRef = useRef(onAutosave);
  useEffect(() => {
    onAutosaveRef.current = onAutosave;
  }, [onAutosave]);

  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>("idle");
  const autosaverRef = useRef<Autosaver | null>(null);
  // US 1.4.4 AC1: the server said the period ended while the form was open.
  // From then on nothing can be changed or sent; "Dönem kapandı." is shown.
  const [periodClosed, setPeriodClosed] = useState(false);
  const periodClosedRef = useRef(false);
  // Time spent per question (US 3.1.8). A question counts while it is the
  // active one (focused or clicked) and the tab is visible.
  const timerRef = useRef<QuestionTimer | null>(null);
  useEffect(() => {
    // Preview: no autosaver and no timer, so an answer change saves nothing.
    if (readOnly || preview) return;
    const timer = createQuestionTimer();
    timerRef.current = timer;

    const autosaver = createAutosaver({
      async save(questionId, answer) {
        // The server refuses more than 24 hours per save. Send at most that;
        // the rest is dropped, otherwise this question could never be saved.
        const durationMs = Math.min(
          timer.takeElapsed(questionId),
          MAX_SAVE_DURATION_MS,
        );
        try {
          await onAutosaveRef.current(questionId, answer, durationMs);
        } catch (error) {
          // Not saved: keep the time for the next save of this question.
          timer.giveBack(questionId, durationMs);
          if (isPeriodClosedFailure(error)) {
            periodClosedRef.current = true;
            setPeriodClosed(true);
          }
          throw error;
        }
      },
      onStatusChange: setAutosaveStatus,
    });
    autosaverRef.current = autosaver;

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") timer.pause();
      else timer.resume();
    }
    if (document.visibilityState === "hidden") timer.pause();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      autosaver.cancel();
      autosaverRef.current = null;
      timerRef.current = null;
    };
  }, [readOnly, preview]);

  /** Starts counting again after a failed submit, if the tab is visible. */
  function resumeTimerAfterFailedSubmit() {
    if (document.visibilityState === "visible") timerRef.current?.resume();
  }

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAnswers, setPendingAnswers] = useState<FormAnswers | null>(
    null,
  );
  const [isConfirmSubmitting, setIsConfirmSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Next waiting evaluation and how many are left, returned by the send; null goes back to the task list.
  const [outcome, setOutcome] = useState<SubmitEvaluationOutcome | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // After the server refuses the send for missing answers, the dialog gives
  // focus to this question when it closes instead of the send button.
  const focusAfterDialogRef = useRef<string | null>(null);
  /** The sticky Kaydet / Gönder bar; a focused field under it is scrolled clear (onFocus below). */
  const actionBarRef = useRef<HTMLDivElement>(null);

  function openConfirmDialog(answers: FormAnswers) {
    if (readOnly || preview) return;
    setSubmitError(null);
    // Answers of skipped questions are not sent (AC4).
    setPendingAnswers(shownAnswers(sortedQuestions, answers));
    setConfirmOpen(true);
  }

  /** The browser check found errors: go to the first missing question (AC2). */
  function showFirstMissing(formErrors: FieldErrors<FormAnswers>) {
    const [firstId] = missingQuestionIds(
      shownQuestions,
      (id) => formErrors[id]?.message,
    );
    if (firstId) moveToQuestion(firstId);
  }

  async function confirmSubmit() {
    if (readOnly || !pendingAnswers || isConfirmSubmitting) return;
    setIsConfirmSubmitting(true);
    setSubmitError(null);
    focusAfterDialogRef.current = null;
    // Sending the form ends the time of the active question (AC2); flush then
    // sends the time gathered with the waiting answers.
    timerRef.current?.pause();
    try {
      await autosaverRef.current?.flush();
      if (autosaverRef.current?.getStatus() === "error") {
        resumeTimerAfterFailedSubmit();
        setConfirmOpen(false);
        setSubmitError(
          periodClosedRef.current
            ? PERIOD_CLOSED_MESSAGE
            : "Bazı cevapların kaydedilemedi. Göndermeden önce tekrar dene.",
        );
        return;
      }
      const result = await onSubmit(pendingAnswers);
      if (result && !result.ok) {
        resumeTimerAfterFailedSubmit();
        setConfirmOpen(false);
        if (result.message === PERIOD_CLOSED_MESSAGE) {
          periodClosedRef.current = true;
          setPeriodClosed(true);
        }
        setSubmitError(result.message);
        if (result.fieldErrors) {
          for (const [questionId, messages] of Object.entries(
            result.fieldErrors,
          )) {
            const message = messages[0];
            if (message) {
              setError(questionId, { message });
            }
          }
          const fieldErrors = result.fieldErrors;
          const [firstId] = missingQuestionIds(
            shownQuestions,
            (id) => fieldErrors[id]?.[0],
          );
          // The dialog is closing: it focuses this question (finalFocus below).
          focusAfterDialogRef.current = firstId ?? null;
          if (firstId) scrollToQuestion(firstId);
        }
        return;
      }
      setConfirmOpen(false);
      setOutcome(result?.data ?? null);
      setSubmitted(true);
    } catch {
      resumeTimerAfterFailedSubmit();
      setConfirmOpen(false);
      setSubmitError("Form gönderilemedi. Lütfen tekrar dene.");
    } finally {
      setIsConfirmSubmitting(false);
    }
  }

  const [isSavingDraft, setIsSavingDraft] = useState(false);

  /** "Taslak olarak kaydet": sends waiting answers now; on success hands over to the page. */
  async function saveDraft() {
    if (readOnly || periodClosedRef.current || isSavingDraft) return;
    setIsSavingDraft(true);
    setSubmitError(null);
    try {
      await autosaverRef.current?.flush();
      if (autosaverRef.current?.getStatus() === "error") {
        setSubmitError(
          periodClosedRef.current
            ? PERIOD_CLOSED_MESSAGE
            : "Bazı cevapların kaydedilemedi. Lütfen tekrar dene.",
        );
        return;
      }
      onDraftSaved?.();
    } catch {
      setSubmitError("Taslak kaydedilemedi. Lütfen tekrar dene.");
    } finally {
      setIsSavingDraft(false);
    }
  }

  if (submitted) {
    return (
      <EvaluationSubmitted
        nextAssignmentId={outcome?.nextAssignmentId ?? null}
        remainingCount={outcome?.remainingCount ?? null}
        back={back}
      />
    );
  }

  const submitting = isSubmitting || isConfirmSubmitting;
  // Answers can no longer be changed: read-only from the start, or the period ended while open.
  const locked = readOnly || periodClosed;
  // Missing required questions right now: counted again on every change, so
  // the number drops as they are answered and the message goes at zero (AC2, AC3).
  const missingCount = locked
    ? 0
    : missingQuestionIds(shownQuestions, (id) => errors[id]?.message).length;
  // The server's general "answer all required questions" message is replaced
  // by the count, and is not left behind once everything is answered.
  // Yanıtlanan soru sayısı: gösterilen sorulardan cevabı olanlar (devam durumu sayacı).
  const answeredCount = shownQuestions.filter(
    (q) => (answers as FormAnswers)?.[q.id] !== undefined,
  ).length;
  const errorMessage = periodClosed
    ? PERIOD_CLOSED_MESSAGE
    : missingCount > 0
      ? missingQuestionsMessage(missingCount)
      : submitError === EVALUATION_ACTION_MESSAGES.missingRequired
        ? null
        : submitError;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        if (locked || preview) {
          event.preventDefault();
          return;
        }
        void handleSubmit(openConfirmDialog, showFirstMissing)(event);
      }}
      // Efe (23 Ara, form görünümü): a field reached with Tab must not sit under the sticky Kaydet / Gönder
      // bar (and, on a phone, the bottom menu). The browser does not scroll an element it counts as on
      // screen, so a covered one is scrolled here; the scroll margin keeps it clear of both bars.
      onFocus={(event) => {
        const bar = actionBarRef.current;
        if (!bar || bar.contains(event.target)) return;
        if (event.target.getBoundingClientRect().bottom > bar.getBoundingClientRect().top) {
          event.target.scrollIntoView({ block: "nearest" });
        }
      }}
      className="flex flex-col gap-6 [&_*]:scroll-mb-28 max-sm:[&_*]:scroll-mb-44"
    >
      {renderSummary?.({ answered: answeredCount, total: shownQuestions.length })}

      {!readOnly && !preview && (
        <p className="rounded-sm border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          Formun ilk açılış ve gönderim zamanı kaydedilir.
        </p>
      )}

      {shownQuestions.map((question, index) => (
        // Focus or click anywhere in the question makes it the active one
        // for the timer (AC1). Capture, so QuestionField needs no change.
        // id and tabIndex: the target when moving to a missing question (US 4.5.2 AC2).
        <div
          key={question.id}
          id={questionBlockId(question.id)}
          tabIndex={-1}
          className="scroll-mt-6 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-[18px] shadow-[var(--shadow-card)] outline-none"
          onFocusCapture={() => timerRef.current?.activate(question.id)}
          onPointerDownCapture={() => timerRef.current?.activate(question.id)}
        >
          {renderQuestionTools?.(question)}
          <Controller
            control={control}
            name={question.id}
            render={({ field, fieldState }) => (
              <QuestionField
                question={question}
                number={index + 1}
                value={field.value}
                onChange={(answer) => {
                  if (locked) return;
                  field.onChange(answer);
                  autosaverRef.current?.change(question.id, answer);
                }}
                onBlur={field.onBlur}
                error={locked ? undefined : fieldState.error?.message}
                readOnly={locked}
              />
            )}
          />
        </div>
      ))}

      {errorMessage && (
        <StatusMessage variant="error">{errorMessage}</StatusMessage>
      )}

      {!readOnly && (
        <>
          {/* Efe (23 Ara, form görünümü): on a phone the bar stays above the fixed bottom menu (4.5rem) instead of
              under it, and the two buttons share the row. */}
          <div ref={actionBarRef} className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-default)] bg-[var(--bg-page)] px-1 py-3 group-has-[[data-mobile-bottom-nav=true]]/shell:max-sm:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-sm:[&>button]:flex-1 max-sm:[&>span:empty]:hidden">
            {/* With a summary card the count is shown at the top (prototype); the bar keeps the space. */}
            {renderSummary ? (
              <span className="mr-auto" />
            ) : (
              <p className="mr-auto text-sm text-[var(--text-secondary)] tabular-nums">
                Yanıtlanan:{" "}
                <b className="text-[var(--text-primary)]">
                  {answeredCount}/{shownQuestions.length}
                </b>
              </p>
            )}
            {preview ? (
              <p className="text-sm text-[var(--text-secondary)]">{PREVIEW_NOT_SENT_LABEL}</p>
            ) : (
            /* Duyuru bölgesi sabit kalır ki durum değişince ekran okuyucu okusun (§8). */
            <p
              role="status"
              aria-live="polite"
              className={
                autosaveStatus === "error"
                  ? "flex items-center gap-1.5 text-sm text-[var(--status-error-fg)] max-sm:basis-full max-sm:empty:hidden"
                  : autosaveStatus === "saved"
                    ? "flex items-center gap-1.5 text-sm text-[var(--status-success-fg)] max-sm:basis-full max-sm:empty:hidden"
                    : "flex items-center gap-1.5 text-sm text-[var(--text-secondary)] max-sm:basis-full max-sm:empty:hidden"
              }
            >
              {!periodClosed && autosaveStatus === "error" && (
                <CircleX className="size-4 shrink-0" aria-hidden="true" />
              )}
              {!periodClosed && autosaveStatus === "saved" && (
                <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
              )}
              {periodClosed ? "" : AUTOSAVE_STATUS_LABELS[autosaveStatus]}
            </p>
            )}
            {onDraftSaved && !preview && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void saveDraft()}
                disabled={submitting || isSavingDraft || periodClosed}
              >
                {isSavingDraft ? (
                  "Kaydediliyor…"
                ) : (
                  <>
                    {/* Short on a phone so both buttons fit one row; the hidden one is not read out. */}
                    <span className="sm:hidden">Taslak kaydet</span>
                    <span className="max-sm:hidden">Taslak olarak kaydet</span>
                  </>
                )}
              </Button>
            )}
            <Button
              type="submit"
              disabled={submitting || isSavingDraft || periodClosed || preview}
              aria-disabled={submitting || periodClosed || preview || undefined}
            >
              <Send className="size-4" aria-hidden="true" />
              {submitting ? "Gönderiliyor…" : "Gönder"}
            </Button>
          </div>
          {!preview && (
          <EvaluationSubmitDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            onConfirm={() => void confirmSubmit()}
            isSubmitting={submitting}
            finalFocus={() => {
              const questionId = focusAfterDialogRef.current;
              focusAfterDialogRef.current = null;
              return questionId ? questionFocusTarget(questionId) : null;
            }}
          />
          )}
        </>
      )}
    </form>
  );
}
