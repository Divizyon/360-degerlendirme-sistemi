"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, useWatch, type Resolver } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

import {
  CANNOT_EVALUATE_LABEL,
  DEFAULT_QUESTION_WEIGHT,
  questionScoringSchema,
  SCALE_LEVELS,
  SCORE_MAX,
  SCORE_MIN,
  type QuestionScoringInput,
  type ScoredQuestionType,
} from "./schemas";

// Scoring criteria of one scale or multiple choice question (T1.2.3-01).
// Open ended questions are not scored (AC3), so this form is not shown for them.
// Missing option scores can be saved in a draft period (AC2); the form only
// warns, and starting the period is blocked by checkScoresComplete (rules.ts).
//
// Saving is passed in as `onSave` (saveScoringAction bound to the period and
// question). The action checks session, permission and the draft period rule
// (AC5) again; `editable` here only disables the form so the user is not surprised.

export type ScoringOption = {
  optionId: string;
  label: string;
  /** Saved score, or null when the option has no score yet. */
  score: number | null;
};

type QuestionScoringFormProps = {
  questionId: string;
  questionType: ScoredQuestionType;
  /** Saved weight; the database default is 1. */
  weight?: number | null;
  /** Saved options of a multiple choice question. Not used for scale questions. */
  options?: ScoringOption[];
  /** Saved behaviour descriptions of scale levels 1–5 (AC1). Not used otherwise. */
  levelDescriptions?: (string | null)[];
  /** False once the period has started (AC5). */
  editable: boolean;
  /** Card title, for example the question text. */
  title?: string;
  /**
   * Behaviour descriptions of scale levels (AC1). Off until the database has a
   * column for them, so the form does not offer text that would not be saved.
   */
  showLevelDescriptions?: boolean;
  onSave: (input: unknown) => Promise<ActionResult>;
};

type Feedback = { type: "success" | "error"; message: string };

// What the inputs hold. Every question gets an `options` list (empty for
// scale) so the fields have one shape; the schema ignores options on scale.
type ScoringFormValues = {
  questionType: ScoredQuestionType;
  weight: string;
  options: { optionId: string; score: string }[];
  levelDescriptions: string[];
};

// The schema accepts any input (form text or numbers), so form values fit it.
const resolver = zodResolver(questionScoringSchema) as unknown as Resolver<
  ScoringFormValues,
  unknown,
  QuestionScoringInput
>;

const SERVER_FIELDS = ["weight", "options", "levelDescriptions"] as const;

function initialValues(
  questionType: ScoredQuestionType,
  weight: number | null | undefined,
  options: ScoringOption[],
  levelDescriptions: (string | null)[],
): ScoringFormValues {
  return {
    questionType,
    weight: String(weight ?? DEFAULT_QUESTION_WEIGHT),
    levelDescriptions:
      questionType === "scale" ? SCALE_LEVELS.map((_, index) => levelDescriptions[index] ?? "") : [],
    options:
      questionType === "multiple_choice"
        ? options.map((option) => ({
            optionId: option.optionId,
            score: option.score === null ? "" : String(option.score),
          }))
        : [],
  };
}

