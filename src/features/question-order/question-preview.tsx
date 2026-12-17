"use client";

import { useState } from "react";

import type { QuestionView } from "@/features/period-question/load-questions";
import { CANNOT_EVALUATE_LABEL, OPEN_ENDED_MAX_LENGTH } from "@/features/period-question/schemas";
import { questionsForRelation } from "@/features/question-routing/routing-rules";
import { RATER_TYPE_LABELS, RATER_TYPES, type RaterType } from "@/lib/rater-types";

import type { StartProblem } from "./start-readiness";

type QuestionPreviewProps = {
  questions: QuestionView[];
  /** Why the period cannot start yet (AC4); empty when it can. */
  problems: StartProblem[];
};

/**
 * The form as a rater will see it, for one relation at a time (AC2). The order
 * comes from questionsForRelation, the same function the form uses, so the
 * preview and the opened form always match (AC3).
 */
export function QuestionPreview({ questions, problems }: QuestionPreviewProps) {
  const [relation, setRelation] = useState<RaterType>("self");
  const form = questionsForRelation(questions, relation);
  const formNumber = new Map(form.map((question, index) => [question.id, index + 1]));
  const byId = new Map(questions.map((question) => [question.id, question]));
  // The number shown in the question list (1..n); position may have gaps.
  const listNumber = new Map(
    questions.toSorted((a, b) => a.position - b.position).map((question, index) => [question.id, index + 1]),
  );

  return (
    <div className="flex flex-col gap-4">
      {problems.length > 0 && (
        <div role="alert" className="flex flex-col gap-1 rounded-lg border border-destructive p-3 text-sm">
          <p className="font-semibold text-destructive">Dönem başlatılamaz</p>
          <ul className="list-disc pl-5 text-destructive">
            {problems.map((problem) => (
              <li key={problem.kind}>
                {problem.message}
                {problem.questionIds.length > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    (Soru{" "}
                    {problem.questionIds
                      .map((id) => listNumber.get(id))
                      .filter((number) => number !== undefined)
                      .join(", ")}
                    )
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div role="group" aria-label="Değerlendirme ilişkisi" className="flex flex-wrap gap-2">
        {RATER_TYPES.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={relation === value}
            onClick={() => setRelation(value)}
            className="min-h-9 rounded-full border border-[var(--border-card)] bg-white px-3 text-sm text-[var(--text-primary)] aria-pressed:border-[var(--bg-inverse)] aria-pressed:bg-[var(--bg-inverse)] aria-pressed:text-white"
          >
            {RATER_TYPE_LABELS[value]}
          </button>
        ))}
      </div>

      {form.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bu ilişkiye atanmış soru yok.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {form.map((question, index) => {
            const view = byId.get(question.id);
            if (!view) return null;
            return (
              <li key={question.id} className="flex flex-col gap-2 rounded-[var(--radius-card)] border p-3 text-sm">
                <p className="font-semibold">
                  {index + 1}. {view.body}
                </p>
                {view.allowMultiple && (
                  <p className="text-muted-foreground">Birden çok seçenek işaretlenebilir.</p>
                )}
                {view.questionType === "open_ended" ? (
                  <p className="rounded border border-dashed px-2 py-3 text-muted-foreground">
                    Açık uçlu cevap · en fazla {OPEN_ENDED_MAX_LENGTH} karakter
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {(view.questionType === "scale"
                      ? view.options.map((option) => ({ ...option, nextQuestionId: null, endsForm: false }))
                      : view.options
                    ).map((option) => {
                      const target = option.nextQuestionId ? formNumber.get(option.nextQuestionId) : undefined;
                      return (
                        <li key={option.id} className="flex items-center gap-2">
                          {/* Design rules §5: round for one choice, square for several. */}
                          <span
                            aria-hidden
                            className={`size-4 shrink-0 border border-[var(--bg-inverse)] ${view.allowMultiple ? "rounded-[var(--radius-field)]" : "rounded-full"}`}
                          />
                          {option.label}
                          {option.endsForm ? (
                            <span className="text-muted-foreground">→ Formu bitirir</span>
                          ) : (
                            target !== undefined &&
                            target > index + 1 && (
                              <span className="text-muted-foreground">→ {target}. soruya geçer</span>
                            )
                          )}
                        </li>
                      );
                    })}
                    <li className="flex items-center gap-2 text-muted-foreground">
                      <span aria-hidden className="size-4 shrink-0 rounded-full border border-[var(--bg-inverse)]" />
                      {CANNOT_EVALUATE_LABEL}
                    </li>
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
