// "Sprint değerlendirmesi oluştur" wizard (042 EK 1–4): pure rules only.
// The wizard creates one draft system period per selected sprint × squad with
// the existing createPeriodAction; nothing here talks to the database.
//
// Types: the six rows of evaluation-types.ts. Only Öz, Akran and Mentor exist
// in the real schema (relation groups of schemas.ts); İlerleme anketi, Lead and
// Teknik are local prototype values (task 028), so they are shown and counted
// but not saved ("yalnız önizleme").
// The estimate comes from sprint-wizard-assignments.ts (task 043), the dates
// from sprint-wizard-schedule.ts (task 044).

import {
  CheckCircle2,
  CircleDashed,
  CircleHelp,
  Clock,
  Lock,
  PencilLine,
  type LucideIcon,
} from "lucide-react";

import { joinLabelParts } from "./label-parts";
import { roundText } from "./period-round-label";
import { EVALUATION_TYPES, type EvaluationTypeKey } from "./evaluation-types";
import { commonStatus } from "./period-overview-table";
import type { PeriodListStatus } from "./period-status";
import { shortIterationName } from "./period-detail";
import { MIN_PEER_COUNT, type PeriodFormValues, type PeriodRelationGroup } from "./schemas";
import { estimateSprintAssignments, type SprintWizardSprint } from "./sprint-wizard-assignments";
import {
  formatScheduleRange,
  scheduleToPeriodDateTimes,
  validateSchedule,
  type SprintWizardSchedule,
} from "./sprint-wizard-schedule";

// ---------------------------------------------------------------- steps

export const SPRINT_WIZARD_STEPS = [
  { id: "sprints", label: "Sprint", title: "Sprintler" },
  { id: "types", label: "Türler", title: "Değerlendirme türleri" },
  { id: "assignments", label: "Atamalar", title: "Atamalar" },
  { id: "forms", label: "Formlar", title: "Formlar" },
  { id: "schedule", label: "Takvim", title: "Açılış ve bitiş tarihi" },
  { id: "review", label: "Kontrol", title: "Özet" },
] as const;

export type SprintWizardStepId = (typeof SPRINT_WIZARD_STEPS)[number]["id"];

export const SPRINT_WIZARD_TITLE = "Sprint değerlendirmesi oluştur";

export const LAST_SPRINT_WIZARD_STEP = SPRINT_WIZARD_STEPS.length - 1;

/** Index of a step, clamped to the wizard. */
export function clampStepIndex(index: number): number {
  return Math.min(Math.max(index, 0), LAST_SPRINT_WIZARD_STEP);
}

export const CONTINUE_MESSAGES = {
  noSprint: "En az bir sprint seçin.",
  noType: "En az bir değerlendirme türü seçin.",
} as const;

type StepInput = {
  sprintIds: readonly number[];
  types: readonly string[];
  schedule: Pick<SprintWizardSchedule, "startsOn" | "endsOn">;
  now?: Date;
};

/**
 * Why "Devam et" cannot move on from this step, or null. Sprint and Türler
 * keep the button disabled; Takvim shows the date errors (validateSchedule).
 */
export function continueBlocker(stepId: SprintWizardStepId, input: StepInput): string | null {
  if (stepId === "sprints" && input.sprintIds.length === 0) return CONTINUE_MESSAGES.noSprint;
  if (stepId === "types" && input.types.length === 0) return CONTINUE_MESSAGES.noType;
  if (stepId === "schedule") return Object.values(validateSchedule(input.schedule, input.now))[0] ?? null;
  return null;
}

/** Step after "Devam et": the next one, or the same while blocked. */
export function nextStepIndex(index: number, input: StepInput): number {
  const step = SPRINT_WIZARD_STEPS[clampStepIndex(index)];
  return continueBlocker(step.id, input) === null ? clampStepIndex(index + 1) : clampStepIndex(index);
}

// ---------------------------------------------------------------- data

