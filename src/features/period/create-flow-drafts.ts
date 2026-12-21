// Taslak değerlendirmeler, standalone screen and inventory wizard: their state ↔
// the draft payload. Pure. Restoring drops what no longer exists (a form, sprint,
// squad, person, or an inventory kind the iteration now has).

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
  availableSources,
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
): InventoryCreateState {
  const payload = draft.payload;
  const participants = new Set(allParticipantIds(data));
  const source = payload.source !== null && availableSources(data).includes(payload.source) ? payload.source : null;
  const selectedIds = payload.selectedIds.filter((id) => participants.has(id));
  // Without a kind or anyone selected, start where that is chosen.
  let stepIndex = Math.min(Math.max(draft.step, 0), LAST_INVENTORY_STEP);
  if (selectedIds.length === 0 || source === null) stepIndex = Math.min(stepIndex, 1);
  return { stepIndex, selectedIds, source, startsOn: payload.startsOn, endsOn: payload.endsOn };
}

export function inventoryDraftSnapshot(state: InventoryCreateState, data: InventoryCreateData): DraftSnapshot {
  const payload: InventoryDraftPayload = {
    selectedIds: state.selectedIds,
    source: state.source,
    startsOn: state.startsOn,
    endsOn: state.endsOn,
  };
  return {
    step: state.stepIndex,
    title: inventoryDraftTitle(state.source),
    iterationId: data.iteration?.id ?? null,
    payload,
  };
}
