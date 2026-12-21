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
import { buildSprintWizardFormOptions } from "./sprint-wizard-forms";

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
  sprintRows: [{ id: 11, name: "Marketplace", startsOn: "2026-12-21", endsOn: "2027-01-01" }],
  squadRows: [{ id: 1, name: "Divizyon Günlüğü" }],
  memberRows: [
    { squadId: 1, userId: "a" },
    { squadId: 1, userId: "b" },
  ],
  userRows: [
    { id: "a", name: "Ayşe", surname: "Kaya" },
    { id: "b", name: "Bora", surname: "Işık" },
  ],
  sources: ["baseline_inventory"],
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
  it("restores the step, the people still in the squads and a kind the iteration can still take", () => {
    const state = { stepIndex: 2, selectedIds: ["a", "gone"], source: "end_inventory" as const, startsOn: "2027-01-02", endsOn: "2027-01-09" };
    const snapshot = inventoryDraftSnapshot(state, INVENTORY);
    expect(snapshot).toMatchObject({ step: 2, title: "Bitiş envanteri", iterationId: 8 });
    expect(restoreInventoryDraft(opened("inventory", 2, snapshot.payload as never), INVENTORY)).toEqual({
      ...state,
      selectedIds: ["a"],
    });
    // The iteration has the baseline now: no kind, back to the step that picks it.
    expect(
      restoreInventoryDraft(opened("inventory", 2, { ...(snapshot.payload as object), source: "baseline_inventory" } as never), INVENTORY),
    ).toMatchObject({ source: null, stepIndex: 1 });
  });
});

describe("sprint wizard draft", () => {
  const formOptions = buildSprintWizardFormOptions({
    iterations: [{ id: 8, name: "Güz 2026 Dönemi" }],
    periodQuestions: [],
    bankQuestions: [{ raterTypes: ["teammate"] }],
  });
  const sprints = [
    { id: 12, displayName: "Sprint 3 · Marketplace" },
    { id: 13, displayName: "Sprint 4 · Program İzleme" },
  ];
  const state = {
    stepIndex: 3,
    sprintIds: [12, 13],
    types: ["self" as const, "teammate" as const],
    peerCount: 3 as const,
    formChoices: { teammate: "bank" },
    schedule: { startsOn: "2026-12-22", endsOn: "2026-12-29", autoSend: true, sendReminders: false },
    scheduleTouched: true,
    selectedQuestions: {},
  };

  it("round trips the wizard with its title and iteration", () => {
    const snapshot = sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 });
    expect(snapshot).toMatchObject({ step: 3, title: "Sprint 3 · Marketplace, Sprint 4 · Program İzleme", iterationId: 8 });
    const restored = restoreSprintWizardDraft(opened("sprint", 3, snapshot.payload as never), { sprints, formOptions });
    expect(restored).toMatchObject({ ...state, formChoices: expect.objectContaining({ teammate: "bank" }) });
  });

  it("keeps the picked questions and their \"Seçilen sorular\" choice; without them the choice falls back", () => {
    const picked = { ...state, formChoices: { teammate: "selected" }, selectedQuestions: { teammate: ["q1", "q2"] } };
    const snapshot = sprintWizardDraftSnapshot(picked, { sprints, iterationId: 8 });
    expect(snapshot.payload).toMatchObject({ selectedQuestionIds: { teammate: ["q1", "q2"] } });
    const restored = restoreSprintWizardDraft(opened("sprint", 3, snapshot.payload as never), { sprints, formOptions });
    expect(restored.selectedQuestions).toEqual({ teammate: ["q1", "q2"] });
    expect(restored.formChoices.teammate).toBe("selected");
    const without = restoreSprintWizardDraft(
      opened("sprint", 3, { ...(snapshot.payload as object), selectedQuestionIds: undefined } as never),
      { sprints, formOptions },
    );
    expect(without.formChoices.teammate).toBe("bank");
  });

  it("drops sprints, types and form choices that are gone, and never skips an empty step", () => {
    const payload = {
      ...(sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 }).payload as object),
      sprintIds: [99],
      formChoices: { teammate: "iteration:404" },
      peerCount: 25,
    };
    const restored = restoreSprintWizardDraft(opened("sprint", 4, payload as never), { sprints, formOptions });
    expect(restored.sprintIds).toEqual([]);
    expect(restored.stepIndex).toBe(0);
    expect(restored.formChoices.teammate).toBe("bank");
    // Outside 1..20 (the database limit) falls back to the default.
    expect(restored.peerCount).toBe(4);
  });

  // Efe (21 Ara): the count is typed freely, so any 1..20 count comes back as saved.
  it("restores any peer count from 1 to 20", () => {
    for (const peerCount of [1, 9, 20]) {
      const payload = { ...(sprintWizardDraftSnapshot(state, { sprints, iterationId: 8 }).payload as object), peerCount };
      expect(restoreSprintWizardDraft(opened("sprint", 4, payload as never), { sprints, formOptions }).peerCount).toBe(
        peerCount,
      );
    }
  });
});
