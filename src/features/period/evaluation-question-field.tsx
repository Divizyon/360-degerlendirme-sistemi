"use client";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";

import { TEXT_MAX_LENGTH } from "./evaluation-answer-schemas";
import {
  CANNOT_EVALUATE_LABEL,
  SCALE_MAX,
  SCALE_MIN,
  type EvaluationQuestion,
  type FormAnswer,
} from "./evaluation-form-types";

type QuestionFieldProps = {
  question: EvaluationQuestion;
  /** Number shown before the question text (1, 2, 3…). */
  number: number;
  value: FormAnswer | undefined;
  onChange: (answer: FormAnswer | undefined) => void;
  onBlur?: () => void;
  error?: string;
};

const CANNOT_EVALUATE_VALUE = "cannotEvaluate";

type Choice = { value: string; label: string };

/** Radio values are strings: "score:3", "option:<id>" or "cannotEvaluate". */
function toRadioValue(answer: FormAnswer | undefined): string | null {
  switch (answer?.kind) {
    case "score":
      return `score:${answer.value}`;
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
  if (value.startsWith("score:")) return { kind: "score", value: Number(value.slice("score:".length)) };
  return { kind: "option", optionId: value.slice("option:".length) };
}

function choicesFor(question: EvaluationQuestion): Choice[] {
  const choices: Choice[] =
    question.question_type === "scale"
      ? Array.from({ length: SCALE_MAX - SCALE_MIN + 1 }, (_, index) => {
          const score = SCALE_MIN + index;
          return { value: `score:${score}`, label: String(score) };
        })
      : [...question.options]
          .sort((a, b) => a.position - b.position)
          .map((option) => ({ value: `option:${option.id}`, label: option.label }));
  return [...choices, { value: CANNOT_EVALUATE_VALUE, label: CANNOT_EVALUATE_LABEL }];
}

/** Draws one question by its type. Scored questions get "Değerlendiremiyorum". */
export function QuestionField({ question, number, value, onChange, onBlur, error }: QuestionFieldProps) {
  const fieldId = `question-${question.id}`;
  const labelId = `${fieldId}-label`;
  const errorId = `${fieldId}-error`;
  const invalid = error ? true : undefined;
  const describedBy = error ? errorId : undefined;

  const heading = (
    <span className="text-sm font-medium">
      {number}. {question.body}
    </span>
  );

  return (
    <div className="flex flex-col gap-2">
      {question.question_type === "open_ended" ? (
        <>
          <Label htmlFor={fieldId} id={labelId} className="leading-normal">
            {heading}
            <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>
          </Label>
          <Textarea
            id={fieldId}
            maxLength={TEXT_MAX_LENGTH}
            value={value?.kind === "text" ? value.text : ""}
            onChange={(event) => onChange({ kind: "text", text: event.target.value })}
            onBlur={onBlur}
            aria-invalid={invalid}
            aria-describedby={describedBy}
          />
        </>
      ) : (
        <>
          <p id={labelId} className="leading-normal">
            {heading}
          </p>
          <RadioGroup
            aria-labelledby={labelId}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            aria-required
            value={toRadioValue(value)}
            onValueChange={(next: string) => onChange(fromRadioValue(next))}
            className={question.question_type === "scale" ? "flex flex-wrap gap-x-5 gap-y-3" : undefined}
          >
            {choicesFor(question).map((choice) => (
              <Label key={choice.value} className="font-normal">
                <RadioGroupItem value={choice.value} aria-invalid={invalid} onBlur={onBlur} />
                {choice.label}
              </Label>
            ))}
          </RadioGroup>
        </>
      )}
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
