import { describe, expect, it } from "vitest";

import {
  inventoryDraftSnapshot,
  restoreInventoryDraft,
  restoreStandaloneDraft,
  standaloneDraftSnapshot,
} from "./create-flow-drafts";
import type { OpenedDraft } from "./evaluation-drafts";
import { buildInventoryCreateData } from "./inventory-create";
import { buildStandaloneCreateData, INITIAL_STANDALONE_STATE, INVENTORY_FORM_ID } from "./standalone-create";
import { restoreSprintWizardDraft, sprintWizardDraftSnapshot } from "./sprint-wizard-draft";

const ID = "6b1d2f3a-4c5e-4f60-8a71-92b3c4d5e6f7";

const STANDALONE = buildStandaloneCreateData({
  iteration: { id: 8, name: "Güz 2026 Dönemi" },
  sprintRows: [{ id: 10, name: "360° Değerlendirme", startsOn: "2026-12-07", endsOn: "2026-12-18" }],
  sprintSquadIds: { 10: [2] },
  squadRows: [{ id: 2, name: "Marketplace" }],
  memberRows: [{ squadId: 2, userId: "c" }],
  mentorIds: ["m1"],
  userRows: [
    { id: "c", name: "Cem", surname: "Uçar" },
    { id: "m1", name: "Mehmet", surname: "Mentor" },
  ],
  inventoryCount: 53,
  typeCounts: { self: 4 },
});

const INVENTORY = buildInventoryCreateData({
  iteration: { id: 8, name: "Güz 2026 Dönemi" },
  squadRows: [{ id: 1, name: "Divizyon Günlüğü" }],
  memberRows: [
    { squadId: 1, userId: "a" },
    { squadId: 1, userId: "b" },
  ],
  userRows: [
    { id: "a", name: "Ayşe", surname: "Kaya" },
    { id: "b", name: "Bora", surname: "Işık" },
  ],
  phase: {
    kind: "open",
    source: "baseline_inventory",
    sprint: { id: 11, label: "Sprint 1", startsOn: "2026-12-21", endsOn: "2027-01-01" },
    questionIds: null,
    participantIds: null,
  },
});

const opened = <K extends OpenedDraft["kind"]>(kind: K, step: number, payload: OpenedDraft<K>["payload"]): OpenedDraft<K> => ({
  id: ID,
  kind,
  step,
  version: 1,
  iterationId: 8,
  payload,
});

describe("standalone draft", () => {
  it("round trips the screen and drops what no longer exists", () => {
    const state = {
      ...INITIAL_STANDALONE_STATE,
      formId: INVENTORY_FORM_ID,
      audienceMode: "squad" as const,
      sprintIds: [10, 99],
      squadIds: [2, 77],
      personIds: ["c", "gone"],
      subject: "person" as const,
      subjectPersonId: "gone",
      name: "Ekip anketi",
      nameEdited: true,
      startsOn: "2026-12-22",
      endsOn: "2026-12-29",
    };
    const snapshot = standaloneDraftSnapshot(state, STANDALONE);
    expect(snapshot).toMatchObject({ step: 0, title: "Ekip anketi", iterationId: 8 });
    const restored = restoreStandaloneDraft(
      opened("standalone", 0, snapshot.payload as OpenedDraft<"standalone">["payload"]),
      STANDALONE,
    );
    expect(restored).toEqual({ ...state, sprintIds: [10], squadIds: [2], personIds: ["c"], subjectPersonId: null });
    expect(
      restoreStandaloneDraft(opened("standalone", 0, { ...(snapshot.payload as object), formId: "old-form" } as never), STANDALONE)
        .formId,
    ).toBeNull();
  });
});

describe("inventory draft", () => {
  const now = new Date("2026-12-22T10:00:00+03:00");
  const state = { stepIndex: 2, selectedIds: ["a", "gone"], questionBodies: ["Soru 1"], startsOn: "2027-01-02", endsOn: "2027-01-09" };
  const snapshot = inventoryDraftSnapshot(state, INVENTORY);
  const payload = snapshot.payload as Record<string, unknown>;

  it("restores the step, the questions, the dates and the people still in the squads", () => {
    expect(snapshot).toMatchObject({ step: 2, title: "Başlangıç envanteri", iterationId: 8 });
    expect(payload).toMatchObject({ source: "baseline_inventory", sprintId: 11, questionBodies: ["Soru 1"] });
    expect(restoreInventoryDraft(opened("inventory", 2, payload as never), INVENTORY, now)).toEqual({ ...state, selectedIds: ["a"] });
  });

  it("takes today's dates when the draft was for another sprint or kind", () => {
    for (const change of [{ sprintId: 10 }, { source: "end_inventory" }]) {
      expect(restoreInventoryDraft(opened("inventory", 2, { ...payload, ...change } as never), INVENTORY, now)).toMatchObject({
        startsOn: "2026-12-22",
        endsOn: "2026-12-25",
      });
    }
  });

  it("goes back to the step that still misses something", () => {
    // Saved before the questions could be picked.
    const { questionBodies: _ignored, ...old } = payload;
    expect(restoreInventoryDraft(opened("inventory", 2, old as never), INVENTORY, now)).toMatchObject({ stepIndex: 0, questionBodies: [] });
    expect(restoreInventoryDraft(opened("inventory", 2, { ...payload, selectedIds: ["gone"] } as never), INVENTORY, now).stepIndex).toBe(1);
  });
});

