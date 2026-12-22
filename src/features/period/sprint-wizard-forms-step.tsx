// Sprint wizard, step 4: the "Formlar" card (042 EK 2, task 044). One divided row
// per selected type: icon and name, how many questions it asks and where they come
// from, and "Soru seç". Efe (21 Ara): no form select and no "Önizle" here; the
// questions of every type are previewed and edited on the Kontrol step (PreviewForm
// below, the participant's own form in preview mode). The Back / Continue row is the
// wizard's. No hooks: the wizard (a Client Component) owns the picked questions.
import { useState, type ReactNode } from "react";
import { ListPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";

import { cn } from "cn";

import { formatEvaluationDeadline } from "@/features/evaluation/assigned-evaluations";
import { RELATION_SHORT_LABELS } from "@/features/evaluation/assigned-evaluations-groups";
import { isRaterType } from "@/lib/rater-types";

import { anonymityNotice } from "./anonymity-notice";
import { EvaluationForm } from "./evaluation-form";
import { EvaluationFormHeader } from "./evaluation-form-header";
import { directionLabel, evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import { selectClassName } from "./form-styles";
import { orderSelectedTypes } from "./sprint-wizard-assignments";
import {
  canPickQuestions,
  hasOwnQuestions,
  previewQuestionsFor,
  previewRelations,
  typeQuestionsSummary,
  type SprintWizardPreviewQuestion,
  type SprintWizardQuestionPool,
  type SprintWizardSelectedQuestions,
} from "./sprint-wizard-forms";
import { SCHEDULE_CLOSE_TIME } from "./sprint-wizard-schedule";

export const FORMS_STEP_TITLE = "Formlar";
export const FORMS_STEP_DESCRIPTION =
  "Soru seçmediğin türler soru havuzundaki aktif sorularını sorar. Soruları Kontrol adımında görür, sıralar ve çıkarırsın.";

/** In place of "Soru seç" for a type no bank question can belong to (İlerleme anketi, Lead, Teknik). */
export const NOT_PICKABLE_LABEL = "Bu tür için soru havuzundan soru seçilemez.";

export type SprintWizardFormsStepProps = {
  /** Selected evaluation type keys; shown in display order. */
  types: readonly string[];
  /** Active bank questions (getSprintWizardQuestionPool): the types' default questions. */
  pool: SprintWizardQuestionPool;
  /** Set when the bank could not be read: types without picked questions ask nothing. */
  poolError?: string | null;
  /** Bank question ids picked (or edited) per type. */
  selectedQuestions?: SprintWizardSelectedQuestions;
  /** Opens the question picker for a type; without it there is no "Soru seç". */
  onPickQuestions?: (key: EvaluationTypeKey) => void;
  /** Drops a type's own questions: it asks its bank questions again. */
  onClearQuestions?: (key: EvaluationTypeKey) => void;
};

export function SprintWizardFormsStep({
  types,
  pool,
  poolError = null,
  selectedQuestions = {},
  onPickQuestions,
  onClearQuestions,
}: SprintWizardFormsStepProps) {
  const selected = orderSelectedTypes(types);

  return (
    <SectionCard as="h2" title={FORMS_STEP_TITLE} description={FORMS_STEP_DESCRIPTION}>
      {poolError ? <StatusMessage variant="error">{poolError}</StatusMessage> : null}
      {selected.length > 0 ? (
        <ul className="flex flex-col divide-y divide-[var(--border-default)] border-y border-[var(--border-default)]">
          {selected.map((key) => {
            const type = evaluationTypeOf(key);
            const Icon = type.icon;
            const own = hasOwnQuestions(selectedQuestions, key);
            return (
              <li
                key={key}
                data-slot="form-choice"
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-[var(--radius-card)] [&_svg]:size-4",
                      type.iconClass,
                    )}
                  >
                    <Icon />
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">{type.label}</span>
                  <span data-slot="form-questions" className="text-sm text-[var(--text-secondary)]">
                    {typeQuestionsSummary(pool, selectedQuestions, key)}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {!canPickQuestions(key) && (
                    <span className="text-sm text-[var(--text-secondary)]">{NOT_PICKABLE_LABEL}</span>
                  )}
                  {onPickQuestions && canPickQuestions(key) && (
                    <Button type="button" variant="outline" onClick={() => onPickQuestions(key)}>
                      <ListPlus aria-hidden="true" />
                      {own ? "Soruları değiştir" : "Soru seç"}
                      <span className="sr-only">: {type.label}</span>
                    </Button>
                  )}
                  {onClearQuestions && own && (
                    <Button type="button" variant="ghost" onClick={() => onClearQuestions(key)}>
                      Temizle
                      <span className="sr-only">: {type.label} için seçilen sorular (soru havuzuna dön)</span>
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </SectionCard>
  );
}

/** Shown in place of the ratee's name: the preview never shows a real person. */
export const PREVIEW_RATEE_NAME = "Değerlendirilen kişi";
export const PREVIEW_LOADING_LABEL = "Önizleme yükleniyor…";
export const PREVIEW_EMPTY_LABEL = "Bu formda gösterilecek soru yok.";

/** The form's deadline from the Takvim step's closing day; a note when it is not set yet. */
export function previewDeadline(endsOn: string): { label: string; iso: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) return { label: "takvim adımında seçilir", iso: "" };
  const iso = `${endsOn}T${SCHEDULE_CLOSE_TIME}:00+03:00`;
  return { label: formatEvaluationDeadline(iso), iso };
}

/** Async no-op: the preview form is never saved or sent. */
async function notSaved(): Promise<void> {}

/**
 * The loaded form as the participant sees it (EvaluationForm in preview mode). A
 * type with two directions (e.g. Mentor → Üye and Üye → Mentor) gets a relation
 * select; changing it starts the form again.
 */
export function PreviewForm({
  typeKey,
  title,
  endsOn,
  questions: loaded,
  renderQuestionTools,
}: {
  typeKey: EvaluationTypeKey;
  /** Shown as the form's period title (the participant sees the period name there). */
  title: string;
  endsOn: string;
  questions: readonly SprintWizardPreviewQuestion[];
  /**
   * Controls on each question box (Kontrol step edits). Gets the question id and the ids
   * shown in the current relation, in order, so a move swaps with the visible neighbour.
   */
  renderQuestionTools?: (questionId: string, shownIds: readonly string[], relation: string) => ReactNode;
}) {
  const relations = previewRelations(typeKey, loaded);
  const [chosenRelation, setChosenRelation] = useState<string | null>(null);
  const relation = chosenRelation !== null && relations.includes(chosenRelation) ? chosenRelation : relations[0];
  const questions = relation === undefined ? [] : previewQuestionsFor(loaded, relation);
  const relationSelectId = `sprint-wizard-form-preview-relation-${typeKey}`;
  const deadline = previewDeadline(endsOn);

  if (relation === undefined || questions.length === 0) {
    return <p className="text-sm text-[var(--text-secondary)]">{PREVIEW_EMPTY_LABEL}</p>;
  }

  return (
    <>
      <p className="text-sm text-[var(--text-secondary)]">
        {questions.length} soru. Değerlendirmeyi yapan kişi formu böyle görür; önizlemede hiçbir yanıt kaydedilmez.
      </p>
      {relations.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={relationSelectId} className="text-sm font-medium text-[var(--text-primary)]">
            İlişki
          </label>
          <select
            id={relationSelectId}
            className={cn(selectClassName, "sm:w-64")}
            value={relation}
            onChange={(event) => setChosenRelation(event.target.value)}
          >
            {relations.map((value) => (
              <option key={value} value={value}>
                {directionLabel(value)}
              </option>
            ))}
          </select>
        </div>
      )}
      <EvaluationForm
        // A new relation is a new form: answers clicked in the previous one are dropped.
        key={relation}
        preview
        questions={questions}
        onAutosave={notSaved}
        onSubmit={notSaved}
        renderQuestionTools={
          renderQuestionTools
            ? (question) =>
                renderQuestionTools(
                  question.id,
                  questions.map((item) => item.id),
                  relation,
                )
            : undefined
        }
        renderSummary={(counts) =>
          isRaterType(relation) ? (
            <>
              <EvaluationFormHeader
                relationLabel={RELATION_SHORT_LABELS[relation]}
                raterType={relation}
                rateeName={PREVIEW_RATEE_NAME}
                periodTitle={title}
                deadlineLabel={deadline.label}
                deadlineIso={deadline.iso}
                {...counts}
              />
              <StatusMessage variant="info" className="font-medium">
                {anonymityNotice(relation)}
              </StatusMessage>
            </>
          ) : (
            // Relations the participant form page has no header for yet (e.g. Lead).
            <p className="text-sm text-[var(--text-secondary)]">
              {directionLabel(relation)} · Yanıtlanan {counts.answered}/{counts.total}
            </p>
          )
        }
      />
    </>
  );
}
