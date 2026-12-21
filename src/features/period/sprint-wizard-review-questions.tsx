// Sprint wizard, Kontrol step: every selected type's questions, editable (Efe, 21 Ara).
// One type at a time (a tab per type): its questions in order with "Yukarı", "Aşağı"
// and "Çıkar", "Soru seç" to add, and below the participant's own form in preview
// mode (PreviewForm). What is shown here is what every new period gets, in this
// order (questionIdsToCopy). Edits are wizard state (and so in the draft); "Çıkar"
// takes the question out of this evaluation only, never out of the bank.
// The question texts are loaded per type when its tab is shown (Server Action, read
// only) and kept, so moving or taking out a question does not load again.
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ListPlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import type { ActionResult } from "@/lib/action-result";

import { evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import { orderSelectedTypes } from "./sprint-wizard-assignments";
import {
  coversRaterTypes,
  MAX_SELECTED_QUESTIONS,
  moveTypeQuestion,
  removeQuestionFromEvaluation,
  typeQuestionIds,
  type SprintWizardFormPreviewInput,
  type SprintWizardPreviewQuestion,
  type SprintWizardQuestionPool,
  type SprintWizardSelectedQuestions,
} from "./sprint-wizard-forms";
import { loadSprintWizardFormPreviewAction } from "./sprint-wizard-forms-actions";
import { PreviewForm } from "./sprint-wizard-forms-step";

export const REVIEW_QUESTIONS_TITLE = "Sorular";
export const REVIEW_QUESTIONS_DESCRIPTION =
  "Her türün soracağı sorular. Sırayı değiştirebilir, soru çıkarabilir ya da ekleyebilirsin; değerlendirmeler bu sorularla oluşur.";
export const REMOVE_NOTE =
  "Çıkar, soruyu bu değerlendirmenin tüm türlerinden çıkarır; soru havuzundan silinmez.";
export const REVIEW_LOADING_LABEL = "Sorular yükleniyor…";
export const REVIEW_EMPTY_LABEL = "Bu tür için soru yok. Soru seç ile ekleyebilirsin.";
const REVIEW_FAILED_MESSAGE = "Sorular yüklenemedi. Lütfen tekrar deneyin.";

export type PreviewLoader = (
  input: SprintWizardFormPreviewInput,
) => Promise<ActionResult<SprintWizardPreviewQuestion[]>>;

export type SprintWizardReviewQuestionsProps = {
  types: readonly string[];
  pool: SprintWizardQuestionPool;
  selectedQuestions: SprintWizardSelectedQuestions;
  /** The edited lists (moves and removals); the wizard keeps them. */
  onChange: (next: SprintWizardSelectedQuestions) => void;
  /** Opens "Soru seç" for a type; without it there is no add button. */
  onPickQuestions?: (key: EvaluationTypeKey) => void;
  /** The form's period title in the preview header (e.g. the first sprint). */
  title: string;
  /** Closing day of the evaluations ("YYYY-MM-DD"), the form's deadline. */
  endsOn: string;
  /** Reads question texts; the Server Action unless a test passes its own. */
  load?: PreviewLoader;
};

/** The type's questions that are loaded and asked in it, in the type's order. */
export function shownQuestions(
  key: EvaluationTypeKey,
  ids: readonly string[],
  loaded: Readonly<Record<string, SprintWizardPreviewQuestion>>,
): SprintWizardPreviewQuestion[] {
  const raterTypes = evaluationTypeOf(key).raterTypes as readonly string[];
  return ids.flatMap((id) => {
    const question = loaded[id];
    return question && coversRaterTypes(question.raterTypes, raterTypes) ? [question] : [];
  });
}

// "Loading" is not stored: it is "some of the type's questions were not asked for yet".
type LoadState = { status: "idle" } | { status: "error"; message: string };

export function SprintWizardReviewQuestions({
  types,
  pool,
  selectedQuestions,
  onChange,
  onPickQuestions,
  title,
  endsOn,
  load = loadSprintWizardFormPreviewAction,
}: SprintWizardReviewQuestionsProps) {
  const selected = orderSelectedTypes(types);
  const [chosenType, setChosenType] = useState<EvaluationTypeKey | null>(null);
  const activeType = chosenType !== null && selected.includes(chosenType) ? chosenType : (selected[0] ?? null);
  // Question texts by id, and which `type:id` pairs were already asked for.
  const [loaded, setLoaded] = useState<Record<string, SprintWizardPreviewQuestion>>({});
  const [requested, setRequested] = useState<Record<string, true>>({});
  const [loadState, setLoadState] = useState<LoadState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);

  const ids = activeType === null ? [] : typeQuestionIds(pool, selectedQuestions, activeType);
  const missing = activeType === null ? [] : ids.filter((id) => !requested[`${activeType}:${id}`]);
  const missingKey = activeType === null ? "" : JSON.stringify([activeType, missing]);

  useEffect(() => {
    if (missingKey === "") return;
    const [typeKey, questionIds] = JSON.parse(missingKey) as [EvaluationTypeKey, string[]];
    if (questionIds.length === 0) return;
    let current = true;
    (async () => {
      const found: SprintWizardPreviewQuestion[] = [];
      for (let start = 0; start < questionIds.length; start += MAX_SELECTED_QUESTIONS) {
        const result = await load({ typeKey, questionIds: questionIds.slice(start, start + MAX_SELECTED_QUESTIONS) });
        if (!result.ok) throw new Error(result.message);
        found.push(...result.data);
      }
      return found;
    })().then(
      (found) => {
        if (!current) return;
        setLoaded((before) => ({ ...before, ...Object.fromEntries(found.map((question) => [question.id, question])) }));
        setRequested((before) => ({
          ...before,
          ...Object.fromEntries(questionIds.map((id) => [`${typeKey}:${id}`, true as const])),
        }));
        setLoadState({ status: "idle" });
      },
      (error: unknown) => {
        if (!current) return;
        const message = error instanceof Error && error.message ? error.message : REVIEW_FAILED_MESSAGE;
        setLoadState({ status: "error", message });
      },
    );
    return () => {
      current = false;
    };
  }, [load, missingKey, attempt]);

  if (activeType === null) return null;
  const type = evaluationTypeOf(activeType);
  const questions = shownQuestions(activeType, ids, loaded);
  const stillLoading = missing.length > 0 && loadState.status !== "error";

  return (
    <SectionCard as="h2" title={REVIEW_QUESTIONS_TITLE} description={REVIEW_QUESTIONS_DESCRIPTION}>
      <div role="group" aria-label="Soruları gösterilen tür" className={`${SEGMENTED_RAIL_CLASS} flex-wrap self-start`}>
        {selected.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === activeType}
            className={segmentedButtonClass(key === activeType)}
            onClick={() => {
              setChosenType(key);
              setLoadState({ status: "idle" });
            }}
          >
            {evaluationTypeOf(key).label}
            <span className="tabular-nums">({typeQuestionIds(pool, selectedQuestions, key).length})</span>
          </button>
        ))}
      </div>

      <section data-slot="review-questions" aria-label={`${type.label} soruları`} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--text-secondary)]">{REMOVE_NOTE}</p>
          {onPickQuestions && (
            <Button type="button" variant="outline" onClick={() => onPickQuestions(activeType)}>
              <ListPlus aria-hidden="true" />
              Soru seç
              <span className="sr-only">: {type.label}</span>
            </Button>
          )}
        </div>

        {loadState.status === "error" && (
          <div className="flex flex-wrap items-center gap-3">
            <StatusMessage variant="error">{loadState.message}</StatusMessage>
            <Button type="button" variant="outline" onClick={() => {
                setLoadState({ status: "idle" });
                setAttempt((value) => value + 1);
              }}>
              Tekrar dene
            </Button>
          </div>
        )}
        {stillLoading ? (
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            {REVIEW_LOADING_LABEL}
          </p>
        ) : questions.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{REVIEW_EMPTY_LABEL}</p>
        ) : (
          <>
            <ReviewQuestionList
              questions={questions}
              onMove={(id, direction) => onChange(moveTypeQuestion(pool, selectedQuestions, activeType, id, direction))}
              onRemove={(id) => onChange(removeQuestionFromEvaluation(pool, selectedQuestions, id))}
            />
            <h3 className="font-semibold text-[var(--text-primary)]">Katılımcının göreceği form</h3>
            {/* A new type is a new form: its relation and clicked answers start again. */}
            <PreviewForm key={activeType} typeKey={activeType} title={title} endsOn={endsOn} questions={questions} />
          </>
        )}
      </section>
    </SectionCard>
  );
}

