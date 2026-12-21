// Sprint wizard, step 4: the "Formlar" card (042 EK 2, task 044). One divided
// row per selected type: icon and name on the left; on the right the form select
// and an outline "Önizle". The Back / Continue row is the wizard's.
// "Önizle" (Efe, 21 Ara) opens the participant's own form (EvaluationForm, the
// same component as /degerlendirmeler/<id>) in this card, in preview mode: answers
// can be clicked but nothing is saved or sent. "Geri dön" goes back to the choices;
// the route does not change, so nothing entered in the wizard is lost.
// The questions are loaded when the preview opens (Server Action, read only), not
// with the page. The wizard (a Client Component) owns the choices and which preview
// is open; the preview keeps only its loaded questions and which relation it shows.
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, ListPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { SectionCard } from "@/components/ui-kit/section-card";

import { cn } from "cn";

import { formatEvaluationDeadline } from "@/features/evaluation/assigned-evaluations";
import { RELATION_SHORT_LABELS } from "@/features/evaluation/assigned-evaluations-groups";
import type { ActionResult } from "@/lib/action-result";
import { isRaterType } from "@/lib/rater-types";

import { anonymityNotice } from "./anonymity-notice";
import { EvaluationForm } from "./evaluation-form";
import { EvaluationFormHeader } from "./evaluation-form-header";
import { directionLabel, evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import { selectClassName } from "./form-styles";
import { orderSelectedTypes } from "./sprint-wizard-assignments";
import {
  chosenFormOption,
  previewQuestionsFor,
  previewRelations,
  type SprintWizardFormChoices,
  type SprintWizardFormOption,
  type SprintWizardFormOptions,
  type SprintWizardFormPreview,
  type SprintWizardFormPreviewInput,
  type SprintWizardPreviewQuestion,
  type SprintWizardSelectedQuestions,
} from "./sprint-wizard-forms";
import { loadSprintWizardFormPreviewAction } from "./sprint-wizard-forms-actions";
import { SCHEDULE_CLOSE_TIME } from "./sprint-wizard-schedule";

export const FORMS_STEP_TITLE = "Formlar";

export type SprintWizardFormsStepProps = {
  /** Selected evaluation type keys; shown in display order. */
  types: readonly string[];
  /** From getSprintWizardFormOptions (sprint-wizard-forms-data.ts). */
  options: SprintWizardFormOptions;
  /** Chosen option value per type (start with initialSprintWizardFormChoices). */
  choices: SprintWizardFormChoices;
  onChange: (key: EvaluationTypeKey, value: string) => void;
  /** The type whose chosen form is previewed in the card; null shows the choices. */
  previewKey?: EvaluationTypeKey | null;
  /** Opens (key) or closes (null) the preview. Without it "Önizle" is disabled. */
  onPreviewChange?: (key: EvaluationTypeKey | null) => void;
  /** Closing day of the evaluations ("YYYY-MM-DD", the Takvim step); shown as the form's deadline. */
  previewEndsOn?: string;
  /** Bank question ids picked per type ("Soru seç"); shown as the "Seçilen sorular" option. */
  selectedQuestions?: SprintWizardSelectedQuestions;
  /** Opens the question picker for a type; without it there is no "Soru seç". */
  onPickQuestions?: (key: EvaluationTypeKey) => void;
  /** Drops a type's picked questions. */
  onClearQuestions?: (key: EvaluationTypeKey) => void;
  /** Reads the previewed form's questions; the Server Action unless a test passes its own. */
  loadPreview?: PreviewLoader;
};

export type PreviewLoader = (
  input: SprintWizardFormPreviewInput,
) => Promise<ActionResult<SprintWizardPreviewQuestion[]>>;

export function SprintWizardFormsStep({
  types,
  options,
  choices,
  onChange,
  previewKey = null,
  onPreviewChange,
  previewEndsOn = "",
  loadPreview = loadSprintWizardFormPreviewAction,
  selectedQuestions = {},
  onPickQuestions,
  onClearQuestions,
}: SprintWizardFormsStepProps) {
  const selected = orderSelectedTypes(types);
  const previewed = previewKey !== null && selected.includes(previewKey) ? previewKey : null;
  const previewOption = previewed ? chosenFormOption(options, choices, previewed) : null;

  if (previewed && previewOption?.preview && onPreviewChange) {
    return (
      <SectionCard as="h2" title={FORMS_STEP_TITLE}>
        <FormPreview
          // Another form is another preview: its questions are loaded again.
          key={`${previewed}:${previewOption.value}`}
          typeKey={previewed}
          option={previewOption}
          preview={previewOption.preview}
          endsOn={previewEndsOn}
          load={loadPreview}
          onBack={() => onPreviewChange(null)}
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard as="h2" title={FORMS_STEP_TITLE}>
      {selected.length > 0 ? (
        <ul className="flex flex-col divide-y divide-[var(--border-default)] border-y border-[var(--border-default)]">
          {selected.map((key) => {
            const type = evaluationTypeOf(key);
            const Icon = type.icon;
            const chosen = chosenFormOption(options, choices, key);
            const selectId = `sprint-wizard-form-${key}`;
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
                  <label htmlFor={selectId} className="font-semibold text-[var(--text-primary)]">
                    {type.label}
                    <span className="sr-only"> formu</span>
                  </label>
                </span>
                <span className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  {options[key].length === 0 ? (
                    // K-7: no bank question for this type; "Soru seç" still works, the Kontrol step blocks the save.
                    <span className="text-sm text-[var(--text-secondary)]">{NO_BANK_QUESTIONS_TEXT}</span>
                  ) : (
                  <>
                  <select
                    id={selectId}
                    className={cn(selectClassName, "sm:w-64")}
                    value={chosen?.value ?? ""}
                    onChange={(event) => onChange(key, event.target.value)}
                  >
                    {options[key].map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {chosen?.preview && onPreviewChange ? (
                    <Button type="button" variant="outline" onClick={() => onPreviewChange(key)}>
                      <Eye aria-hidden="true" />
                      Önizle
                      <span className="sr-only">: {chosen.label}</span>
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" disabled>
                      <Eye aria-hidden="true" />
                      Önizle
                      <span className="sr-only">: bu form için önizleme yok</span>
                    </Button>
                  )}
                  </>
                  )}
                  {onPickQuestions && (
                    <Button type="button" variant="outline" onClick={() => onPickQuestions(key)}>
                      <ListPlus aria-hidden="true" />
                      {(selectedQuestions[key]?.length ?? 0) > 0 ? "Soruları değiştir" : "Soru seç"}
                      <span className="sr-only">: {type.label}</span>
                    </Button>
                  )}
                  {onClearQuestions && (selectedQuestions[key]?.length ?? 0) > 0 && (
                    <Button type="button" variant="ghost" onClick={() => onClearQuestions(key)}>
                      Temizle
                      <span className="sr-only">: {type.label} için seçilen sorular</span>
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

/** Shown in place of the form choice when the type has no active bank question (K-7). */
export const NO_BANK_QUESTIONS_TEXT = "Soru havuzunda bu türün aktif sorusu yok.";

/** Shown in place of the ratee's name: the preview never shows a real person. */
export const PREVIEW_RATEE_NAME = "Değerlendirilen kişi";
export const PREVIEW_LOADING_LABEL = "Önizleme yükleniyor…";
export const PREVIEW_EMPTY_LABEL = "Bu formda gösterilecek soru yok.";
const PREVIEW_FAILED_MESSAGE = "Önizleme yüklenemedi. Lütfen tekrar deneyin.";

/** The form's deadline from the Takvim step's closing day; a note when it is not set yet. */
export function previewDeadline(endsOn: string): { label: string; iso: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) return { label: "takvim adımında seçilir", iso: "" };
  const iso = `${endsOn}T${SCHEDULE_CLOSE_TIME}:00+03:00`;
  return { label: formatEvaluationDeadline(iso), iso };
}

/** What the preview asks the server for: the type and where its option's questions are. */
export function previewInput(typeKey: EvaluationTypeKey, preview: SprintWizardFormPreview): SprintWizardFormPreviewInput {
  if (preview.source === "period") return { source: "period", typeKey, periodId: preview.periodId };
  if (preview.source === "selected") return { source: "selected", typeKey, questionIds: [...preview.questionIds] };
  return { source: "bank", typeKey };
}

type PreviewState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; questions: SprintWizardPreviewQuestion[] };

/** Async no-op: the preview form is never saved or sent. */
async function notSaved(): Promise<void> {}

/**
 * The preview card: "Geri dön" and the title, then the questions once loaded
 * (on open, through `load`). A failed load can be tried again.
 */
function FormPreview({
  typeKey,
  option,
  preview,
  endsOn,
  load,
  onBack,
}: {
  typeKey: EvaluationTypeKey;
  option: SprintWizardFormOption;
  preview: SprintWizardFormPreview;
  endsOn: string;
  load: PreviewLoader;
  onBack: () => void;
}) {
  const type = evaluationTypeOf(typeKey);
  const [state, setState] = useState<PreviewState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const headingId = `sprint-wizard-form-preview-${typeKey}`;
  // The request as text: a new list of picked questions loads again.
  const inputKey = JSON.stringify(previewInput(typeKey, preview));

  useEffect(() => {
    let current = true;
    const input = JSON.parse(inputKey) as SprintWizardFormPreviewInput;
    load(input).then(
      (result) => {
        if (!current) return;
        setState(result.ok ? { status: "ready", questions: result.data } : { status: "error", message: result.message });
      },
      () => {
        if (current) setState({ status: "error", message: PREVIEW_FAILED_MESSAGE });
      },
    );
    return () => {
      current = false;
    };
  }, [load, inputKey, attempt]);

  return (
    <section data-slot="form-preview" aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={onBack} autoFocus>
          <ArrowLeft aria-hidden="true" />
          Geri dön
          <span className="sr-only"> (form seçimine)</span>
        </Button>
        <h3 id={headingId} className="font-semibold text-[var(--text-primary)]">
          {type.label} formu önizlemesi
        </h3>
      </div>
      {state.status === "loading" && (
        <p role="status" className="text-sm text-[var(--text-secondary)]">
          {PREVIEW_LOADING_LABEL}
        </p>
      )}
      {state.status === "error" && (
        <div className="flex flex-wrap items-center gap-3">
          <StatusMessage variant="error">{state.message}</StatusMessage>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            Tekrar dene
          </Button>
        </div>
      )}
      {state.status === "ready" && (
        <PreviewForm typeKey={typeKey} option={option} endsOn={endsOn} questions={state.questions} />
      )}
    </section>
  );
}

/**
 * The loaded form as the participant sees it (EvaluationForm in preview mode). A
 * type with two directions (e.g. Mentor → Üye and Üye → Mentor) gets a relation
 * select; changing it starts the form again.
 */
export function PreviewForm({
  typeKey,
  option,
  endsOn,
  questions: loaded,
}: {
  typeKey: EvaluationTypeKey;
  option: SprintWizardFormOption;
  endsOn: string;
  questions: readonly SprintWizardPreviewQuestion[];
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
        {option.label} · {questions.length} soru. Değerlendirmeyi yapan kişi formu böyle görür; önizlemede hiçbir
        yanıt kaydedilmez.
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
        renderSummary={(counts) =>
          isRaterType(relation) ? (
            <>
              <EvaluationFormHeader
                relationLabel={RELATION_SHORT_LABELS[relation]}
                raterType={relation}
                rateeName={PREVIEW_RATEE_NAME}
                periodTitle={option.label}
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