/** A squad of a sprint, with what the estimate needs. */
export type WizardSquad = {
  teamId: number;
  teamName: string;
  /** Active `uye` members of the squad (ortak.squad_members); leads included. */
  participantCount: number;
  /** Squad leads (from the sprint's existing period; 0 without one). */
  leadCount: number;
  mentorNames: string[];
  /**
   * System periods of the squad in this sprint, in any status. Several evaluations per
   * sprint (Efe, 21 Ara): the squad is never skipped; the new period is the next round.
   */
  existingCount: number;
  /** Of those, the draft or active ones: the new one opens next to them (warned). */
  openCount: number;
  /** Round the new period gets: the highest existing round + 1 (1 without any). */
  nextRound: number;
};

export type WizardSprint = {
  id: number;
  name: string;
  /** "SPR-01": the sprint's number in its program period. */
  code: string;
  /** "Sprint 1 · Divizyon Günlüğü": the title of the period the wizard creates (042 EK 8). */
  displayName: string;
  startsOn: string | null;
  endsOn: string | null;
  status: SprintCardStatus;
  squads: WizardSquad[];
};

/** "SPR-01" from the sprint's number (sprint-ordinal.ts); "SPR" without one. */
export function sprintCode(ordinal: number | null): string {
  return ordinal === null ? "SPR" : `SPR-${String(ordinal).padStart(2, "0")}`;
}

export function sprintParticipantCount(sprint: Pick<WizardSprint, "squads">): number {
  return sprint.squads.reduce((sum, squad) => sum + squad.participantCount, 0);
}

/**
 * User (20 Ara, 042 EK 8): a sprint is its own squad. "Sprint 1 · Divizyon
 * Günlüğü" covers only squad "Divizyon Günlüğü": the squad whose name equals
 * the sprint name. When no squad matches, all of the sprint's squads (the old
 * behaviour). The estimate, the review and saving all use this scope.
 */
export function ownSquads(sprint: Pick<WizardSprint, "name" | "squads">): WizardSquad[] {
  const key = sprint.name.trim().toLocaleLowerCase("tr");
  const own = sprint.squads.filter((squad) => squad.teamName.trim().toLocaleLowerCase("tr") === key);
  return own.length > 0 ? own : [...sprint.squads];
}

/** Participants of the sprint's own squad (the card's "N katılımcı"). */
export function sprintOwnParticipantCount(sprint: Pick<WizardSprint, "name" | "squads">): number {
  return sprintParticipantCount({ squads: ownSquads(sprint) });
}

export function sprintMentorNames(sprint: Pick<WizardSprint, "squads">): string[] {
  const names = new Set(sprint.squads.flatMap((squad) => squad.mentorNames));
  return [...names].sort((a, b) => a.localeCompare(b, "tr"));
}