describe("sprint wizard draft", () => {
  const sprints = [
    { id: 12, displayName: "Sprint 3 · Marketplace" },
    { id: 13, displayName: "Sprint 4 · Program İzleme" },
  ];
  const state = {
    stepIndex: 3,
    sprintIds: [12, 13],
    types: ["self" as const, "teammate" as const],
    peerCount: 3,
    schedule: { startsOn: "2026-12-22", endsOn: "2026-12-29", autoSend: true, sendReminders: false },
    scheduleTouched: true,
    selectedQuestions: {},
    typeWeights: {},
    questionWeights: {},
  };

  it("round trips the wizard with its title and iteration", () => {
    const snapshot = sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 });
    expect(snapshot).toMatchObject({ step: 3, title: "Sprint 3 · Marketplace, Sprint 4 · Program İzleme", iterationId: 8 });
    const restored = restoreSprintWizardDraft(opened("sprint", 3, snapshot.payload as never), { sprints });
    expect(restored).toEqual(state);
    // Efe (21 Ara): no form choice is saved any more.
    expect(snapshot.payload).not.toHaveProperty("formChoices");
  });

  it("keeps each type's own questions in order, an emptied type too; without them the bank default", () => {
    const picked = { ...state, selectedQuestions: { teammate: ["q2", "q1"], self: [] } };
    const snapshot = sprintWizardDraftSnapshot(picked, { sprints, iterationId: 8 });
    expect(snapshot.payload).toMatchObject({ selectedQuestionIds: { teammate: ["q2", "q1"], self: [] } });
    const restored = restoreSprintWizardDraft(opened("sprint", 3, snapshot.payload as never), { sprints });
    expect(restored.selectedQuestions).toEqual({ teammate: ["q2", "q1"], self: [] });
    const without = restoreSprintWizardDraft(
      opened("sprint", 3, { ...(snapshot.payload as object), selectedQuestionIds: undefined } as never),
      { sprints },
    );
    expect(without.selectedQuestions).toEqual({});
  });

  it("drops older picks that do not fit their type; a type left without any asks its bank questions", () => {
    const questionPool = [
      { id: "s1", raterTypes: ["self"] },
      { id: "t1", raterTypes: ["teammate"] },
      { id: "m1", raterTypes: ["member_to_mentor"] },
    ];
    const payload = {
      ...(sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 }).payload as object),
      selectedQuestionIds: { lead: ["s1"], technical: ["t1"], self: ["t1"], teammate: [], mentor: ["s1", "m1", "archived"] },
    };
    const draft = opened("sprint", 3, payload as never);
    expect(restoreSprintWizardDraft(draft, { sprints, questionPool }).selectedQuestions).toEqual({ teammate: [], mentor: ["m1"] });
    // The bank could not be read: picks are kept as saved, except where nothing can be picked.
    expect(restoreSprintWizardDraft(draft, { sprints, questionPool: null }).selectedQuestions).toEqual({
      self: ["t1"],
      teammate: [],
      mentor: ["s1", "m1", "archived"],
    });
  });

  it("keeps the typed weights; an older draft without them opens with defaults", () => {
    const typed = { ...state, typeWeights: { self: "30", teammate: "70" }, questionWeights: { q1: "60", q2: "40" } };
    const snapshot = sprintWizardDraftSnapshot(typed, { sprints, iterationId: 8 });
    expect(snapshot.payload).toMatchObject({ typeWeights: { self: "30", teammate: "70" }, questionWeights: { q1: "60" } });
    const restored = restoreSprintWizardDraft(opened("sprint", 3, snapshot.payload as never), { sprints });
    expect(restored.typeWeights).toEqual({ self: "30", teammate: "70" });
    expect(restored.questionWeights).toEqual({ q1: "60", q2: "40" });
    const older = restoreSprintWizardDraft(
      opened("sprint", 3, { ...(snapshot.payload as object), typeWeights: undefined, questionWeights: undefined } as never),
      { sprints },
    );
    expect(older.typeWeights).toEqual({});
    expect(older.questionWeights).toEqual({});
  });

  it("opens an older draft with form choices: picked questions count only under \"Seçilen sorular\"", () => {
    const payload = {
      ...(sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 }).payload as object),
      formChoices: { teammate: "selected", self: "iteration:8", mentor: "selected" },
      selectedQuestionIds: { teammate: ["q1"], self: ["q9"] },
    };
    const restored = restoreSprintWizardDraft(opened("sprint", 3, payload as never), { sprints });
    // Akran keeps its picks; Öz had another form chosen, so it asks the bank default again.
    expect(restored.selectedQuestions).toEqual({ teammate: ["q1"] });
  });

  it("drops sprints and types that are gone, and never skips an empty step", () => {
    const payload = {
      ...(sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 }).payload as object),
      sprintIds: [99],
      peerCount: 25,
    };
    const restored = restoreSprintWizardDraft(opened("sprint", 4, payload as never), { sprints });
    expect(restored.sprintIds).toEqual([]);
    expect(restored.stepIndex).toBe(0);
    // Outside 1..20 (the database limit) falls back to the default.
    expect(restored.peerCount).toBe(4);
  });

  // Efe (21 Ara): the count is typed freely, so any 1..20 count comes back as saved.
  it("restores any peer count from 1 to 20", () => {
    for (const peerCount of [1, 9, 20]) {
      const payload = { ...(sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 }).payload as object), peerCount };
      expect(restoreSprintWizardDraft(opened("sprint", 4, payload as never), { sprints }).peerCount).toBe(
        peerCount,
      );
    }
  });
});