export function QuestionScoringForm({
  questionId,
  questionType,
  weight,
  options = [],
  levelDescriptions = [],
  editable,
  title = "Puanlama",
  showLevelDescriptions = false,
  onSave,
}: QuestionScoringFormProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const {
    control,
    register,
    getValues,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ScoringFormValues, unknown, QuestionScoringInput>({
    resolver,
    mode: "onTouched",
    defaultValues: initialValues(questionType, weight, options, levelDescriptions),
  });
  // Only multiple choice questions have option rows; for scale this stays empty.
  const { fields } = useFieldArray({ control, name: "options" });
  const watchedOptions = useWatch({ control, name: "options" });
  const missingCount = watchedOptions.filter((option) => option.score.trim() === "").length;

  const labels = new Map(options.map((option) => [option.optionId, option.label]));
  const optionErrors = errors.options;
  const disabled = !editable || isSubmitting;
  const id = (name: string) => `${questionId}-${name}`;

  // The server checks the same schema again, so it gets the raw form values.
  async function onSubmit() {
    setFeedback(null);
    try {
      const result = await onSave(getValues());
      if (result.ok) {
        setFeedback({ type: "success", message: "Puanlama kaydedildi." });
        return;
      }

      let focused = false;
      for (const field of SERVER_FIELDS) {
        const messages = result.fieldErrors?.[field];
        if (messages && messages.length > 0) {
          setError(field, { type: "server", message: messages.join(" ") }, { shouldFocus: !focused });
          focused = true;
        }
      }
      if (!focused) setFeedback({ type: "error", message: result.message });
    } catch {
      setFeedback({ type: "error", message: "Puanlama kaydedilemedi. Lütfen tekrar deneyin." });
    }
  }

  return (
    <Card size="sm" className="w-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          &quot;{CANNOT_EVALUATE_LABEL}&quot; yanıtı puanlanmaz ve hesaplamaya girmez.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit, () => setFeedback(null))}>
        <fieldset disabled={disabled} className="contents">
          <CardContent className="flex flex-col gap-4">
            {/* AC6 */}
            <Field>
              <FieldLabel htmlFor={id("weight")}>Soru ağırlığı</FieldLabel>
              <Input
                id={id("weight")}
                inputMode="decimal"
                aria-invalid={errors.weight ? true : undefined}
                aria-describedby={id("weight-help")}
                {...register("weight")}
              />
              <FieldDescription id={id("weight-help")}>
                0&apos;dan büyük olmalıdır. Boş bırakılırsa {DEFAULT_QUESTION_WEIGHT} kabul edilir.
              </FieldDescription>
              <FieldError>{errors.weight?.message}</FieldError>
            </Field>

            {/* AC1 */}
            {questionType === "scale" && !showLevelDescriptions && (
              <FieldDescription>
                Ölçek puanları {SCORE_MIN}–{SCORE_MAX} arasıdır; seçilen seviye puan olarak sayılır.
              </FieldDescription>
            )}
            {questionType === "scale" && showLevelDescriptions && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold">
                    Seviyeler ({SCORE_MIN}–{SCORE_MAX}) ve davranış tanımları
                  </p>
                  <FieldDescription>
                    Tanımlar isteğe bağlıdır; yazılanlar değerlendirme formunda seviyenin yanında görünür.
                  </FieldDescription>
                </div>
                {SCALE_LEVELS.map((level, index) => {
                  const error = errors.levelDescriptions?.[index]?.message;
                  return (
                    <Field key={level}>
                      <FieldLabel htmlFor={id(`level-${level}`)}>{level} puan</FieldLabel>
                      <Textarea
                        id={id(`level-${level}`)}
                        rows={2}
                        placeholder="Örn. Bu davranışı nadiren gösterir."
                        aria-invalid={error ? true : undefined}
                        {...register(`levelDescriptions.${index}`)}
                      />
                      <FieldError>{error}</FieldError>
                    </Field>
                  );
                })}
              </div>
            )}

            {/* AC2 */}
            {questionType === "multiple_choice" && (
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
                {fields.map((field, index) => {
                  const optionId = field.optionId;
                  const error = optionErrors?.[index]?.score?.message;
                  return (
                    <Field key={field.id}>
                      <FieldLabel htmlFor={id(`option-${index}`)}>
                        {labels.get(optionId) ?? `Seçenek ${index + 1}`}
                      </FieldLabel>
                      <input type="hidden" {...register(`options.${index}.optionId`)} />
                      <Input
                        id={id(`option-${index}`)}
                        inputMode="numeric"
                        className="max-w-24"
                        aria-invalid={error ? true : undefined}
                        {...register(`options.${index}.score`)}
                      />
                      <FieldError>{error}</FieldError>
                    </Field>
                  );
                })}
                <FieldError>{optionErrors?.message ?? optionErrors?.root?.message}</FieldError>
                {missingCount > 0 && (
                  <p role="status" className="text-sm font-medium text-[var(--status-warning-fg)]">
                    {missingCount} seçeneğin puanı eksik. Dönem bu puanlar tamamlanmadan başlatılamaz.
                  </p>
                )}
              </div>
            )}
          </CardContent>
          <CardFooter className="mt-4 flex flex-col items-start gap-3">
            {editable ? (
              <Button type="submit">{isSubmitting ? "Kaydediliyor…" : "Puanlamayı kaydet"}</Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Dönem başladığı için puanlama değiştirilemez.
              </p>
            )}
            {feedback && (
              <p
                role={feedback.type === "error" ? "alert" : "status"}
                className={
                  feedback.type === "error"
                    ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                }
              >
                {feedback.message}
              </p>
            )}
          </CardFooter>
        </fieldset>
      </form>
    </Card>
  );
}
