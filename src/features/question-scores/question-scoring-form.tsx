"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Check, CheckCircle2, LoaderCircle, RotateCw } from "lucide-react";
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
import { StatusMessage } from "@/components/ui/status-message";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

import { SCORING_MESSAGES } from "./save-scoring";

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
  /**
   * Loads the page again when the form is out of date (options or question type
   * changed since the page was opened). Defaults to a full page reload.
   */
  onReload?: () => void;
  onSave: (input: unknown) => Promise<ActionResult>;
};

type Feedback = { type: "success" | "error"; message: string };

// The saved question changed since the page was opened: this form cannot be
// saved any more, only loaded again.
const STALE_MESSAGES: readonly string[] = [SCORING_MESSAGES.optionsStale, SCORING_MESSAGES.typeChanged];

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
  onReload,
  onSave,
}: QuestionScoringFormProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const stale = feedback?.type === "error" && STALE_MESSAGES.includes(feedback.message);
  const {
    control,
    register,
    getValues,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ScoringFormValues, unknown, QuestionScoringInput>({
    resolver,
    mode: "onTouched",
    defaultValues: initialValues(questionType, weight, options, levelDescriptions),
  });
  // Only multiple choice questions have option rows; for scale this stays empty.
  const { fields } = useFieldArray({ control, name: "options" });
  const watchedOptions = useWatch({ control, name: "options" });
  const missingCount = watchedOptions.filter((option) => option.score.trim() === "").length;

  // The success message is about the values just saved: hide it once the user
  // changes something again, so it never claims unsaved changes are saved.
  useEffect(() => {
    const subscription = watch(() =>
      setFeedback((current) => (current?.type === "success" ? null : current)),
    );
    return () => subscription.unsubscribe();
  }, [watch]);

  // Unsaved changes: the browser asks before the page is reloaded or left.
  useEffect(() => {
    // An out of date form cannot be saved, so it must not stop the reload either.
    if (!isDirty || stale) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, stale]);

  function reload() {
    if (onReload) onReload();
    else window.location.reload();
  }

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
        // The saved values become the form's starting point, so it is no longer "unsaved".
        reset(getValues());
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
      <form
        noValidate
        data-unsaved={isDirty && !stale ? "true" : undefined}
        onSubmit={handleSubmit(onSubmit, () => setFeedback(null))}>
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
                  <StatusMessage variant="warning" className="font-medium">
                    {missingCount} seçeneğin puanı eksik. Dönem bu puanlar tamamlanmadan başlatılamaz.
                  </StatusMessage>
                )}
              </div>
            )}
          </CardContent>
          <CardFooter className="mt-4 flex flex-col items-start gap-3">
            {editable ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" aria-busy={isSubmitting || undefined}>
                  {isSubmitting ? (
                    <>
                      <LoaderCircle aria-hidden className="size-4 animate-spin" />
                      Kaydediliyor…
                    </>
                  ) : feedback?.type === "success" ? (
                    <>
                      <Check aria-hidden className="size-4" />
                      Kaydedildi
                    </>
                  ) : (
                    "Puanlamayı kaydet"
                  )}
                </Button>
                {isDirty && !isSubmitting && !stale && (
                  <StatusMessage variant="warning" as="span" className="font-medium">
                    Kaydedilmemiş değişiklikler var.
                  </StatusMessage>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Dönem başladığı için puanlama değiştirilemez.
              </p>
            )}
            {feedback?.type === "success" && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-md border border-[var(--status-success-fg)] bg-[color-mix(in_srgb,var(--status-success-fg)_10%,transparent)] px-3 py-2 text-sm font-medium text-[var(--status-success-fg)]"
              >
                <CheckCircle2 aria-hidden className="size-4 shrink-0" />
                {feedback.message}
              </p>
            )}
            {feedback?.type === "error" && (
              <div className="flex flex-wrap items-center gap-3">
                <p role="alert" className="flex items-center gap-2 text-sm font-medium text-destructive">
                  <AlertCircle aria-hidden className="size-4 shrink-0" />
                  {stale ? "Bu soru siz sayfayı açtıktan sonra değişti; değişiklikleriniz kaydedilemedi." : feedback.message}
                </p>
                {stale && (
                  <Button type="button" variant="outline" size="sm" onClick={reload}>
                    <RotateCw aria-hidden className="size-4" />
                    Güncel hali yükle
                  </Button>
                )}
              </div>
            )}
          </CardFooter>
        </fieldset>
      </form>
    </Card>
  );
}