/** "SPR-01 · 46 katılımcı · Mentor: Ayşe Kaya, Can Demir" (no mentor part without one). */
export function sprintCardDetail(sprint: WizardSprint): string {
  const mentors = sprintMentorNames(sprint);
  return [
    sprint.code,
    `${sprintParticipantCount(sprint)} katılımcı`,
    mentors.length > 0 ? `Mentor: ${mentors.join(", ")}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");
}

// ---------------------------------------------------------------- status pill

/** The shared status of a sprint's squad periods, or "none" without a period. */
export type SprintCardStatus = PeriodListStatus | "none";

export function sprintCardStatus(periodStatuses: readonly PeriodListStatus[]): SprintCardStatus {
  return periodStatuses.length === 0 ? "none" : commonStatus(periodStatuses);
}

export type SprintStatusPill = {
  label: string;
  icon: LucideIcon;
  /** light: inverse colours (open) · dark: muted fill · outline: border only. */
  tone: "light" | "dark" | "outline";
};

const SPRINT_STATUS_PILLS: Record<SprintCardStatus, SprintStatusPill> = {
  active: { label: "Dolduruluyor", icon: Lock, tone: "light" },
  draft: { label: "Taslak", icon: PencilLine, tone: "dark" },
  // Closed (or approved) but the results are not published yet.
  closed: { label: "Sonuç paylaşılmadı", icon: Clock, tone: "outline" },
  approved: { label: "Sonuç paylaşılmadı", icon: Clock, tone: "outline" },
  published: { label: "Sonuç paylaşıldı", icon: CheckCircle2, tone: "outline" },
  none: { label: "Oluşturulmadı", icon: CircleDashed, tone: "outline" },
  unknown: { label: "Bilinmiyor", icon: CircleHelp, tone: "outline" },
};

export function sprintStatusPill(status: SprintCardStatus): SprintStatusPill {
  return SPRINT_STATUS_PILLS[status] ?? SPRINT_STATUS_PILLS.unknown;
}

// ---------------------------------------------------------------- selection

export const ALL_EVALUATION_TYPE_KEYS: readonly EvaluationTypeKey[] = EVALUATION_TYPES.map((type) => type.key);

/** Adds or removes `value`, keeping the order of `order`. */
export function toggleSelection<T>(selected: readonly T[], value: T, order: readonly T[]): T[] {
  const next = new Set(selected);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return order.filter((item) => next.has(item));
}

/** "Tümünü seç" / "Seçimi kaldır" (042 EK 9): all selected → none, otherwise all. */
export function isAllSelected<T>(selected: readonly T[], all: readonly T[]): boolean {
  return all.length > 0 && all.every((item) => selected.includes(item));
}

export function toggleAllSelection<T>(selected: readonly T[], all: readonly T[]): T[] {
  return isAllSelected(selected, all) ? [] : [...all];
}

export function selectAllLabel(allSelected: boolean): string {
  return allSelected ? "Seçimi kaldır" : "Tümünü seç";
}

/** Types saved by the real schema (relation groups of schemas.ts). */
const RELATION_GROUP_OF_TYPE: Partial<Record<EvaluationTypeKey, PeriodRelationGroup>> = {
  self: "self",
  teammate: "peer",
  mentor: "mentor",
};

export function relationGroupsOfTypes(types: readonly EvaluationTypeKey[]): PeriodRelationGroup[] {
  return types.flatMap((type) => {
    const group = RELATION_GROUP_OF_TYPE[type];
    return group ? [group] : [];
  });
}

/** Selected types that are not in the real schema (shown, not saved). */
export function previewOnlyTypes(types: readonly EvaluationTypeKey[]): EvaluationTypeKey[] {
  return types.filter((type) => RELATION_GROUP_OF_TYPE[type] === undefined);
}

export function evaluationTypeLabels(types: readonly EvaluationTypeKey[]): string[] {
  return EVALUATION_TYPES.filter((type) => types.includes(type.key)).map((type) => type.label);
}

// ---------------------------------------------------------------- estimate

/** The sprints in the shape of the assignments estimate (task 043), own squad only (EK 8). */
export function toAssignmentSprints(sprints: readonly WizardSprint[]): SprintWizardSprint[] {
  return sprints.map((sprint) => {
    const squads = ownSquads(sprint).map((squad) => ({
      participantCount: squad.participantCount,
      leadCount: squad.leadCount,
      mentorCount: squad.mentorNames.length,
    }));
    return {
      id: sprint.id,
      name: sprint.name,
      participantCount: squads.reduce((sum, squad) => sum + squad.participantCount, 0),
      leadCount: squads.reduce((sum, squad) => sum + squad.leadCount, 0),
      mentorCount: squads.reduce((sum, squad) => sum + squad.mentorCount, 0),
      squads,
    };
  });
}

/** The "N değerlendirme oluşacak" number: the same estimate as the Atamalar table. */
export function estimateEvaluationCount(
  sprints: readonly WizardSprint[],
  types: readonly EvaluationTypeKey[],
  peerCount: number,
): number {
  return estimateSprintAssignments({ sprints: toAssignmentSprints(sprints), types, peerCount }).grandTotal;
}

/** "128 değerlendirme oluşacak". */
export function evaluationCountText(count: number): string {
  return `${count.toLocaleString("tr-TR")} değerlendirme oluşacak`;
}

// ---------------------------------------------------------------- save plan

export type PlannedPeriod = {
  sprintId: number;
  sprintName: string;
  /**
   * Title of the new period: the sprint and the squad, "Sprint 1 · Marketplace · Çınar", so the
   * squads of one sprint differ (PR #209 review 5); a squad named like the sprint is written once.
   */
  periodTitle: string;
  teamId: number;
  teamName: string;
  /** Round the new period gets ("2. değerlendirme"); the database sets the final one. */
  round: number;
  /** Evaluations the squad already has in this sprint, and how many are still open. */
  existingCount: number;
  openCount: number;
};

export type SavePlan = {
  /** Every sprint × own squad pair: one new draft each, also next to earlier evaluations. */
  create: PlannedPeriod[];
  /** Pairs that already have an evaluation: the new one is its next round (review step). */
  repeats: PlannedPeriod[];
  /** Pairs with an evaluation still open: the new one opens next to it (warned). */
  open: PlannedPeriod[];
};

/** Review line of a pair that already has evaluations: "1 değerlendirme var, 2. değerlendirme oluşturulacak". */
export function repeatNote(pair: Pick<PlannedPeriod, "existingCount" | "round">): string {
  return `${pair.existingCount} değerlendirme var, ${roundText(pair.round)} oluşturulacak`;
}

/** Warning when an evaluation is still open in some of the pairs; null when none is. */
export function openEvaluationWarning(open: readonly Pick<PlannedPeriod, "sprintName" | "teamName">[]): string | null {
  if (open.length === 0) return null;
  const names = open.map((pair) => `${pair.sprintName} · ${pair.teamName}`).join(", ");
  return `Açık (taslak ya da devam eden) bir değerlendirmesi olan squad var: ${names}. Yeni değerlendirme onunla aynı anda açık olacak.`;
}

/** "Sprint 2 · Marketplace · Çınar"; the sprint's own squad (same name as the sprint) is not repeated. */
export function sprintSquadTitle(sprint: Pick<WizardSprint, "name" | "displayName">, teamName: string): string {
  const same = sprint.name.trim().toLocaleLowerCase("tr") === teamName.trim().toLocaleLowerCase("tr");
  return joinLabelParts([sprint.displayName, same ? null : teamName]);
}

export function buildSavePlan(sprints: readonly WizardSprint[]): SavePlan {
  const plan: SavePlan = { create: [], repeats: [], open: [] };
  for (const sprint of sprints) {
    for (const squad of ownSquads(sprint)) {
      const pair: PlannedPeriod = {
        sprintId: sprint.id,
        sprintName: sprint.name,
        periodTitle: sprintSquadTitle(sprint, squad.teamName),
        teamId: squad.teamId,
        teamName: squad.teamName,
        round: squad.nextRound,
        existingCount: squad.existingCount,
        openCount: squad.openCount,
      };
      plan.create.push(pair);
      if (pair.existingCount > 0) plan.repeats.push(pair);
      if (pair.openCount > 0) plan.open.push(pair);
    }
  }
  return plan;
}

export const SAVE_BLOCKER_MESSAGES = {
  noSprint: "En az bir sprint seçin.",
  noRealType:
    "Seçili türlerin hiçbiri bu sürümde kaydedilemiyor. Öz, Akran ya da Mentor türünden en az birini seçin.",
  nothingToCreate: "Seçili sprintlerde değerlendirilecek squad yok.",
  peerTooLow: `Akran sayısı kayıtta en az ${MIN_PEER_COUNT} olabilir (mevcut kural). Atamalar adımında ${MIN_PEER_COUNT} ya da 4 seçin.`,
} as const;

/** Why the draft cannot be saved yet; empty when it can. */
export function saveBlockers(input: {
  sprints: readonly WizardSprint[];
  types: readonly EvaluationTypeKey[];
  peerCount: number;
  schedule: Pick<SprintWizardSchedule, "startsOn" | "endsOn">;
  now?: Date;
}): string[] {
  const blockers: string[] = [];
  if (input.sprints.length === 0) blockers.push(SAVE_BLOCKER_MESSAGES.noSprint);
  const groups = relationGroupsOfTypes(input.types);
  if (groups.length === 0) blockers.push(SAVE_BLOCKER_MESSAGES.noRealType);
  if (input.sprints.length > 0 && buildSavePlan(input.sprints).create.length === 0) {
    blockers.push(SAVE_BLOCKER_MESSAGES.nothingToCreate);
  }
  if (groups.includes("peer") && input.peerCount < MIN_PEER_COUNT) blockers.push(SAVE_BLOCKER_MESSAGES.peerTooLow);
  blockers.push(...Object.values(validateSchedule(input.schedule, input.now)));
  return blockers;
}

/** The createPeriodAction input of one planned period (same shape as the old wizard's values). */
export function periodInputFor(
  planned: Pick<PlannedPeriod, "sprintId" | "teamId" | "periodTitle">,
  types: readonly EvaluationTypeKey[],
  peerCount: number,
  schedule: Pick<SprintWizardSchedule, "startsOn" | "endsOn">,
): PeriodFormValues {
  return {
    source: "system",
    title: planned.periodTitle,
    sprintId: String(planned.sprintId),
    teamId: String(planned.teamId),
    relationGroups: relationGroupsOfTypes(types),
    peerCount: String(peerCount),
    ...scheduleToPeriodDateTimes(schedule),
  };
}

// ---------------------------------------------------------------- review

export type ReviewRow = { label: string; value: string };

/** Distinct participants of the own squads: a squad in several sprints counts once (the larger count). */
export function distinctParticipantCount(sprints: readonly Pick<WizardSprint, "name" | "squads">[]): number {
  const byTeam = new Map<number, number>();
  for (const sprint of sprints) {
    for (const squad of ownSquads(sprint)) {
      byTeam.set(squad.teamId, Math.max(byTeam.get(squad.teamId) ?? 0, squad.participantCount));
    }
  }
  return [...byTeam.values()].reduce((sum, count) => sum + count, 0);
}

export function reviewRows(input: {
  iterationName: string | null;
  sprints: readonly WizardSprint[];
  types: readonly EvaluationTypeKey[];
  peerCount: number;
  schedule: Pick<SprintWizardSchedule, "startsOn" | "endsOn">;
}): ReviewRow[] {
  return [
    { label: "Dönem", value: input.iterationName ? shortIterationName(input.iterationName) : "—" },
    { label: "Sprintler", value: input.sprints.map((sprint) => sprint.name).join(", ") || "—" },
    { label: "Katılımcı", value: String(distinctParticipantCount(input.sprints)) },
    { label: "Türler", value: evaluationTypeLabels(input.types).join(", ") || "—" },
    {
      label: "Toplam değerlendirme",
      value: estimateEvaluationCount(input.sprints, input.types, input.peerCount).toLocaleString("tr-TR"),
    },
    { label: "Süre", value: formatScheduleRange(input.schedule) || "—" },
  ];
}

/**
 * Prototype note (042 EK 4): there is no "mentor session" in the code, so the
 * text has no behaviour behind it.
 */
export const MENTOR_SESSION_WARNING = "Mentor değerlendirmesi, sprintin mentor oturumu kaydedilince açılır.";

/** Small notes under the warning box: what this version does not save. */
export function reviewNotes(
  types: readonly EvaluationTypeKey[],
  schedule: Pick<SprintWizardSchedule, "autoSend" | "sendReminders">,
): string[] {
  const notes: string[] = [];
  const preview = previewOnlyTypes(types);
  if (preview.length > 0) {
    notes.push(`${evaluationTypeLabels(preview).join(", ")}: yalnız önizleme, bu sürümde kaydedilmez.`);
  }
  notes.push("Form seçimi kaydedilmez; formlar taslakta Sorular sayfasından eklenir.");
  if (schedule.autoSend || schedule.sendReminders) {
    notes.push("Otomatik gönderim ve hatırlatma bu sürümde elle yapılır.");
  }
  return notes;
}
