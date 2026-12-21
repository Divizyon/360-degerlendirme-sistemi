// Sprint wizard, step 4: the "Formlar" card (042 EK 2, task 044). One divided
// row per selected type: icon and name on the left; on the right the form select
// and an outline "Önizle". The Back / Continue row is the wizard's.
// "Önizle" (Efe, 21 Ara) shows the form's questions in this card, on the same page,
// with "Geri dön"; the route does not change, so nothing entered in the wizard is lost.
// No hooks: the wizard (a Client Component) owns the choices and which preview is open.
import { ArrowLeft, Eye } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui-kit/section-card";

import { cn } from "cn";

import { QUESTION_TYPE_LABELS } from "@/features/period-question/schemas";

import { evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import { selectClassName } from "./form-styles";
import { orderSelectedTypes } from "./sprint-wizard-assignments";
import {
  chosenFormOption,
  type SprintWizardFormChoices,
  type SprintWizardFormOption,
  type SprintWizardFormOptions,
} from "./sprint-wizard-forms";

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
};

export function SprintWizardFormsStep({
  types,
  options,
  choices,
  onChange,
  previewKey = null,
  onPreviewChange,
}: SprintWizardFormsStepProps) {
  const selected = orderSelectedTypes(types);
  const previewed = previewKey !== null && selected.includes(previewKey) ? previewKey : null;
  const previewOption = previewed ? chosenFormOption(options, choices, previewed) : null;

  if (previewed && previewOption && onPreviewChange) {
    return (
      <SectionCard as="h2" title={FORMS_STEP_TITLE}>
        <FormPreview typeKey={previewed} option={previewOption} onBack={() => onPreviewChange(null)} />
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
                <span className="flex w-full items-center gap-2 sm:w-auto">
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
                  {chosen && chosen.previewQuestions.length > 0 && onPreviewChange ? (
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
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </SectionCard>
  );
}

function questionTypeLabel(value: string): string {
  return (QUESTION_TYPE_LABELS as Record<string, string>)[value] ?? value;
}

/** The chosen form's questions in place of the choices, with "Geri dön" back to them. */
function FormPreview({
  typeKey,
  option,
  onBack,
}: {
  typeKey: EvaluationTypeKey;
  option: SprintWizardFormOption;
  onBack: () => void;
}) {
  const type = evaluationTypeOf(typeKey);
  const headingId = `sprint-wizard-form-preview-${typeKey}`;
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
      <p className="text-sm text-[var(--text-secondary)]">
        {option.label} · {option.previewQuestions.length} soru. Değerlendirmeyi yapan kişi bu soruları görür.
      </p>
      <ol className="flex flex-col divide-y divide-[var(--border-default)] border-y border-[var(--border-default)]">
        {option.previewQuestions.map((question, index) => (
          <li key={question.id} className="flex gap-3 py-3">
            <span className="w-6 shrink-0 text-sm font-semibold text-[var(--text-secondary)] tabular-nums">
              {index + 1}.
            </span>
            <div className="min-w-0">
              <p className="text-[var(--text-primary)]">{question.body}</p>
              <p className="text-sm text-[var(--text-secondary)]">
                {[question.competencyName, questionTypeLabel(question.questionType)].filter(Boolean).join(" · ")}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
