// Taslak değerlendirmeler, sprint wizard: the wizard's state ↔ the draft payload.
// Pure. Restoring drops what no longer exists (a sprint, a type, a form choice)
// and never opens a step whose earlier steps are now empty.

import type { DraftSnapshot } from "./draft-saver";
import { sprintDraftTitle, type OpenedDraft, type SprintDraftPayload } from "./evaluation-drafts";
import type { EvaluationTypeKey } from "./evaluation-types";
import { ALL_EVALUATION_TYPE_KEYS, clampStepIndex, type WizardSprint } from "./sprint-wizard";
import {
  DEFAULT_SPRINT_WIZARD_PEER_COUNT,
  SPRINT_WIZARD_PEER_COUNTS,
  type SprintWizardPeerCount,
} from "./sprint-wizard-assignments";
import {
  initialSprintWizardFormChoices,
  SELECTED_FORM_OPTION_VALUE,
  type SprintWizardFormChoices,
  type SprintWizardFormOptions,
  type SprintWizardSelectedQuestions,
} from "./sprint-wizard-forms";
import type { SprintWizardSchedule } from "./sprint-wizard-schedule";

export type SprintWizardDraftState = {
  stepIndex: number;
  sprintIds: number[];
  types: EvaluationTypeKey[];
  peerCount: SprintWizardPeerCount;
  formChoices: SprintWizardFormChoices;
  schedule: SprintWizardSchedule;
  scheduleTouched: boolean;
  /** "Soru seç": bank question ids picked per type. */
  selectedQuestions: SprintWizardSelectedQuestions;
};

const TYPES_STEP = 1;

export function restoreSprintWizardDraft(
  draft: OpenedDraft<"sprint">,
  context: { sprints: readonly Pick<WizardSprint, "id">[]; formOptions: SprintWizardFormOptions },
): SprintWizardDraftState {
  const payload = draft.payload;
  const known = new Set(context.sprints.map((sprint) => sprint.id));
  const sprintIds = payload.sprintIds.filter((id) => known.has(id));
  const types = ALL_EVALUATION_TYPE_KEYS.filter((key) => payload.types.includes(key));
  const peerCount = (SPRINT_WIZARD_PEER_COUNTS as readonly number[]).includes(payload.peerCount)
    ? (payload.peerCount as SprintWizardPeerCount)
    : DEFAULT_SPRINT_WIZARD_PEER_COUNT;

  const selectedQuestions: SprintWizardSelectedQuestions = {};
  for (const key of ALL_EVALUATION_TYPE_KEYS) {
    const ids = payload.selectedQuestionIds?.[key];
    if (ids && ids.length > 0) selectedQuestions[key] = ids;
  }

  // A saved choice is kept only if that form is still offered ("Seçilen sorular"
  // while the type still has picked questions).
  const formChoices: SprintWizardFormChoices = { ...initialSprintWizardFormChoices(context.formOptions) };
  for (const key of ALL_EVALUATION_TYPE_KEYS) {
    const saved = payload.formChoices[key];
    const offered =
      saved === SELECTED_FORM_OPTION_VALUE
        ? selectedQuestions[key] !== undefined
        : saved !== undefined && context.formOptions[key].some((option) => option.value === saved);
    if (saved !== undefined && offered) formChoices[key] = saved;
  }

  let stepIndex = clampStepIndex(draft.step);
  if (sprintIds.length === 0) stepIndex = 0;
  else if (types.length === 0) stepIndex = Math.min(stepIndex, TYPES_STEP);

  return {
    stepIndex,
    sprintIds,
    types,
    peerCount,
    formChoices,
    schedule: payload.schedule,
    scheduleTouched: payload.scheduleTouched,
    selectedQuestions,
  };
}

/** What the wizard hands to the draft saver on every change. */
export function sprintWizardDraftSnapshot(
  state: SprintWizardDraftState,
  context: { sprints: readonly Pick<WizardSprint, "id" | "displayName">[]; iterationId: number | null },
): DraftSnapshot {
  const payload: SprintDraftPayload = {
    sprintIds: state.sprintIds,
    types: state.types,
    peerCount: state.peerCount,
    formChoices: state.formChoices as Record<string, string>,
    schedule: state.schedule,
    scheduleTouched: state.scheduleTouched,
    selectedQuestionIds: Object.fromEntries(
      Object.entries(state.selectedQuestions).filter(([, ids]) => ids && ids.length > 0),
    ) as Record<string, string[]>,
  };
  const labels = context.sprints.filter((sprint) => state.sprintIds.includes(sprint.id)).map((sprint) => sprint.displayName);
  return { step: state.stepIndex, title: sprintDraftTitle(labels), iterationId: context.iterationId, payload };
}
