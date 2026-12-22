// Sprint wizard, step 3: the "Atamalar" card (042 EK 2, task 043). One divided
// row per selected type (icon, name, rule text; peer has a number field, Efe 21 Ara),
// then the estimated counts per sprint. The Back / Continue row is the wizard's.
// No hooks: the wizard (a Client Component) owns the typed count and passes the handler.
import { TriangleAlert } from "lucide-react";

import { SectionCard } from "@/components/ui-kit/section-card";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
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
import { MAX_PEER_COUNT, MIN_PEER_COUNT } from "./schemas";
import {
  ASSIGNMENT_RULE_TEXTS,
  estimateSprintAssignments,
  parseSprintWizardPeerCount,
  peerCountMismatches,
  sprintWizardPeerCountError,
  sprintWizardPeerWarning,
  type SprintWizardSprint,
} from "./sprint-wizard-assignments";

const PEER_COUNT_INPUT_ID = "sprint-wizard-peer-count";

export const ASSIGNMENTS_STEP_TITLE = "Atamalar";
export const ASSIGNMENTS_STEP_DESCRIPTION =
  "Atamalar ekip üyeliğinden oluşur. Kişi bazında değişikliği taslakta yaparsın.";

export type SprintWizardAssignmentsStepProps = {
  /** Selected sprints with their head counts (best with `squads`). */
  sprints: readonly SprintWizardSprint[];
  /** Selected evaluation type keys (EVALUATION_TYPES keys); shown in display order. */
  types: readonly string[];
  /** The typed "Akran" count, as in the field (may be invalid while typing). */
  peerCountText: string;
  onPeerCountTextChange: (text: string) => void;
  /** Last valid count: the estimate uses it while the field has an error. */
  peerCount: number;
};

export function SprintWizardAssignmentsStep({
  sprints,
  types,
  peerCountText,
  onPeerCountTextChange,
  peerCount,
}: SprintWizardAssignmentsStepProps) {
  const estimate = estimateSprintAssignments({ sprints, types, peerCount });
  const peerCountError = sprintWizardPeerCountError(peerCountText);
  const typedPeerCount = parseSprintWizardPeerCount(peerCountText);
  // Efe (21 Ara): a count larger than a squad is allowed; warn and name the squads.
  const peerWarning =
    typedPeerCount === null ? null : sprintWizardPeerWarning(peerCountMismatches(sprints, typedPeerCount), typedPeerCount);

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
                  <Input
                    id={PEER_COUNT_INPUT_ID}
                    type="number"
                    inputMode="numeric"
                    min={MIN_PEER_COUNT}
                    max={MAX_PEER_COUNT}
                    step={1}
                    aria-label="Kişi başına ekip arkadaşı sayısı"
                    aria-invalid={peerCountError ? true : undefined}
                    aria-describedby={peerCountError ? `${PEER_COUNT_INPUT_ID}-error` : undefined}
                    className="w-20 tabular-nums"
                    value={peerCountText}
                    onChange={(event) => onPeerCountTextChange(event.target.value)}
                  />
                ) : (
                  <span className="text-sm text-[var(--text-secondary)]">{ASSIGNMENT_RULE_TEXTS[key]}</span>
                )}
                {isPeer && peerCountError ? (
                  <StatusMessage variant="error" id={`${PEER_COUNT_INPUT_ID}-error`} className="basis-full">
                    {peerCountError}
                  </StatusMessage>
                ) : null}
                {isPeer && peerWarning ? (
                  <p
                    data-slot="peer-count-warning"
                    className="flex basis-full items-start gap-2.5 rounded-[var(--radius-card)] border border-[var(--border-strong)] p-4 text-sm text-[var(--text-primary)]"
                  >
                    <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    {peerWarning}
                  </p>
                ) : null}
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
