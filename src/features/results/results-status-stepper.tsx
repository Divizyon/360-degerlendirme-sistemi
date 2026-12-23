// Efe (23 Ara): the results page's status as one stepper: Hesaplandı → Onaylandı → Yayımlandı, each done
// step with a tick in the success colour and its date (and the approver), the next ones neutral.
// Horizontal from sm up, vertical on phones. Only shows; the actions stay where they were (results-view).
import { CircleCheck, Circle } from "lucide-react";
import { cn } from "cn";

export type ResultStep = {
  key: "computed" | "approved" | "published";
  label: string;
  /** Date, time, approver; null while the step is not done. */
  detail: string | null;
  done: boolean;
};

export function ResultsStatusStepper({ steps }: { steps: readonly ResultStep[] }) {
  return (
    <ol aria-label="Sonuç durumu" data-results-stepper="" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-0">
      {steps.map((step, index) => {
        const Icon = step.done ? CircleCheck : Circle;
        return (
          <li key={step.key} data-step={step.key} data-done={step.done ? "true" : "false"} className="flex items-center">
            {index > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  "mx-3 hidden h-px w-8 sm:block",
                  step.done ? "bg-[var(--status-success-fg)]" : "bg-[var(--border-default)]",
                )}
              />
            )}
            <span className="flex items-center gap-2 text-sm">
              <Icon
                aria-hidden="true"
                className={cn("size-5 shrink-0", step.done ? "text-[var(--status-success-fg)]" : "text-[var(--text-secondary)]")}
              />
              <span className={cn("font-semibold", step.done ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]")}>
                {step.label}
              </span>
              {step.detail ? (
                <span className="text-[var(--text-secondary)] tabular-nums">({step.detail})</span>
              ) : (
                <span className="sr-only">(bekliyor)</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
