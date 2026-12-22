// One evaluation type row (prototype "Bu sprintin değerlendirmeleri"): icon
// tile, type name and direction on the left, progress bar and "x / y" on the
// right, chevron at the end. The whole row is a link. Server component.
import Link from "next/link";
import { ChevronRight, ClipboardCheck, type LucideIcon } from "lucide-react";

import { MeterBar } from "@/components/ui-kit/meter-bar";

import { cn } from "cn";

import {
  EVALUATION_TYPES,
  evaluationTypeIconClass,
  type EvaluationTypeKey,
  type EvaluationTypeRowData,
} from "./evaluation-types";

/**
 * @deprecated Use `EVALUATION_TYPES[].icon` (evaluation-types.ts). Kept so the
 * period list cards keep compiling; keyed by the forward rater_type value.
 */
export const EVALUATION_TYPE_ICONS: Readonly<
  Record<"progress_survey" | "self" | "teammate" | "lead" | "technical_lead" | "mentor" | "program_team", LucideIcon>
> = {
  progress_survey: iconOf("progress_survey"),
  self: iconOf("self"),
  teammate: iconOf("teammate"),
  lead: iconOf("lead"),
  technical_lead: iconOf("technical"),
  mentor: iconOf("mentor"),
  program_team: ClipboardCheck,
};

function iconOf(key: EvaluationTypeKey): LucideIcon {
  return EVALUATION_TYPES.find((type) => type.key === key)?.icon ?? ClipboardCheck;
}

export type EvaluationTypeRowProps = {
  icon: LucideIcon;
  /** Icon tile colour classes (`evaluationTypeIconClass`); a neutral tile without it. */
  iconClassName?: string;
  label: string;
  description: string;
  completed: number;
  assigned: number;
  href: string;
};

export function EvaluationTypeRow({
  icon: Icon,
  iconClassName,
  label,
  description,
  completed,
  assigned,
  href,
}: EvaluationTypeRowProps) {
  const percent = assigned === 0 ? 0 : Math.round((completed / assigned) * 100);

  return (
    <Link
      href={href}
      className="group flex min-h-11 items-center gap-3 px-1 py-3 transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-[var(--radius-card)] [&_svg]:size-5",
          iconClassName ?? "bg-[var(--bg-page)] text-[var(--text-primary)]",
        )}
      >
        <Icon />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold text-[var(--text-primary)]">{label}</span>
        <span className="truncate text-sm text-[var(--text-secondary)]">{description}</span>
      </span>
      <span className="flex w-[120px] shrink-0 flex-col items-end gap-1.5">
        {/* Decorative: the numbers next to it carry the same information. */}
        <MeterBar size="sm" percent={percent} color="var(--text-primary)" />
        <span className="text-sm text-[var(--text-secondary)] tabular-nums">
          {completed} / {assigned}
          <span className="sr-only"> tamamlandı</span>
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/** The rows of a card, divided by thin lines; `hrefFor` gives each row's link. */
export function EvaluationTypeList({
  rows,
  hrefFor,
}: {
  rows: readonly EvaluationTypeRowData[];
  hrefFor: (key: EvaluationTypeKey) => string;
}) {
  return (
    <ul className="flex flex-col divide-y divide-[var(--border-default)]">
      {rows.map((row) => (
        <li key={row.key}>
          <EvaluationTypeRow
            icon={iconOf(row.key)}
            iconClassName={evaluationTypeIconClass(row.key)}
            label={row.label}
            description={row.description}
            completed={row.completed}
            assigned={row.assigned}
            href={hrefFor(row.key)}
          />
        </li>
      ))}
    </ul>
  );
}
