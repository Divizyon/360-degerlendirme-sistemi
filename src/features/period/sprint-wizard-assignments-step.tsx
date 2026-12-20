// Sprint wizard, step 3: the "Atamalar" card (042 EK 2, task 043). One divided
// row per selected type (icon, name, rule text; peer has the 2 | 3 | 4 segment),
// then the estimated counts per sprint. The Back / Continue row is the wizard's.
// No hooks: the wizard (a Client Component) owns peerCount and passes the handler.
import { SectionCard } from "@/components/ui-kit/section-card";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { cn } from "cn";

import { evaluationTypeOf } from "./evaluation-types";
import {
  ASSIGNMENT_RULE_TEXTS,
  estimateSprintAssignments,
  SPRINT_WIZARD_PEER_COUNTS,
  type SprintWizardPeerCount,
  type SprintWizardSprint,
} from "./sprint-wizard-assignments";

export const ASSIGNMENTS_STEP_TITLE = "Atamalar";
export const ASSIGNMENTS_STEP_DESCRIPTION =
  "Atamalar ekip üyeliğinden oluşur. Kişi bazında değişikliği taslakta yaparsın.";

export type SprintWizardAssignmentsStepProps = {
  /** Selected sprints with their head counts (best with `squads`). */
  sprints: readonly SprintWizardSprint[];
  /** Selected evaluation type keys (EVALUATION_TYPES keys); shown in display order. */
  types: readonly string[];
  peerCount: SprintWizardPeerCount;
  onPeerCountChange: (peerCount: SprintWizardPeerCount) => void;
};

export function SprintWizardAssignmentsStep({
  sprints,
  types,
  peerCount,
  onPeerCountChange,
}: SprintWizardAssignmentsStepProps) {
  const estimate = estimateSprintAssignments({ sprints, types, peerCount });

  return (
    <SectionCard as="h2" title={ASSIGNMENTS_STEP_TITLE} description={ASSIGNMENTS_STEP_DESCRIPTION}>
      {estimate.types.length > 0 ? (
        <ul className="flex flex-col divide-y divide-[var(--border-default)] border-y border-[var(--border-default)]">
          {estimate.types.map((key) => {
            const type = evaluationTypeOf(key);
            const Icon = type.icon;
            const isPeer = key === "teammate";
            return (
              <li
                key={key}
                data-slot="assignment-rule"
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
                  {isPeer ? (
                    <span className="text-sm text-[var(--text-secondary)]">{ASSIGNMENT_RULE_TEXTS[key]}</span>
                  ) : null}
                </span>
                {isPeer ? (
                  <span role="group" aria-label="Kişi başına ekip arkadaşı sayısı" className={SEGMENTED_RAIL_CLASS}>
                    {SPRINT_WIZARD_PEER_COUNTS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={count === peerCount}
                        className={segmentedButtonClass(count === peerCount, "tabular-nums")}
                        onClick={() => onPeerCountChange(count)}
                      >
                        {count}
                      </button>
                    ))}
                  </span>
                ) : (
                  <span className="text-sm text-[var(--text-secondary)]">{ASSIGNMENT_RULE_TEXTS[key]}</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {estimate.types.length > 0 && estimate.rows.length > 0 ? (
        <Table>
          <caption className="sr-only">Sprint ve tür başına tahmini değerlendirme sayısı</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Sprint</TableHead>
              {estimate.types.map((key) => (
                <TableHead key={key} scope="col" numeric>
                  {evaluationTypeOf(key).label}
                </TableHead>
              ))}
              <TableHead scope="col" numeric>
                Toplam
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {estimate.rows.map((row) => (
              <TableRow key={row.sprintId}>
                <TableHead scope="row" className="font-semibold">
                  {row.sprintName}
                </TableHead>
                {estimate.types.map((key) => (
                  <TableCell key={key} numeric>
                    {row.counts[key] ?? 0}
                  </TableCell>
                ))}
                <TableCell numeric className="font-semibold">{row.total}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </SectionCard>
  );
}
