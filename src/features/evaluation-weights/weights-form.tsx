"use client";

// Program team chooses which evaluation types count in the overall score and
// how much each one weighs (US 1.2.3, T1.2.3-02). Rules come from the shared
// schema; saving is done by a Server Action passed in as `onSave`, which checks
// the session, the role and the draft rule again on the server.
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";

import { parsePercent, toFormValues, toWeightsInput, weightFormSchema, type WeightFormValues } from "./form-schema";
import { WEIGHT_RULE_MESSAGES } from "./rules";
import {
  EVALUATION_TYPE_LABELS,
  type EvaluationWeightsInput,
  isEvaluationTypeAvailable,
  unavailableTypeHint,
} from "./schemas";

type WeightsFormProps = {
  /** Weights already saved for the period; empty for a new period. */
  saved?: EvaluationWeightsInput["weights"];
  /** False once the period has started (AC6); the form is then read-only. */
  editable: boolean;
  onSave: (input: EvaluationWeightsInput) => Promise<ActionResult>;
};

type Feedback = { type: "success" | "error"; message: string };

/** Running total of the included rows, for the "%… / %100" line. */
function totalOf(rows: WeightFormValues["rows"]): number {
  return rows.reduce((sum, row) => {
    const value = parsePercent(row.weight);
    return row.included && Number.isFinite(value) ? sum + value : sum;
  }, 0);
}

function formatPercent(value: number): string {
  return String(Math.round(value * 100) / 100).replace(".", ",");
}

export function WeightsForm({ saved, editable, onSave }: WeightsFormProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WeightFormValues>({
    resolver: zodResolver(weightFormSchema),
    mode: "onTouched",
    defaultValues: toFormValues(saved),
  });

  const rows = useWatch({ control, name: "rows" });
  const total = totalOf(rows);

  async function onSubmit(values: WeightFormValues) {
    setFeedback(null);
    try {
      const result = await onSave(toWeightsInput(values.rows));
      setFeedback(
        result.ok
          ? { type: "success", message: "Ağırlıklar kaydedildi." }
          : { type: "error", message: result.message },
      );
    } catch {
      setFeedback({ type: "error", message: "Ağırlıklar kaydedilemedi. Lütfen tekrar deneyin." });
    }
  }

  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle as="h2">Genel puan ağırlıkları</CardTitle>
        <CardDescription>
          Genel puana girecek değerlendirme türlerini seçin ve her birinin yüzdesini yazın. Toplam %100 olmalıdır.
        </CardDescription>
      </CardHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="flex flex-col gap-3">
          {!editable && <p className="text-sm text-[var(--text-secondary)]">{WEIGHT_RULE_MESSAGES.notDraft}</p>}

          <fieldset disabled={!editable} className="flex flex-col gap-3">
            <legend className="sr-only">Değerlendirme türleri</legend>
            {rows.map((row, index) => {
              const checkboxId = `weight-${row.evaluationType}-included`;
              const inputId = `weight-${row.evaluationType}`;
              const error = errors.rows?.[index]?.weight?.message ?? errors.rows?.[index]?.included?.message;
              const available = isEvaluationTypeAvailable(row.evaluationType);
              const hintId = `${checkboxId}-hint`;
              return (
                <div key={row.evaluationType} className="flex flex-col gap-1">
                  <div className="flex items-center gap-3">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      className="size-4 accent-[var(--accent-default)]"
                      // Not selectable; left enabled only so an old weight can be removed.
                      disabled={!available && !row.included}
                      aria-describedby={available ? undefined : hintId}
                      {...register(`rows.${index}.included`)}
                    />
                    <label htmlFor={checkboxId} className="flex-1 text-sm font-semibold">
                      {EVALUATION_TYPE_LABELS[row.evaluationType]}
                    </label>
                    <span className="text-sm text-[var(--text-secondary)]" aria-hidden="true">
                      %
                    </span>
                    <Input
                      id={inputId}
                      inputMode="decimal"
                      className="w-24 text-right"
                      aria-label={`${EVALUATION_TYPE_LABELS[row.evaluationType]} ağırlığı (yüzde)`}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `${inputId}-error` : undefined}
                      disabled={!editable || !row.included}
                      {...register(`rows.${index}.weight`)}
                    />
                  </div>
                  {!available && (
                    <p id={hintId} className="pl-7 text-xs text-[var(--text-secondary)]">
                      {unavailableTypeHint(row.evaluationType)}
                    </p>
                  )}
                  {error && <FieldError id={`${inputId}-error`}>{error}</FieldError>}
                </div>
              );
            })}
          </fieldset>

          <p className="text-sm" aria-live="polite">
            Toplam: <span className="font-semibold tabular-nums">%{formatPercent(total)}</span> / %100
          </p>
          {errors.rows?.root?.message && <FieldError>{errors.rows.root.message}</FieldError>}
          {errors.rows?.message && <FieldError>{errors.rows.message}</FieldError>}
        </CardContent>

        {editable && (
          <CardFooter className="mt-4 flex flex-col items-start gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Kaydediliyor…" : "Kaydet"}
            </Button>
            {feedback && (
              <p
                role={feedback.type === "error" ? "alert" : "status"}
                className={
                  feedback.type === "error"
                    ? "text-sm text-[var(--status-error-fg)]"
                    : "text-sm text-[var(--text-secondary)]"
                }
              >
                {feedback.message}
              </p>
            )}
          </CardFooter>
        )}
      </form>
    </Card>
  );
}
