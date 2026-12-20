// Sprint wizard, step 4: the "Formlar" card (042 EK 2, task 044). One divided
// row per selected type: icon and name on the left; on the right the form select
// and an outline "Önizle". The Back / Continue row is the wizard's.
// No hooks: the wizard (a Client Component) owns the choices.
import { Eye } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { SectionCard } from "@/components/ui-kit/section-card";

import { cn } from "cn";

import { evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";
import { selectClassName } from "./form-styles";
import { orderSelectedTypes } from "./sprint-wizard-assignments";
import {
  chosenFormOption,
  type SprintWizardFormChoices,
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
};

export function SprintWizardFormsStep({ types, options, choices, onChange }: SprintWizardFormsStepProps) {
  const selected = orderSelectedTypes(types);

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
                  {chosen?.previewHref ? (
                    <a
                      href={chosen.previewHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      <Eye aria-hidden="true" />
                      Önizle
                      <span className="sr-only">: {chosen.label} (yeni sekmede açılır)</span>
                    </a>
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
