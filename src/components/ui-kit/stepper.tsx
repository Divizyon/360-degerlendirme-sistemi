import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

type StepperProps = {
  steps: readonly string[];
  /** 1-based index of the current active step. Steps before it show as done. */
  currentStep: number;
  label?: string;
  className?: string;
};

/** Horizontal progress stepper (prototype `.stepper`). */
export function Stepper({ steps, currentStep, label = "Adımlar", className }: StepperProps) {
  return (
    <ol aria-label={label} className={cn("flex items-center gap-0", className)}>
      {steps.map((stepLabel, index) => {
        const stepNumber = index + 1;
        const done = stepNumber < currentStep;
        const active = stepNumber === currentStep;
        return (
          <li key={stepLabel} className="flex min-w-0 flex-1 items-center first:flex-none">
            {index > 0 && (
              <div
                aria-hidden="true"
                className={cn(
                  "mx-2.5 h-0.5 flex-1 rounded-full transition-colors sm:mx-3.5",
                  done || active ? "bg-[var(--bg-inverse)]" : "bg-[var(--bg-muted)]",
                )}
              />
            )}
            <div className="flex shrink-0 items-center gap-2.5">
              <span
                aria-current={active ? "step" : undefined}
                className={cn(
                  "grid size-[30px] place-items-center rounded-full text-xs font-semibold tabular-nums transition-all",
                  done
                    ? "bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
                    : active
                      ? "bg-[var(--accent-default)] text-[var(--text-on-accent)] ring-4 ring-[color-mix(in_srgb,var(--accent-default)_25%,transparent)]"
                      : "bg-[var(--bg-muted)] text-[var(--text-secondary)]",
                )}
              >
                {done ? <Check aria-hidden="true" className="size-3.5" /> : stepNumber}
              </span>
              <span
                className={cn(
                  "hidden text-sm font-semibold sm:inline",
                  active || done ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
                )}
              >
                {stepLabel}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
