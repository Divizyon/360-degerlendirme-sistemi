// "<Dönem> takvimi" card at the bottom of the overview page (Efe rev42): the
// period's stages as one strip. Past stages are a filled grey bar, the current
// one is highlighted (aria-current="step"), coming ones are dark. Side by side
// from md up, one under the other on phones. No hooks, so it renders on the
// server and inside the client overview alike.
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import type { MilestoneState, TimelineStep } from "./period-milestones";

const BAR_CLASS: Record<MilestoneState, string> = {
  past: "bg-[var(--border-strong)]",
  current: "bg-[var(--accent-default)] ring-2 ring-[var(--accent-subtle)]",
  future: "bg-[var(--bg-inverse)]",
};

const STATE_LABEL: Record<MilestoneState, string> = {
  past: "Tamamlandı",
  current: "Şu an",
  future: "Gelecek",
};

export function PeriodTimelineCard({
  periodTitle,
  steps,
  orientation = "strip",
}: {
  periodTitle: string;
  steps: readonly TimelineStep[];
  /** Efe (22 Ara, UI/UX revizesi): "vertical" keeps the stages one under the other at every width (overview side column). */
  orientation?: "strip" | "vertical";
}) {
  const vertical = orientation === "vertical";
  if (steps.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{periodTitle} takvimi</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className={cn("grid gap-4", !vertical && "md:auto-cols-fr md:grid-flow-col md:gap-1.5")}>
          {steps.map((step, index) => (
            <li
              key={`${index}-${step.title}`}
              aria-current={step.state === "current" ? "step" : undefined}
              className={cn("flex gap-3", !vertical && "md:flex-col md:gap-2.5")}
            >
              <span
                aria-hidden="true"
                className={cn("w-1.5 shrink-0 rounded-full", !vertical && "md:h-2 md:w-full", BAR_CLASS[step.state])}
              />
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-sm font-semibold",
                    step.state === "past" ? "text-[var(--text-secondary)]" : "text-[var(--text-primary)]",
                    step.state === "current" && "text-[var(--accent-text)]",
                  )}
                >
                  {step.title}
                  <span className="sr-only"> ({STATE_LABEL[step.state]})</span>
                </p>
                {step.dateLabel && (
                  <p className="text-sm text-[var(--text-secondary)] tabular-nums">{step.dateLabel}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
