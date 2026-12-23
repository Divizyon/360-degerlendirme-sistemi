"use client";

import { AlertCircle } from "lucide-react";
import { cn } from "cn";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { countCharacters } from "@/lib/answer-rules";

import { TEXT_MAX_LENGTH } from "./evaluation-answer-schemas";
import {
  CANNOT_EVALUATE_LABEL,
  type EvaluationQuestion,
  type FormAnswer,
} from "./evaluation-form-types";
import { EvaluationScalePicker } from "./evaluation-scale-picker";

type QuestionFieldProps = {
  question: EvaluationQuestion;
  /** Number shown before the question text (1, 2, 3…). */
  number: number;
  value: FormAnswer | undefined;
  onChange: (answer: FormAnswer | undefined) => void;
  onBlur?: () => void;
  error?: string;
  readOnly?: boolean;
};

const CANNOT_EVALUATE_VALUE = "cannotEvaluate";

type Choice = { value: string; label: string };

/** Radio values are strings: "option:<id>" or "cannotEvaluate". */
function toRadioValue(answer: FormAnswer | undefined): string | null {
  switch (answer?.kind) {
    case "option":
      return `option:${answer.optionId}`;
    case "cannotEvaluate":
      return CANNOT_EVALUATE_VALUE;
    default:
      return null;
  }
}

function fromRadioValue(value: string): FormAnswer {
  if (value === CANNOT_EVALUATE_VALUE) return { kind: "cannotEvaluate" };
  return { kind: "option", optionId: value.slice("option:".length) };
}

function optionChoicesFor(question: EvaluationQuestion): Choice[] {
  const choices: Choice[] = [...question.options]
    .sort((a, b) => a.position - b.position)
    .map((option) => ({ value: `option:${option.id}`, label: option.label }));
  return [...choices, { value: CANNOT_EVALUATE_VALUE, label: CANNOT_EVALUATE_LABEL }];
}

const HEADING_ROW = "flex flex-col-reverse items-start gap-1.5 sm:flex-row sm:justify-between sm:gap-2.5";

/** Draws one question by its type. Scored questions get "Değerlendiremiyorum". */
export function QuestionField({
  question,
  number,
  value,
  onChange,
  onBlur,
  error,
  readOnly = false,
}: QuestionFieldProps) {
  const fieldId = `question-${question.id}`;
  const labelId = `${fieldId}-label`;
  const counterId = `${fieldId}-counter`;
  const errorId = `${fieldId}-error`;
  const invalid = error ? true : undefined;
  const describedBy = error ? errorId : undefined;
  const textValue = value?.kind === "text" ? value.text : "";
  const textLength = countCharacters(textValue);
  const isNearLimit = textLength >= Math.ceil(TEXT_MAX_LENGTH * 0.9);
  const openEndedDescribedBy = error ? `${counterId} ${errorId}` : counterId;

  const heading = (
    <span className="text-sm font-semibold wrap-anywhere">
      {number}. {question.body}
    </span>
  );
  // Prototip: yetkinlik etiketi sorunun sağında; telefonda üstünde, uzun ad soruyu daraltmasın.
  const competencyTag = question.competencyName ? (
    <span className="shrink-0 rounded-[var(--radius-button)] bg-[var(--accent-subtle)] wrap-anywhere sm:max-w-56 px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-text)]">
      {question.competencyName}
    </span>
  ) : null;

  return (
    <div className="flex flex-col gap-2">
      {question.question_type === "open_ended" ? (
        <>
          <div className={HEADING_ROW}>
            <Label htmlFor={fieldId} id={labelId} className="block min-w-0 leading-normal">
              {heading}{" "}
              <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>
            </Label>
            {competencyTag}
          </div>
          <Textarea
            id={fieldId}
            readOnly={readOnly}
            aria-readonly={readOnly || undefined}
            value={textValue}
            onChange={(event) => {
              if (!readOnly) onChange({ kind: "text", text: event.target.value });
            }}
            onBlur={onBlur}
            placeholder={readOnly ? undefined : "Düşüncelerini yaz…"}
            aria-invalid={invalid}
            aria-describedby={openEndedDescribedBy}
            className={cn(
              "min-h-28",
              readOnly && "cursor-default border-transparent bg-muted focus-visible:ring-0",
            )}
          />
          <p
            id={counterId}
            className={cn(
              "text-right text-xs tabular-nums",
              textLength > TEXT_MAX_LENGTH
                ? "font-semibold text-destructive"
                : isNearLimit
                  ? "font-semibold text-[var(--status-warning-fg)]"
                  : "text-muted-foreground",
            )}
          >
            {textLength}/{TEXT_MAX_LENGTH}
          </p>
        </>
      ) : question.question_type === "scale" ? (
        <>
          <div className={HEADING_ROW}>
            <p id={labelId} className="min-w-0 leading-normal">
              {heading}
            </p>
            {competencyTag}
          </div>
          <EvaluationScalePicker
            value={value?.kind === "score" ? value.value : null}
            onChange={(score) => onChange({ kind: "score", value: score })}
            onBlur={onBlur}
            readOnly={readOnly}
            ariaLabelledBy={labelId}
            ariaDescribedBy={describedBy}
            ariaInvalid={invalid}
            ariaRequired
          />
          <RadioGroup
            aria-label={`${number}. soru için değerlendiremiyorum seçeneği`}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            disabled={readOnly}
            value={value?.kind === "cannotEvaluate" ? CANNOT_EVALUATE_VALUE : null}
            onValueChange={(next: string) => {
              if (!readOnly && next === CANNOT_EVALUATE_VALUE) {
                onChange({ kind: "cannotEvaluate" });
              }
            }}
            className="pt-1"
          >
            <Label
              className={cn(
                "min-h-11 font-normal",
                readOnly ? "cursor-default" : "cursor-pointer",
              )}
            >
              <RadioGroupItem
                value={CANNOT_EVALUATE_VALUE}
                aria-invalid={invalid}
                disabled={readOnly}
                onBlur={onBlur}
              />
              {CANNOT_EVALUATE_LABEL}
            </Label>
          </RadioGroup>
        </>
      ) : (
        <>
          <div className={HEADING_ROW}>
            <p id={labelId} className="min-w-0 leading-normal">
              {heading}
            </p>
            {competencyTag}
          </div>
          <RadioGroup
            aria-labelledby={labelId}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required
            disabled={readOnly}
            value={toRadioValue(value)}
            onValueChange={(next: string) => {
              if (!readOnly) onChange(fromRadioValue(next));
            }}
          >
            {optionChoicesFor(question).map((choice) => (
              <Label
                key={choice.value}
                className={cn(
                  "min-h-11 font-normal",
                  readOnly ? "cursor-default" : "cursor-pointer",
                )}
              >
                <RadioGroupItem
                  value={choice.value}
                  aria-invalid={invalid}
                  disabled={readOnly}
                  onBlur={onBlur}
                />
                {choice.label}
              </Label>
            ))}
          </RadioGroup>
        </>
      )}
      {error && (
        <p id={errorId} role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
