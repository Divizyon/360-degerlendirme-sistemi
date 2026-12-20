// Sprint wizard, step 5: the "Açılış ve bitiş tarihi" card (042 EK 3, task 044).
// Two date fields side by side, then two selectable full-width option rows
// (checkbox top right). The Back / Continue row is the wizard's.
// No hooks: the wizard (a Client Component) owns the schedule and the errors.
import { Input } from "@/components/ui/input";
import { SectionCard } from "@/components/ui-kit/section-card";

import { cn } from "cn";

import type { SprintWizardSchedule, SprintWizardScheduleErrors } from "./sprint-wizard-schedule";

export const SCHEDULE_STEP_TITLE = "Açılış ve bitiş tarihi";

const SCHEDULE_OPTIONS = [
  {
    key: "autoSend",
    title: "Açılış gününde otomatik gönder",
    description: "Kapalıysa taslakta bekler, elle gönderirsin",
  },
  {
    key: "sendReminders",
    title: "Hatırlatma gönder",
    description: "Açılışta ve son gün sabahı, yalnız eksiği olanlara",
  },
] as const satisfies readonly { key: keyof SprintWizardSchedule; title: string; description: string }[];

export type SprintWizardScheduleStepProps = {
  /** Start with defaultScheduleForSprints(selected sprints). */
  schedule: SprintWizardSchedule;
  onChange: (schedule: SprintWizardSchedule) => void;
  /** validateSchedule(schedule) once the user tries to continue; nothing shown without it. */
  errors?: SprintWizardScheduleErrors;
};

export function SprintWizardScheduleStep({ schedule, onChange, errors = {} }: SprintWizardScheduleStepProps) {
  const dateFields = [
    { key: "startsOn", id: "sprint-wizard-starts-on", label: "Açılış", error: errors.startsOn },
    { key: "endsOn", id: "sprint-wizard-ends-on", label: "Bitiş", error: errors.endsOn },
  ] as const;

  return (
    <SectionCard as="h2" title={SCHEDULE_STEP_TITLE}>
      <div className="grid gap-5 sm:grid-cols-2">
        {dateFields.map((field) => {
          const errorId = `${field.id}-error`;
          return (
            <div key={field.key} className="flex flex-col gap-2">
              <label htmlFor={field.id} className="text-sm font-semibold text-[var(--text-primary)]">
                {field.label}
              </label>
              <Input
                id={field.id}
                type="date"
                lang="tr"
                required
                value={schedule[field.key]}
                min={field.key === "endsOn" && schedule.startsOn ? schedule.startsOn : undefined}
                aria-invalid={field.error ? true : undefined}
                aria-describedby={field.error ? errorId : undefined}
                onChange={(event) => onChange({ ...schedule, [field.key]: event.target.value })}
              />
              {field.error ? (
                <p id={errorId} className="text-sm text-[var(--status-error-fg)]">
                  {field.error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-3">
        {SCHEDULE_OPTIONS.map((option) => {
          const checked = schedule[option.key];
          const id = `sprint-wizard-${option.key}`;
          return (
            <label
              key={option.key}
              htmlFor={id}
              data-slot="schedule-option"
              data-selected={checked || undefined}
              className={cn(
                "flex min-h-11 cursor-pointer items-start justify-between gap-4 rounded-[var(--radius-card)] border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent-default)]",
                checked
                  ? "border-[var(--border-strong)] bg-[var(--accent-subtle)]"
                  : "border-[var(--border-card)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted)]",
              )}
            >
              <span className="flex flex-col gap-0.5">
                <span className="font-semibold text-[var(--text-primary)]">{option.title}</span>
                <span id={`${id}-description`} className="text-sm text-[var(--text-secondary)]">
                  {option.description}
                </span>
              </span>
              <input
                id={id}
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-[var(--bg-inverse)] focus-visible:outline-none"
                checked={checked}
                aria-describedby={`${id}-description`}
                onChange={(event) => onChange({ ...schedule, [option.key]: event.target.checked })}
              />
            </label>
          );
        })}
      </div>
    </SectionCard>
  );
}
