"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, useWatch, type FieldError } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { addQuestionAction } from "./actions";
import type { SelectOption } from "./load-questions";
import { OptionFields } from "./option-fields";
import {
  OPEN_ENDED_MAX_LENGTH,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPES,
  questionFormSchema,
  RELATION_LABELS,
  RELATIONS,
  type QuestionFormInput,
  type QuestionInput,
} from "./schemas";

// Same look as <Input>. There is no shadcn Select/Textarea in the project yet,
// so native elements are used to avoid adding a new package (as in period-form).
const controlClassName =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm";

const SERVER_FIELDS = ["body", "questionType", "competencyId", "relations", "options"] as const;

const EMPTY_FORM: QuestionFormInput = {
  body: "",
  // Nothing selected yet; the schema reports "Soru türü seçilmelidir."
  questionType: "" as QuestionFormInput["questionType"],
  competencyId: "",
  relations: [],
  options: [{ label: "" }, { label: "" }],
};

type Feedback = { type: "success" | "error"; message: string };

type QuestionFormProps = {
  periodId: string;
  competencies: SelectOption[];
};

export function QuestionForm({ periodId, competencies }: QuestionFormProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const {
    control,
    register,
    getValues,
    handleSubmit,
    reset,
    setError,
    trigger,
    formState: { errors, isSubmitting, isSubmitted },
  } = useForm<QuestionFormInput, unknown, QuestionInput>({
    resolver: zodResolver(questionFormSchema),
    mode: "onTouched",
    defaultValues: EMPTY_FORM,
  });
  const { fields, append, remove } = useFieldArray({ control, name: "options" });
  const questionType = useWatch({ control, name: "questionType" });

  // The "at least two different" message belongs to the whole list. After the
  // first submit, re-check the list so it clears as soon as the options are fixed.
  const recheckOptions = () => {
    if (isSubmitted) void trigger("options");
  };
  const registerOption = (index: number) =>
    register(`options.${index}.label`, { onChange: recheckOptions });
  const removeOption = (index: number) => {
    remove(index);
    recheckOptions();
  };

  const optionsListError = errors.options?.message ?? errors.options?.root?.message;

  // handleSubmit only runs this once the form is valid. The server checks the
  // same schema again, so it gets the raw form values: the cleaned values
  // (options as plain text) are the schema's output, not its input.
  async function onSubmit() {
    setFeedback(null);
    try {
      const result = await addQuestionAction(periodId, getValues());
      if (result.ok) {
        reset(EMPTY_FORM);
        setFeedback({ type: "success", message: "Soru döneme eklendi." });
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
      setFeedback({ type: "error", message: "Soru kaydedilemedi. Lütfen tekrar deneyin." });
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Soru ekle</CardTitle>
        <CardDescription>
          Soru metnini, yetkinliği, türü ve sorulacağı ilişkileri seçin.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit, () => setFeedback(null))}>
        <CardContent className="flex flex-col gap-4">
          {/* AC1 */}
          <Field id="body" label="Soru metni" error={errors.body}>
            <textarea
              id="body"
              rows={3}
              className={`${controlClassName} min-h-16 py-1.5`}
              aria-invalid={errors.body ? true : undefined}
              aria-describedby={errors.body ? "body-error" : undefined}
              {...register("body")}
            />
          </Field>

          {/* AC1 */}
          <Field id="competencyId" label="Yetkinlik" error={errors.competencyId}>
            <select
              id="competencyId"
              className={`${controlClassName} h-8`}
              aria-invalid={errors.competencyId ? true : undefined}
              aria-describedby={errors.competencyId ? "competencyId-error" : undefined}
              {...register("competencyId")}
            >
              <option value="">Yetkinlik seçin</option>
              {competencies.map((competency) => (
                <option key={competency.id} value={competency.id}>
                  {competency.name}
                </option>
              ))}
            </select>
          </Field>

          {/* AC1 */}
          <Field id="questionType" label="Soru türü" error={errors.questionType}>
            <select
              id="questionType"
              className={`${controlClassName} h-8`}
              aria-invalid={errors.questionType ? true : undefined}
              aria-describedby={errors.questionType ? "questionType-error" : undefined}
              {...register("questionType")}
            >
              <option value="">Tür seçin</option>
              {QUESTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {QUESTION_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </Field>

          {/* AC4 */}
          {questionType === "multiple_choice" && (
            <OptionFields
              idPrefix="new"
              fieldIds={fields.map((field) => field.id)}
              register={registerOption}
              optionError={(index) => errors.options?.[index]?.label?.message}
              listError={optionsListError}
              onAdd={() => append({ label: "" }, { shouldFocus: true })}
              onRemove={removeOption}
            />
          )}

          {/* AC3: scale questions also get the system option. */}
          {questionType === "scale" && (
            <p className="text-sm text-muted-foreground">
              Puanlar 1–5 arasıdır. &quot;Değerlendiremiyorum&quot; seçeneği sistem tarafından eklenir.
            </p>
          )}

          {/* AC5: the limit is enforced when the answer is saved. */}
          {questionType === "open_ended" && (
            <p className="text-sm text-muted-foreground">
              Cevaplar {OPEN_ENDED_MAX_LENGTH} karakter veya daha az olabilir.
            </p>
          )}

          {/* AC2 */}
          <fieldset
            className="flex flex-col gap-1.5"
            aria-describedby={errors.relations ? "relations-error" : undefined}
          >
            <legend className="mb-1.5 text-sm font-medium">Sorulacağı ilişkiler</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {RELATIONS.map((relation) => (
                <label key={relation} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" value={relation} {...register("relations")} />
                  {RELATION_LABELS[relation]}
                </label>
              ))}
            </div>
            {errors.relations && (
              <p id="relations-error" className="text-sm text-destructive">
                {errors.relations.message ?? errors.relations.root?.message}
              </p>
            )}
          </fieldset>
        </CardContent>
        <CardFooter className="mt-4 flex flex-col items-start gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Kaydediliyor…" : "Soruyu ekle"}
          </Button>
          {feedback && (
            <p
              role={feedback.type === "error" ? "alert" : "status"}
              className={
                feedback.type === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"
              }
            >
              {feedback.message}
            </p>
          )}
        </CardFooter>
      </form>
    </Card>
  );
}

type FieldProps = {
  id: string;
  label: string;
  error?: FieldError;
  children: React.ReactNode;
};

function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </div>
  );
}
