"use client";

// "Yeni soru" for inventory: one question added to the end of the chosen iteration's set. Same layout as
// the sprint question form, without competency and relations (inventory questions have a section instead).
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useFormState, useWatch } from "react-hook-form";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { Textarea } from "@/components/ui/textarea";
import { selectClassName } from "@/features/period/form-styles";

import { addInventoryQuestionAction } from "./actions";
import { QUESTION_SET_MESSAGES } from "./question-set";
import { type FormControl, invalidProps, OptionList } from "./question-set-form";
import {
  ANSWER_KIND_LABELS,
  ANSWER_KINDS,
  type QuestionInput,
  type QuestionPayload,
  questionSetSchema,
  type QuestionSetInput,
} from "./schemas";

const SECTION_LIST_ID = "new-inventory-question-sections";
const FIELDS = ["section", "body", "kind", "options"] as const;

/** A new question starts as a scored 1–5 scale, like the inventory questions in use. */
export function newInventoryQuestion(section = ""): QuestionInput {
  return {
    section,
    body: "",
    kind: "single_scored",
    options: [1, 2, 3, 4, 5].map((score) => ({ label: String(score), score: String(score) })),
  };
}

type InventoryQuestionFormProps = {
  iterationId: number;
  iterationName: string;
  /** Sections already in the set, offered while typing. */
  sections: string[];
  /** Where "Vazgeç" and a successful save go (the inventory tab with this iteration open). */
  returnPath: string;
  /** Inside another screen (the inventory wizard): called instead of going to `returnPath`. */
  embedded?: { onAdded(body: string): void; onCancel(): void };
};

export function InventoryQuestionForm({ iterationId, iterationName, sections, returnPath, embedded }: InventoryQuestionFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const { control, register, handleSubmit, setError, getValues } = useForm<QuestionSetInput, unknown, QuestionPayload[]>({
    resolver: zodResolver(questionSetSchema),
    mode: "onTouched",
    defaultValues: { questions: [newInventoryQuestion(sections.at(-1) ?? "")] },
  });
  const { errors, isSubmitting } = useFormState({ control });
  const error = errors.questions?.[0];
  const kind = useWatch({ control, name: "questions.0.kind" });

  async function onSubmit() {
    setFormError(null);
    try {
      // The raw form values go to the server, which checks them again together with the existing set.
      const result = await addInventoryQuestionAction(iterationId, getValues());
      if (result.ok) {
        if (embedded) embedded.onAdded(getValues("questions.0.body").trim());
        else router.push(returnPath);
        return;
      }
      let shown = false;
      for (const field of FIELDS) {
        const messages = result.fieldErrors?.[field];
        if (messages && messages.length > 0) {
          setError(`questions.0.${field}`, { type: "server", message: messages.join(" ") }, { shouldFocus: !shown });
          shown = true;
        }
      }
      if (!shown) setFormError(result.message);
    } catch {
      setFormError(QUESTION_SET_MESSAGES.saveFailed);
    }
  }

  return (
    <Card className="w-full">
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-5 pt-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Soru <span className="font-semibold text-[var(--text-primary)]">{iterationName}</span> envanter setinin
            sonuna eklenir.
          </p>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="section">Bölüm</FieldLabel>
              <Input
                id="section"
                list={SECTION_LIST_ID}
                {...invalidProps("section", error?.section?.message)}
                {...register("questions.0.section")}
              />
              <datalist id={SECTION_LIST_ID}>
                {sections.map((section) => (
                  <option key={section} value={section} />
                ))}
              </datalist>
              <FieldDescription>Sonuçlarda puanlar bölümlere göre toplanır.</FieldDescription>
              <FieldError id="section-error">{error?.section?.message}</FieldError>
            </Field>
            <Field>
              <FieldLabel htmlFor="kind">Cevap türü</FieldLabel>
              <select
                id="kind"
                className={selectClassName}
                {...invalidProps("kind", error?.kind?.message)}
                {...register("questions.0.kind")}
              >
                {/* The app's form cannot take several answers, so the wizard does not offer that kind. */}
                {ANSWER_KINDS.filter((value) => !embedded || value !== "multiple").map((value) => (
                  <option key={value} value={value}>
                    {ANSWER_KIND_LABELS[value]}
                  </option>
                ))}
              </select>
              <FieldError id="kind-error">{error?.kind?.message}</FieldError>
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="body">Soru metni</FieldLabel>
            <Textarea id="body" {...invalidProps("body", error?.body?.message)} {...register("questions.0.body")} />
            <FieldDescription>
              Aktarılacak envanter dosyasındaki sütun başlığıyla aynı olmalıdır.
            </FieldDescription>
            <FieldError id="body-error">{error?.body?.message}</FieldError>
          </Field>

          {kind !== "open_ended" && (
            <OptionList control={control as FormControl} index={0} isScored={kind === "single_scored"} />
          )}
        </CardContent>

        <CardFooter className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {formError && (
            <StatusMessage variant="error" className="sm:mr-auto">
              {formError}
            </StatusMessage>
          )}
          {embedded ? (
            <Button type="button" variant="ghost" onClick={embedded.onCancel}>
              Vazgeç
            </Button>
          ) : (
            <Link href={returnPath} className={buttonVariants({ variant: "ghost" })}>
              Vazgeç
            </Link>
          )}
          <Button type="submit" loading={isSubmitting} loadingText="Ekleniyor…">
            Soruyu ekle
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
