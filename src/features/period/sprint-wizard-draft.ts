// Taslak değerlendirmeler, sprint wizard: the wizard's state ↔ the draft payload.
// Pure. Restoring drops what no longer exists (a sprint, a type) and never opens a
// step whose earlier steps are now empty.

import type { DraftSnapshot } from "./draft-saver";
import { sprintDraftTitle, type OpenedDraft, type SprintDraftPayload } from "./evaluation-drafts";
import type { EvaluationTypeKey } from "./evaluation-types";
import { ALL_EVALUATION_TYPE_KEYS, clampStepIndex, SPRINT_WIZARD_STEPS, type WizardSprint } from "./sprint-wizard";
import { DEFAULT_SPRINT_WIZARD_PEER_COUNT, isSprintWizardPeerCount } from "./sprint-wizard-assignments";
import {
  canPickQuestions,
  typeQuestionIds,
  type SprintWizardQuestionPool,
  type SprintWizardSelectedQuestions,
} from "./sprint-wizard-forms";
import type { SprintWizardSchedule } from "./sprint-wizard-schedule";
import { knownSquadKeys } from "./sprint-wizard-squads";
import { isWeightedTypeKey, type SprintWizardCompetencyWeights, type SprintWizardTypeWeights } from "./sprint-wizard-weights";

export type SprintWizardDraftState = {
  stepIndex: number;
  sprintIds: number[];
  /** Ekipler adımında kaldırılan "sprintId:teamId" anahtarları. */
  excludedSquadKeys?: string[];
  types: EvaluationTypeKey[];
  /** Last valid "Akran" count (MIN..MAX_PEER_COUNT). */
  peerCount: number;
  schedule: SprintWizardSchedule;
  scheduleTouched: boolean;
  /** Bank question ids per type that differ from the bank default ("Soru seç", Kontrol edits). */
  selectedQuestions: SprintWizardSelectedQuestions;
  /** Typed scoring weights only; a missing value shows its default. */
  typeWeights: SprintWizardTypeWeights;
  competencyWeights: SprintWizardCompetencyWeights;
};

const TYPES_STEP = SPRINT_WIZARD_STEPS.findIndex((step) => step.id === "types");
const TEAMS_STEP = SPRINT_WIZARD_STEPS.findIndex((step) => step.id === "teams");
/** The old "Seçilen sorular" form choice value, read from older drafts only. */
const LEGACY_SELECTED_CHOICE = "selected";

export function restoreSprintWizardDraft(
  draft: OpenedDraft<"sprint">,
  context: {
    sprints: readonly (Pick<WizardSprint, "id"> & Partial<Pick<WizardSprint, "name" | "squads">>)[];
    /** Active bank questions; null when the bank could not be read (picks are then kept as saved). */
    questionPool?: SprintWizardQuestionPool | null;
  },
): SprintWizardDraftState {
  const payload = draft.payload;
  const known = new Set(context.sprints.map((sprint) => sprint.id));
  const sprintIds = payload.sprintIds.filter((id) => known.has(id));
  const types = ALL_EVALUATION_TYPE_KEYS.filter((key) => payload.types.includes(key));
  const peerCount = isSprintWizardPeerCount(payload.peerCount)
    ? payload.peerCount
    : DEFAULT_SPRINT_WIZARD_PEER_COUNT;

  // Older drafts (before Efe's 21 Ara change) also kept a form choice per type; their
  // picked questions counted only while "Seçilen sorular" was chosen. Other choices
  // (an iteration, the bank, "Varsayılan form") now mean the bank default.
  const selectedQuestions: SprintWizardSelectedQuestions = {};
  for (const key of ALL_EVALUATION_TYPE_KEYS) {
    const ids = payload.selectedQuestionIds?.[key];
    if (ids === undefined) continue;
    const legacyChoice = payload.formChoices?.[key];
    if (legacyChoice !== undefined && legacyChoice !== LEGACY_SELECTED_CHOICE) continue;
    // In an older draft an empty list was never saved; in a new one it means "all taken out".
    if (legacyChoice !== undefined && ids.length === 0) continue;
    // Older drafts could pick for types without a bank relation, or questions of another
    // type. Those picks are dropped; when none is left, the type asks its bank questions.
    if (!canPickQuestions(key)) continue;
    const kept = context.questionPool ? typeQuestionIds(context.questionPool, { [key]: ids }, key) : ids;
    if (ids.length > 0 && kept.length === 0) continue;
    selectedQuestions[key] = kept;
  }

  const typeWeights: SprintWizardTypeWeights = {};
  for (const [key, value] of Object.entries(payload.typeWeights ?? {})) {
    if (isWeightedTypeKey(key)) typeWeights[key] = value;
  }

  // Ekipler adımı (22 Ara) Sprint ile Türler arasına girdi: eski taslağın adım sırası bir kayar.
  const legacy = payload.excludedSquadKeys === undefined;
  const excludedSquadKeys = knownSquadKeys(
    context.sprints.filter((sprint) => sprintIds.includes(sprint.id)).map((sprint) => ({ id: sprint.id, name: sprint.name ?? "", squads: sprint.squads ?? [] })),
    payload.excludedSquadKeys ?? [],
  );
  let stepIndex = clampStepIndex(legacy && draft.step >= TEAMS_STEP ? draft.step + 1 : draft.step);
  if (sprintIds.length === 0) stepIndex = 0;
  else if (types.length === 0) stepIndex = Math.min(stepIndex, TYPES_STEP);

  return {
    stepIndex,
    sprintIds,
    excludedSquadKeys,
    types,
    peerCount,
    schedule: payload.schedule,
    scheduleTouched: payload.scheduleTouched,
    selectedQuestions,
    typeWeights,
    competencyWeights: { ...(payload.competencyWeights ?? {}) },
  };
}

/** What the wizard hands to the draft saver on every change. */
export function sprintWizardDraftSnapshot(
  state: SprintWizardDraftState,
  context: { sprints: readonly Pick<WizardSprint, "id" | "displayName">[]; iterationId: number | null },
): DraftSnapshot {
  const payload: SprintDraftPayload = {
    sprintIds: state.sprintIds,
    excludedSquadKeys: state.excludedSquadKeys ?? [],
    types: state.types,
    peerCount: state.peerCount,
    schedule: state.schedule,
    scheduleTouched: state.scheduleTouched,
    // An empty list is kept: every question of that type was taken out.
    selectedQuestionIds: Object.fromEntries(
      Object.entries(state.selectedQuestions).filter(([, ids]) => ids !== undefined),
    ) as Record<string, string[]>,
    typeWeights: { ...state.typeWeights },
    competencyWeights: { ...state.competencyWeights },
  };
  const labels = context.sprints.filter((sprint) => state.sprintIds.includes(sprint.id)).map((sprint) => sprint.displayName);
  return { step: state.stepIndex, title: sprintDraftTitle(labels), iterationId: context.iterationId, payload };
}