/** A type's questions in order, each with "Yukarı", "Aşağı" and "Çıkar". No hooks. */
export function ReviewQuestionList({
  questions,
  onMove,
  onRemove,
}: {
  questions: readonly SprintWizardPreviewQuestion[];
  onMove: (id: string, direction: -1 | 1) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <ol className="flex flex-col divide-y divide-[var(--border-default)] border-y border-[var(--border-default)]">
      {questions.map((question, index) => (
        <li key={question.id} data-slot="review-question" className="flex items-start gap-3 py-2.5">
          <span className="w-6 shrink-0 pt-1.5 text-sm text-[var(--text-secondary)] tabular-nums">
            {index + 1}.
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1">
            <span className="text-sm text-[var(--text-primary)]">{question.body}</span>
            {question.competencyName ? (
              <span className="text-xs text-[var(--text-secondary)]">{question.competencyName}</span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={index === 0}
              aria-label={`Yukarı taşı: ${question.body}`}
              onClick={() => onMove(question.id, -1)}
            >
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={index === questions.length - 1}
              aria-label={`Aşağı taşı: ${question.body}`}
              onClick={() => onMove(question.id, 1)}
            >
              <ArrowDown aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Çıkar: ${question.body}`}
              onClick={() => onRemove(question.id)}
            >
              <X aria-hidden="true" />
            </Button>
          </span>
        </li>
      ))}
    </ol>
  );
}
