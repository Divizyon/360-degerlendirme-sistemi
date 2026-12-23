"use client";

import { useState } from "react";

import { Chip } from "@/components/ui/chip";
import { StatusMessage } from "@/components/ui/status-message";
import type { QuestionView } from "@/features/period-question/load-questions";
import { CANNOT_EVALUATE_LABEL, OPEN_ENDED_MAX_LENGTH } from "@/features/period-question/schemas";
import { questionsForRelation } from "@/features/question-routing/routing-rules";
import { RATER_TYPE_LABELS, RATER_TYPES, type RaterType } from "@/lib/rater-types";

import type { StartProblem } from "./start-readiness";

// Design rules §5 (radio and checkbox): 20px mark, 2px --border-strong edge,
// --bg-page fill; the row with its label is at least 44px tall, 8px gap.
const OPTION_ROW_CLASS = "flex min-h-11 items-center gap-2";
const OPTION_MARK_CLASS = "size-5 shrink-0 border-2 border-[var(--border-strong)] bg-[var(--bg-page)]";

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
        <StatusMessage as="div" variant="error" appearance="box">
          <p className="font-semibold">Dönem başlatılamaz</p>
          <ul className="list-disc pl-5">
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
        </StatusMessage>
      )}

      <div role="group" aria-label="Değerlendirme ilişkisi" className="flex flex-wrap gap-2">
        {RATER_TYPES.map((value) => (
          // Design rules §5 (Buton → Dokunma hedefi): the chip stays 34px, an invisible
          // ::after layer makes the clickable area 44px.
          <Chip
            key={value}
            selected={relation === value}
            onClick={() => setRelation(value)}
            className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
          >
            {RATER_TYPE_LABELS[value]}
          </Chip>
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
                <p className="font-semibold wrap-anywhere">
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
                        <li key={option.id} className={OPTION_ROW_CLASS}>
                          {/* Design rules §5: round for one choice, square (4px) for several. */}
                          <span
                            aria-hidden
                            className={`${OPTION_MARK_CLASS} ${view.allowMultiple ? "rounded-[var(--radius-field)]" : "rounded-full"}`}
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
                    <li className={`${OPTION_ROW_CLASS} text-muted-foreground`}>
                      <span aria-hidden className={`${OPTION_MARK_CLASS} rounded-full`} />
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
