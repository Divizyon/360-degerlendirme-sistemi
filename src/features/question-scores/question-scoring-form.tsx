"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCw } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { type Control, type Resolver, useForm, useFormState, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";

import type { ScoringQuestionView } from "./load-scoring";
import { SCORING_MESSAGES } from "./save-scoring";
import {
  CANNOT_EVALUATE_LABEL,
  DEFAULT_QUESTION_WEIGHT,
  periodScoringSchema,
  type PeriodScoringInput,
  SCORE_MAX,
  SCORE_MIN,
  type ScoredQuestionType,
} from "./schemas";

// Scoring criteria of a period's scale and multiple choice questions (T1.2.3-01), saved
// together with one button (CU-z8r3fecdux): if one question is invalid, none is saved.
// Open ended questions are not scored (AC3), so they are not in this form.
// Missing option scores can be saved in a draft period (AC2); the form only
// warns, and starting the period is blocked by checkScoresComplete (rules.ts).
//
// The action behind `onSave` checks session, permission and the draft period rule
// (AC5) again; `editable` here only disables the form so the user is not surprised.

type ScoringFormProps = {
  questions: ScoringQuestionView[];
  /** False once the period has started (AC5). */
  editable: boolean;
  onSave: (input: unknown) => Promise<ActionResult>;
};

// What the inputs hold. Every question gets an `options` list (empty for
// scale) so the fields have one shape; the schema ignores options on scale.
type ScoringFormValues = {
  questions: {
    questionId: string;
    questionType: ScoredQuestionType;
    weight: string;
    options: { optionId: string; score: string }[];
  }[];
};

type FormControl = Control<ScoringFormValues, unknown, PeriodScoringInput>;

// The schema accepts any input (form text or numbers), so form values fit it.
const resolver = zodResolver(periodScoringSchema) as unknown as Resolver<
  ScoringFormValues,
  unknown,
  PeriodScoringInput
>;

type Feedback = { type: "success" | "error"; message: string };

function initialValues(questions: ScoringQuestionView[]): ScoringFormValues {
  return {
    questions: questions.map((question) => ({
      questionId: question.id,
      questionType: question.questionType,
      weight: String(question.weight),
      options:
        question.questionType === "multiple_choice"
          ? question.options.map((option) => ({
              optionId: option.optionId,
              score: option.score === null ? "" : String(option.score),
            }))
          : [],
    })),
  };
}

export function QuestionScoringForm({ questions, editable, onSave }: ScoringFormProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  // Problems the server found, by question id. They mean this page is out of date.
  const [staleErrors, setStaleErrors] = useState<Record<string, string[]>>({});
  const {
    control,
    getValues,
    handleSubmit,
    reset,
    formState: { isDirty, isSubmitting },
  } = useForm<ScoringFormValues, unknown, PeriodScoringInput>({
    resolver,
    // Not on blur: an error appearing there moves the save button away from the click.
    mode: "onSubmit",
    defaultValues: initialValues(questions),
  });
  const stale = Object.keys(staleErrors).length > 0;

  // Unsaved changes: the browser asks before the page is reloaded or left.
  useEffect(() => {
    // An out of date form cannot be saved, so it must not stop the reload either.
    if (!isDirty || stale) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, stale]);

  // The server checks the same schema again, so it gets the raw form values.
  async function onSubmit() {
    setFeedback(null);
    setStaleErrors({});
    const values = getValues();
    try {
      const result = await onSave(values);
      if (result.ok) {
        // The saved values become the form's starting point, so it is no longer "unsaved".
        reset(values);
        setFeedback({ type: "success", message: "Tüm sorular kaydedildi." });
        return;
      }
      setStaleErrors(result.fieldErrors ?? {});
      setFeedback({ type: "error", message: result.message });
    } catch {
      setFeedback({ type: "error", message: SCORING_MESSAGES.saveFailed });
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={handleSubmit(onSubmit, () =>
        setFeedback({ type: "error", message: SCORING_MESSAGES.invalidForm }),
      )}
    >
      <fieldset disabled={!editable || isSubmitting} className="contents">
        {questions.map((question, index) => (
          <QuestionScoringCard
            key={question.id}
            control={control}
            index={index}
            question={question}
            editable={editable}
            staleErrors={staleErrors[question.id]}
          />
        ))}
      </fieldset>

      {editable && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          {/* The success message is about the values just saved, so it goes once something changes. */}
          {isDirty && !isSubmitting && feedback?.type !== "error" ? (
            <p className="text-sm font-medium text-[var(--status-warning-fg)]">
              Kaydedilmemiş değişiklikler var.
            </p>
          ) : (
            feedback && <FeedbackMessage feedback={feedback} />
          )}
          {stale && (
            <Button type="button" variant="ghost" onClick={() => window.location.reload()}>
              <RotateCw aria-hidden className="size-4" />
              Güncel hali yükle
            </Button>
          )}
          <Button type="submit" loading={isSubmitting} loadingText="Kaydediliyor…">
            Tümünü kaydet
          </Button>
        </div>
      )}
    </form>
  );
}

