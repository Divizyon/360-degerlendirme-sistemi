// Taslak değerlendirmeler, standalone screen and inventory wizard: their state ↔
// the draft payload. Pure. Restoring drops what no longer exists (a form, sprint,
// squad or person). An inventory draft follows the active sprint and the kind it needs now.

import type { DraftSnapshot } from "./draft-saver";
import {
  inventoryDraftTitle,
  standaloneDraftTitle,
  type InventoryDraftPayload,
  type OpenedDraft,
  type StandaloneDraftPayload,
} from "./evaluation-drafts";
import {
  allParticipantIds,
  defaultInventorySchedule,
  LAST_INVENTORY_STEP,
  type InventoryCreateData,
  type InventoryCreateState,
} from "./inventory-create";
import type { StandaloneCreateData, StandaloneState } from "./standalone-create";

// ── Standalone ────────────────────────────────────────────────────────────

export function restoreStandaloneDraft(draft: OpenedDraft<"standalone">, data: StandaloneCreateData): StandaloneState {
  const payload = draft.payload;
  const forms = new Set(data.forms.map((form) => form.id));
  const sprints = new Set(data.sprints.map((sprint) => sprint.id));
  const squads = new Set(data.squads.map((squad) => squad.id));
  const people = new Set([...data.people, ...data.mentors].map((person) => person.id));
  return {
    formId: payload.formId !== null && forms.has(payload.formId) ? payload.formId : null,
    audienceMode: payload.audienceMode,
    sprintIds: payload.sprintIds.filter((id) => sprints.has(id)),
    squadIds: payload.squadIds.filter((id) => squads.has(id)),
    personIds: payload.personIds.filter((id) => people.has(id)),
    subject: payload.subject,
    subjectPersonId:
      payload.subjectPersonId !== null && people.has(payload.subjectPersonId) ? payload.subjectPersonId : null,
    name: payload.name,
    nameEdited: payload.nameEdited,
    startsOn: payload.startsOn,
    endsOn: payload.endsOn,
  };
}

export function standaloneDraftSnapshot(state: StandaloneState, data: StandaloneCreateData): DraftSnapshot {
  const payload: StandaloneDraftPayload = { ...state };
  const formName = data.forms.find((form) => form.id === state.formId)?.name ?? null;
  return { step: 0, title: standaloneDraftTitle(state.name, formName), iterationId: data.iteration?.id ?? null, payload };
}

// ── Inventory ─────────────────────────────────────────────────────────────

export function restoreInventoryDraft(
  draft: OpenedDraft<"inventory">,
  data: InventoryCreateData,
  now: Date = new Date(),
): InventoryCreateState {
  const { payload } = draft;
  const { phase } = data;
  const participants = new Set(allParticipantIds(data));
  const selectedIds = payload.selectedIds.filter((id) => participants.has(id));
  const questionBodies = payload.questionBodies ?? [];
  const needsQuestions = phase.kind === "open" && phase.source === "baseline_inventory" && questionBodies.length === 0;
  // Start where something is still missing.
  const last = needsQuestions ? 0 : selectedIds.length === 0 ? 1 : LAST_INVENTORY_STEP;
  // Dates belong to the sprint and kind they were chosen for.
  const sameTarget = phase.kind === "open" && payload.source === phase.source && payload.sprintId === phase.sprint.id;
  return {
    stepIndex: Math.min(Math.max(draft.step, 0), last),
    selectedIds,
    questionBodies,
    ...(sameTarget ? { startsOn: payload.startsOn, endsOn: payload.endsOn } : defaultInventorySchedule(now)),
  };
}

export function inventoryDraftSnapshot(state: InventoryCreateState, data: InventoryCreateData): DraftSnapshot {
  const phase = data.phase.kind === "open" ? data.phase : null;
  const payload: InventoryDraftPayload = {
    selectedIds: state.selectedIds,
    source: phase?.source ?? null,
    sprintId: phase?.sprint.id ?? null,
    questionBodies: state.questionBodies,
    startsOn: state.startsOn,
    endsOn: state.endsOn,
  };
  return {
    step: state.stepIndex,
    title: inventoryDraftTitle(phase?.source ?? null),
    iterationId: data.iteration?.id ?? null,
    payload,
  };
}
