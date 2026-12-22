"use client";

// Edits the whole inventory question set of an iteration and saves it at once (CU-z8r3fece71 AC7).
import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { type Control, useFieldArray, useForm, useFormState, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { Textarea } from "@/components/ui/textarea";

import { saveQuestionSetAction } from "./actions";
import { IterationPicker } from "./iteration-picker";
import { type Iteration, QUESTION_SET_MESSAGES } from "./question-set";
import {
  ANSWER_KIND_LABELS,
  ANSWER_KINDS,
  duplicateQuestion,
  emptyQuestion,
  type QuestionInput,
  type QuestionPayload,
  questionSetSchema,
  type QuestionSetInput,
} from "./schemas";
import { selectClassName } from "@/features/period/form-styles";

const SECTION_LIST_ID = "inventory-sections";

export type FormControl = Control<QuestionSetInput, unknown, QuestionPayload[]>;
type Feedback = { type: "success" | "error"; message: string };

type QuestionSetFormProps = {
  iterations: Iteration[];
  /** The questions are shown for and saved to this iteration. */
  iteration: Iteration;
  questions: QuestionInput[];
  /** Page that shows the set; the iteration picker stays on it (see questionSetHref). */
  basePath?: string;
};

export function QuestionSetForm({ iterations, iteration, questions, basePath }: QuestionSetFormProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const {
    control,
    getValues,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<QuestionSetInput, unknown, QuestionPayload[]>({
    resolver: zodResolver(questionSetSchema),
    defaultValues: { questions: questions.length > 0 ? questions : [emptyQuestion()] },
  });
  const { fields, append, insert, move, remove } = useFieldArray({ control, name: "questions" });

  // A set is long to type: warn before the tab is closed or reloaded with unsaved changes.
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  // The server runs the same schema again on the raw form values.
  async function onSubmit() {
    setFeedback(null);
    const values = getValues();
    try {
      const result = await saveQuestionSetAction(iteration.id, values);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.message });
        return;
      }
      reset(values);
      setFeedback({
        type: "success",
        message: `${iteration.name} için sorular kaydedildi. Bu iterasyonun taslak envanter dönemleri de güncellendi.`,
      });
    } catch {
      setFeedback({ type: "error", message: QUESTION_SET_MESSAGES.saveFailed });
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit(onSubmit, () =>
        setFeedback({ type: "error", message: QUESTION_SET_MESSAGES.invalidForm }),
      )}
    >
      <IterationPicker
        iterations={iterations}
        selectedId={iteration.id}
        hasUnsavedChanges={isDirty}
        disabled={isSubmitting}
        basePath={basePath}
      />
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{iteration.name} için envanter soruları</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          İlk cevap aktarılınca ya da iterasyonun bir envanter dönemi başlayınca sorular kilitlenir.
        </p>
      </div>
      <SectionSuggestions control={control} />

      {/* Fields cannot change while the set is being saved: the saved values become the clean state. */}
      <fieldset disabled={isSubmitting} className="flex min-w-0 flex-col gap-5">
        {fields.map((field, index) => (
          <QuestionCard
            key={field.id}
            control={control}
            index={index}
            count={fields.length}
            onMove={(to) => move(index, to)}
            onDuplicate={() =>
              insert(index + 1, duplicateQuestion(getValues(`questions.${index}`)), {
                focusName: `questions.${index + 1}.body`,
              })
            }
            onRemove={() => remove(index)}
          />
        ))}
        <FieldError>{errors.questions?.message ?? errors.questions?.root?.message}</FieldError>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              append(emptyQuestion(getValues("questions").at(-1)?.section), {
                focusName: `questions.${fields.length}.body`,
              })
            }
          >
            Soru ekle
          </Button>
          <Button type="submit" loading={isSubmitting} loadingText="Kaydediliyor…">
            Soruları kaydet
          </Button>
        </div>
      </fieldset>

      {feedback && (
        <StatusMessage variant={feedback.type === "error" ? "error" : "success"} className="font-medium">
          {feedback.message}
        </StatusMessage>
      )}
    </form>
  );
}

/** Section names already used, so the same section is not typed in two ways. */
function SectionSuggestions({ control }: { control: FormControl }) {
  const questions = useWatch({ control, name: "questions" });
  const sections = new Set(questions.map((question) => question.section.trim()).filter(Boolean));
  return (
    <datalist id={SECTION_LIST_ID}>
      {[...sections].map((section) => (
        <option key={section} value={section} />
      ))}
    </datalist>
  );
}

