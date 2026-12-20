// Saving the sprint wizard (042 EK 4) with the existing Server Actions, passed
// in so the order and the result text can be unit tested:
// - "Taslak kaydet": createPeriodAction for every planned sprint × squad.
// - "Formları gönder": the same, then generatePeriodAssignmentsAction and
//   startPeriodAction (draft → active) for each new period. The start keeps its
//   own checks (questions ready, assignments present); a refusal is listed.

import type { ActionResult } from "@/lib/action-result";

import type { CreatePeriodResult } from "./create-period";
import type { EvaluationTypeKey } from "./evaluation-types";
import {
  buildSavePlan,
  periodInputFor,
  type PlannedPeriod,
  type WizardSprint,
} from "./sprint-wizard";
import type { SprintWizardSchedule } from "./sprint-wizard-schedule";
import type { PeriodFormValues } from "./schemas";

export type SaveMode = "draft" | "send";

export interface SprintWizardSaveDeps {
  createPeriod(input: PeriodFormValues): Promise<CreatePeriodResult>;
  generateAssignments(periodId: string): Promise<ActionResult<unknown>>;
  startPeriod(periodId: string): Promise<ActionResult<unknown>>;
}

export type SaveOutcome = {
  created: (PlannedPeriod & { periodId: string })[];
  started: (PlannedPeriod & { periodId: string })[];
  /** Pairs found open while saving (someone else created them meanwhile). */
  conflicts: PlannedPeriod[];
  /** "Sprint · Squad: message" lines. */
  problems: string[];
};

function pairName(pair: PlannedPeriod): string {
  return `${pair.sprintName} · ${pair.teamName}`;
}

export async function saveSprintWizard(
  input: {
    sprints: readonly WizardSprint[];
    types: readonly EvaluationTypeKey[];
    peerCount: number;
    schedule: Pick<SprintWizardSchedule, "startsOn" | "endsOn">;
    mode: SaveMode;
  },
  deps: SprintWizardSaveDeps,
): Promise<SaveOutcome> {
  const outcome: SaveOutcome = { created: [], started: [], conflicts: [], problems: [] };

  // One by one: each period is its own Server Action call with its own checks.
  for (const pair of buildSavePlan(input.sprints).create) {
    const result = await deps.createPeriod(periodInputFor(pair, input.types, input.peerCount, input.schedule));
    if (!result.ok) {
      if ("existingPeriodId" in result && result.existingPeriodId) outcome.conflicts.push(pair);
      else outcome.problems.push(`${pairName(pair)}: ${result.message}`);
      continue;
    }
    const created = { ...pair, periodId: result.data.id };
    outcome.created.push(created);
    if (input.mode === "draft") continue;

    const generated = await deps.generateAssignments(created.periodId);
    if (!generated.ok) {
      outcome.problems.push(`${pairName(pair)}: ${generated.message}`);
      continue;
    }
    const started = await deps.startPeriod(created.periodId);
    if (started.ok) outcome.started.push(created);
    else outcome.problems.push(`${pairName(pair)}: ${started.message}`);
  }
  return outcome;
}

/** Headline of the result box. */
export function saveOutcomeSummary(outcome: SaveOutcome, mode: SaveMode): string {
  const parts = [`${outcome.created.length} taslak dönem oluşturuldu.`];
  if (mode === "send") parts.push(`${outcome.started.length} dönem başlatıldı, formlar gönderildi.`);
  if (outcome.conflicts.length > 0) parts.push(`${outcome.conflicts.length} squad'ın dönemi zaten açık, atlandı.`);
  return parts.join(" ");
}