function FeedbackMessage({ feedback }: { feedback: Feedback }) {
  const isError = feedback.type === "error";
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`flex items-center gap-2 text-sm font-medium ${
        isError ? "text-[var(--status-error-fg)]" : "text-[var(--status-success-fg)]"
      }`}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {feedback.message}
    </p>
  );
}

type QuestionScoringCardProps = {
  control: FormControl;
  index: number;
  question: ScoringQuestionView;
  editable: boolean;
  staleErrors: string[] | undefined;
};

function QuestionScoringCard({ control, index, question, editable, staleErrors }: QuestionScoringCardProps) {
  const name = `questions.${index}` as const;
  const errors = useFormState({ control }).errors.questions?.[index];
  const options = useWatch({ control, name: `${name}.options` });
  const missingCount = options.filter((option) => option.score.trim() === "").length;
  const id = (part: string) => `${question.id}-${part}`;

  return (
    <Card size="sm" className="w-full">
      <CardHeader>
        <CardTitle as="h2">
          {question.position}. {question.body}
        </CardTitle>
        <CardDescription>
          &quot;{CANNOT_EVALUATE_LABEL}&quot; yanıtı puanlanmaz ve hesaplamaya girmez.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* AC6 */}
        <Field>
          <FieldLabel htmlFor={id("weight")}>Soru ağırlığı</FieldLabel>
          <Input
            id={id("weight")}
            inputMode="decimal"
            aria-invalid={errors?.weight ? true : undefined}
            aria-describedby={`${id("weight-help")} ${id("weight-error")}`}
            {...control.register(`${name}.weight`)}
          />
          <FieldDescription id={id("weight-help")}>
            0&apos;dan büyük olmalıdır. Boş bırakılırsa {DEFAULT_QUESTION_WEIGHT} kabul edilir.
          </FieldDescription>
          <FieldError id={id("weight-error")}>{errors?.weight?.message}</FieldError>
        </Field>

        {/* AC1 */}
        {question.questionType === "scale" && (
          <FieldDescription>
            Ölçek puanları {SCORE_MIN}–{SCORE_MAX} arasıdır; seçilen seviye puan olarak sayılır.
          </FieldDescription>
        )}

        {/* AC2 */}
        {question.questionType === "multiple_choice" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold">
                Seçenek puanları ({SCORE_MIN}–{SCORE_MAX})
              </p>
              {editable && (
                <FieldDescription>
                  Eksik puanla kaydedebilirsiniz; dönem başlatılmadan önce tamamlanmalıdır.
                </FieldDescription>
              )}
            </div>
            {question.options.map((option, optionIndex) => {
              const error = errors?.options?.[optionIndex]?.score?.message;
              return (
                <Field key={option.optionId}>
                  <FieldLabel htmlFor={id(`option-${optionIndex}`)}>{option.label}</FieldLabel>
                  <Input
                    id={id(`option-${optionIndex}`)}
                    inputMode="numeric"
                    className="max-w-24"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? id(`option-${optionIndex}-error`) : undefined}
                    {...control.register(`${name}.options.${optionIndex}.score`)}
                  />
                  <FieldError id={id(`option-${optionIndex}-error`)}>{error}</FieldError>
                </Field>
              );
            })}
            <FieldError>{errors?.options?.message ?? errors?.options?.root?.message}</FieldError>
            {missingCount > 0 && (
              <p role="status" className="text-sm font-medium text-[var(--status-warning-fg)]">
                {missingCount} seçeneğin puanı eksik. Dönem bu puanlar tamamlanmadan başlatılamaz.
              </p>
            )}
          </div>
        )}

        <FieldError>{staleErrors?.join(" ")}</FieldError>
      </CardContent>
    </Card>
  );
}