type QuestionCardProps = {
  control: FormControl;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
};

function QuestionCard({ control, index, count, onMove, onDuplicate, onRemove }: QuestionCardProps) {
  const name = `questions.${index}` as const;
  const number = index + 1;
  const error = useFormState({ control }).errors.questions?.[index];
  const kind = useWatch({ control, name: `${name}.kind` });
  const id = (part: string) => `question-${index}-${part}`;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle as="h2">Soru {number}</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={index === 0}
            aria-label={`Soru ${number}: yukarı taşı`}
            onClick={() => onMove(index - 1)}
          >
            Yukarı
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={number === count}
            aria-label={`Soru ${number}: aşağı taşı`}
            onClick={() => onMove(index + 1)}
          >
            Aşağı
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Soru ${number}: aynı seçeneklerle çoğalt`}
            onClick={onDuplicate}
          >
            Çoğalt
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Soru ${number}: kaldır`}
            onClick={onRemove}
          >
            Kaldır
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={id("section")}>Bölüm</FieldLabel>
            <Input
              id={id("section")}
              list={SECTION_LIST_ID}
              {...invalidProps(id("section"), error?.section?.message)}
              {...control.register(`${name}.section`)}
            />
            <FieldError id={`${id("section")}-error`}>{error?.section?.message}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor={id("kind")}>Cevap türü</FieldLabel>
            <select
              id={id("kind")}
              className={selectClassName}
              {...invalidProps(id("kind"), error?.kind?.message)}
              {...control.register(`${name}.kind`)}
            >
              {ANSWER_KINDS.map((value) => (
                <option key={value} value={value}>
                  {ANSWER_KIND_LABELS[value]}
                </option>
              ))}
            </select>
            <FieldError id={`${id("kind")}-error`}>{error?.kind?.message}</FieldError>
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor={id("body")}>Soru metni</FieldLabel>
          <Textarea
            id={id("body")}
            {...invalidProps(id("body"), error?.body?.message)}
            {...control.register(`${name}.body`)}
          />
          <FieldError id={`${id("body")}-error`}>{error?.body?.message}</FieldError>
        </Field>

        {kind !== "open_ended" && (
          <OptionList control={control} index={index} isScored={kind === "single_scored"} />
        )}
      </CardContent>
    </Card>
  );
}

type OptionListProps = { control: FormControl; index: number; isScored: boolean };

/** Options of one question (label, and score when scored); also used by the single new question form. */
export function OptionList({ control, index, isScored }: OptionListProps) {
  const name = `questions.${index}.options` as const;
  const number = index + 1;
  const errors = useFormState({ control }).errors.questions?.[index]?.options;
  const { fields, append, remove } = useFieldArray({ control, name });

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-1.5 text-sm font-semibold">Seçenekler</legend>
      {fields.map((field, optionIndex) => {
        const id = `question-${index}-option-${optionIndex}`;
        const labelError = errors?.[optionIndex]?.label?.message;
        const scoreError = isScored ? errors?.[optionIndex]?.score?.message : undefined;
        return (
          <div key={field.id} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Input
                aria-label={`Soru ${number}, seçenek ${optionIndex + 1}`}
                {...invalidProps(id, labelError)}
                {...control.register(`${name}.${optionIndex}.label`)}
              />
              {isScored && (
                <Input
                  className="w-20 shrink-0 tabular-nums"
                  inputMode="decimal"
                  placeholder="Puan"
                  aria-label={`Soru ${number}, seçenek ${optionIndex + 1} puanı`}
                  {...invalidProps(`${id}-score`, scoreError)}
                  {...control.register(`${name}.${optionIndex}.score`)}
                />
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Soru ${number}, seçenek ${optionIndex + 1}: kaldır`}
                onClick={() => remove(optionIndex)}
              >
                Kaldır
              </Button>
            </div>
            <FieldError id={`${id}-error`}>{labelError}</FieldError>
            <FieldError id={`${id}-score-error`}>{scoreError}</FieldError>
          </div>
        );
      })}
      <FieldError>{errors?.message ?? errors?.root?.message}</FieldError>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        aria-label={`Soru ${number}: seçenek ekle`}
        onClick={() => append({ label: "", score: "" })}
      >
        Seçenek ekle
      </Button>
    </fieldset>
  );
}

export function invalidProps(id: string, message: string | undefined) {
  return message ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};
}
