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
  hasFixedQuestions,
  LAST_INVENTORY_STEP,
  type InventoryCreateData,
  type InventoryCreateState,
} from "./inventory-create";
import {
  clampStandaloneStep,
  customFormSchema,
  selectedForms,
  standaloneForms,
  withoutInventoryAmongOthers,
  CUSTOM_FORM_ID,
  customFormId,
  isCustomFormId,
  orderedSubjects,
  DEFAULT_ENDS_TIME,
  DEFAULT_STARTS_TIME,
  type StandaloneCreateData,
  type StandaloneState,
} from "./standalone-create";

// ── Standalone ────────────────────────────────────────────────────────────

export function restoreStandaloneDraft(draft: OpenedDraft<"standalone">, data: StandaloneCreateData): StandaloneState {
  const payload = draft.payload;
  // Custom forms come back only while they still fit the panel's rules (067: all of them).
  // An older draft has one `customForm` under the fixed id "custom": it becomes the first
  // entry, and a selection of it follows it to its new id.
  const legacyId = customFormId(1);
  const stored =
    payload.customForms ?? (payload.customForm ? [{ ...payload.customForm, id: legacyId }] : []);
  const customForms: StandaloneState["customForms"] = [];
  for (const entry of stored) {
    const parsed = customFormSchema.safeParse(entry);
    const id = entry.id === CUSTOM_FORM_ID ? legacyId : entry.id;
    if (!parsed.success || !isCustomFormId(id) || id === CUSTOM_FORM_ID) continue;
    if (customForms.some((form) => form.id === id)) continue;
    customForms.push({ ...parsed.data, id });
  }
  // 075: the selected forms; an older draft has one `formId` (the fixed "custom" follows its form).
  const storedFormIds = (payload.formIds ?? (payload.formId ? [payload.formId] : [])).map((id) =>
    id === CUSTOM_FORM_ID ? legacyId : id,
  );
  // Ready forms removed with "Sil" stay removed; edited copies come back while they fit
  // the panel's rules and their ready form still exists (054).
  const readyIds = new Set(data.forms.map((form) => form.id));
  const hiddenFormIds = [...new Set(payload.hiddenFormIds ?? [])].filter((id) => readyIds.has(id));
  const formEdits: StandaloneState["formEdits"] = {};
  for (const [id, edit] of Object.entries(payload.formEdits ?? {})) {
    if (!readyIds.has(id) || hiddenFormIds.includes(id)) continue;
    const parsed = customFormSchema.safeParse(edit);
    if (parsed.success) formEdits[id] = parsed.data;
  }
  const forms = new Set(standaloneForms({ customForms, formEdits, hiddenFormIds }, data).map((form) => form.id));
  const sprints = new Set(data.sprints.map((sprint) => sprint.id));
  const squads = new Set(data.squads.map((squad) => squad.id));
  const people = new Set([...data.people, ...data.mentors].map((person) => person.id));
  // "Bütün katılımcılar" was dropped (053): an older draft opens on "Kişi seç" with everyone.
  const everyone = payload.audienceMode === "all";
  return {
    // 080: Ana Envanter is selected alone; an older draft with others keeps the others.
    formIds: withoutInventoryAmongOthers([...new Set(storedFormIds)].filter((id) => forms.has(id))),
    audienceMode: payload.audienceMode === "all" ? "person" : payload.audienceMode,
    sprintIds: payload.sprintIds.filter((id) => sprints.has(id)),
    squadIds: payload.squadIds.filter((id) => squads.has(id)),
    personIds: everyone
      ? data.people.map((person) => person.id)
      : payload.personIds.filter((id) => people.has(id)),
    // 077: the chosen relations; an older draft has one `subject`.
    subjects: orderedSubjects(payload.subjects ?? (payload.subject ? [payload.subject] : [])),
    subjectPersonId:
      payload.subjectPersonId !== null && people.has(payload.subjectPersonId) ? payload.subjectPersonId : null,
    name: payload.name,
    nameEdited: payload.nameEdited,
    startsOn: payload.startsOn,
    endsOn: payload.endsOn,
    // Older drafts have no times (055): the screen's default times.
    startsTime: payload.startsTime || DEFAULT_STARTS_TIME,
    endsTime: payload.endsTime || DEFAULT_ENDS_TIME,
    customForms,
    formEdits,
    hiddenFormIds,
  };
}

/** `stepIndex`: the step on screen (072), so the draft opens there again (restoredStandaloneStep). */
export function standaloneDraftSnapshot(
  state: StandaloneState,
  data: StandaloneCreateData,
  stepIndex = 0,
): DraftSnapshot {
  const payload: StandaloneDraftPayload = { ...state };
  // Without a name the draft is called after the first selected form (075).
  const formName = selectedForms(state, data)[0]?.name ?? null;
  return {
    step: clampStandaloneStep(stepIndex),
    title: standaloneDraftTitle(state.name, formName),
    iterationId: data.iteration?.id ?? null,
    payload,
  };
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
  const needsQuestions = phase.kind === "open" && !hasFixedQuestions(phase) && questionBodies.length === 0;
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
