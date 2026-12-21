// Saving the sprint wizard (042 EK 4) with the existing Server Actions, passed
// in so the order and the result text can be unit tested:
// - "Taslak kaydet": createPeriodAction for every planned sprint × squad.
// - "Formları gönder": the same, then generatePeriodAssignmentsAction and
//   startPeriodAction (draft → active) for each new period. The start keeps its
//   own checks (questions ready, assignments present); a refusal is listed.
// - "Soru seç" (Efe, 21 Ara): the picked bank questions are copied into each new
//   period right after it is made (still a draft), before assignments and start.
// - Puan ağırlıkları (Efe, 21 Ara): then the type and question weights are written
//   into the same draft period.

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
import type { SprintWizardWeightsInput } from "./sprint-wizard-weights";

export type SaveMode = "draft" | "send";

export interface SprintWizardSaveDeps {
  createPeriod(input: PeriodFormValues): Promise<CreatePeriodResult>;
  generateAssignments(periodId: string): Promise<ActionResult<unknown>>;
  startPeriod(periodId: string): Promise<ActionResult<unknown>>;
  /** Copies bank questions into a draft period (at most MAX_QUESTIONS_PER_COPY per call). */
  addQuestions?(input: { periodId: string; bankQuestionIds: string[] }): Promise<ActionResult<unknown>>;
  /** Writes the scoring weights into a draft period after its questions are copied. */
  saveWeights?(periodId: string, input: SprintWizardWeightsInput): Promise<ActionResult<unknown>>;
}

/** The bank copy takes at most 50 questions per call (question-bank/add-to-period.ts). */
export const MAX_QUESTIONS_PER_COPY = 50;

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
    /** Bank questions to copy into every new period ("Seçilen sorular"). */
    questionIds?: readonly string[];
    /** Type and question weights for every new period (Kontrol step). */
    weights?: SprintWizardWeightsInput;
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

    const copied = await copyQuestions(created.periodId, input.questionIds ?? [], deps);
    if (!copied.ok) {
      // The period stays a draft without the picked questions; it is not started.
      outcome.problems.push(`${pairName(pair)}: ${copied.message}`);
      continue;
    }
    if (input.weights && deps.saveWeights) {
      const weighted = await deps.saveWeights(created.periodId, input.weights);
      if (!weighted.ok) {
        // Same as a failed copy: the period stays a draft and is not started.
        outcome.problems.push(`${pairName(pair)}: ${weighted.message}`);
        continue;
      }
    }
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

async function copyQuestions(
  periodId: string,
  ids: readonly string[],
  deps: SprintWizardSaveDeps,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (ids.length === 0 || !deps.addQuestions) return { ok: true };
  for (let start = 0; start < ids.length; start += MAX_QUESTIONS_PER_COPY) {
    const result = await deps.addQuestions({ periodId, bankQuestionIds: ids.slice(start, start + MAX_QUESTIONS_PER_COPY) });
    if (!result.ok) return { ok: false, message: result.message };
  }
  return { ok: true };
}

/** Headline of the result box. */
export function saveOutcomeSummary(outcome: SaveOutcome, mode: SaveMode): string {
  const parts = [`${outcome.created.length} taslak dönem oluşturuldu.`];
  if (mode === "send") parts.push(`${outcome.started.length} dönem başlatıldı, formlar gönderildi.`);
  if (outcome.conflicts.length > 0) parts.push(`${outcome.conflicts.length} squad'ın dönemi zaten açık, atlandı.`);
  return parts.join(" ");
}
