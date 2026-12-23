import { describe, expect, it } from "vitest";

import {
  inventoryDraftSnapshot,
  restoreInventoryDraft,
  restoreStandaloneDraft,
  standaloneDraftSnapshot,
} from "./create-flow-drafts";
import { standaloneDraftPayloadSchema, type OpenedDraft } from "./evaluation-drafts";
import { buildInventoryCreateData } from "./inventory-create";
import {
  buildStandaloneCreateData,
  CUSTOM_FORM_ID,
  customFormId,
  INITIAL_STANDALONE_STATE,
  INVENTORY_FORM_ID,
  standaloneForms,
} from "./standalone-create";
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
      formIds: [INVENTORY_FORM_ID],
      audienceMode: "squad" as const,
      sprintIds: [10, 99],
      squadIds: [2, 77],
      personIds: ["c", "gone"],
      subjects: ["person" as const],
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
      restoreStandaloneDraft(opened("standalone", 0, { ...(snapshot.payload as object), formIds: ["old-form"] } as never), STANDALONE)
        .formIds,
    ).toEqual([]);
  });
});

describe("standalone draft · 077 several relations", () => {
  it("keeps several relations, and opens an older draft's one relation as a list", () => {
    const state = { ...INITIAL_STANDALONE_STATE, subjects: ["self" as const, "program" as const] };
    const snapshot = standaloneDraftSnapshot(state, STANDALONE);
    expect(snapshot.payload).toMatchObject({ subjects: ["self", "program"] });
    expect(standaloneDraftPayloadSchema.safeParse(snapshot.payload).success).toBe(true);
    expect(restoreStandaloneDraft(opened("standalone", 0, snapshot.payload as never), STANDALONE).subjects).toEqual([
      "self",
      "program",
    ]);

    const { subjects: _subjects, ...older } = INITIAL_STANDALONE_STATE;
    void _subjects;
    for (const [subject, subjects] of [
      ["each_other", ["each_other"]],
      [null, []],
    ] as const) {
      const payload = { ...older, subject };
      expect(standaloneDraftPayloadSchema.safeParse(payload).success).toBe(true);
      expect(restoreStandaloneDraft(opened("standalone", 0, payload as never), STANDALONE).subjects).toEqual(subjects);
    }
    // Stored in another order or twice: the options' order, once.
    const mixed = { ...older, subjects: ["program", "self", "self"] };
    expect(restoreStandaloneDraft(opened("standalone", 0, mixed as never), STANDALONE).subjects).toEqual(["self", "program"]);
  });
});

describe("standalone draft · 055 times", () => {
  it("keeps the opening and end times", () => {
    const state = { ...INITIAL_STANDALONE_STATE, startsOn: "2026-12-22", endsOn: "2026-12-22", startsTime: "10:30", endsTime: "16:00" };
    const snapshot = standaloneDraftSnapshot(state, STANDALONE);
    expect(snapshot.payload).toMatchObject({ startsTime: "10:30", endsTime: "16:00" });
    expect(standaloneDraftPayloadSchema.safeParse(snapshot.payload).success).toBe(true);
    expect(restoreStandaloneDraft(opened("standalone", 0, snapshot.payload as never), STANDALONE)).toEqual(state);
  });

  it("opens an older draft without times at 09:00 and 18:00", () => {
    const { startsTime: _start, endsTime: _end, ...older } = INITIAL_STANDALONE_STATE;
    void _start;
    void _end;
    const payload = { ...older, startsOn: "2026-12-22", endsOn: "2026-12-29" };
    expect(standaloneDraftPayloadSchema.safeParse(payload).success).toBe(true);
    const restored = restoreStandaloneDraft(opened("standalone", 0, payload as never), STANDALONE);
    expect(restored).toMatchObject({ startsOn: "2026-12-22", endsOn: "2026-12-29", startsTime: "09:00", endsTime: "18:00" });
  });

  it("refuses a time that is not HH:mm", () => {
    expect(standaloneDraftPayloadSchema.safeParse({ ...INITIAL_STANDALONE_STATE, startsTime: "9" }).success).toBe(false);
  });
});

describe("standalone draft · 053", () => {
  const QUESTION_IDS = ["0b6f3c2e-6d1a-4c1e-9a52-3f1d2b7c8e90", "1c7f4d3f-7e2b-4d2f-8b63-4a2e3c8d9f01"];

  it("keeps and restores the custom form, selected", () => {
    const state = {
      ...INITIAL_STANDALONE_STATE,
      formIds: [customFormId(1)],
      customForms: [{ id: customFormId(1), name: "Sunum formu", questionIds: QUESTION_IDS }],
      name: "Sunum formu · Güz 2026",
    };
    const snapshot = standaloneDraftSnapshot(state, STANDALONE);
    expect(snapshot.payload).toMatchObject({
      customForms: [{ id: "custom:1", name: "Sunum formu", questionIds: QUESTION_IDS }],
    });
    expect(standaloneDraftPayloadSchema.safeParse(snapshot.payload).success).toBe(true);
    expect(snapshot.title).toBe("Sunum formu · Güz 2026");
    const restored = restoreStandaloneDraft(opened("standalone", 0, snapshot.payload as never), STANDALONE);
    expect(restored).toEqual(state);
  });

  it("drops a custom form that no longer fits, and its selection", () => {
    const payload = {
      ...INITIAL_STANDALONE_STATE,
      formIds: [customFormId(1)],
      customForms: [{ id: customFormId(1), name: "   ", questionIds: [] }],
    };
    const restored = restoreStandaloneDraft(opened("standalone", 0, payload as never), STANDALONE);
    expect(restored.customForms).toEqual([]);
    expect(restored.formIds).toEqual([]);
  });

  it("opens an older draft without custom forms, and turns 'Bütün katılımcılar' into Kişi seç with everyone", () => {
    const { customForms: _dropped, ...older } = INITIAL_STANDALONE_STATE;
    void _dropped;
    const restored = restoreStandaloneDraft(
      opened("standalone", 0, { ...older, audienceMode: "all", personIds: [] } as never),
      STANDALONE,
    );
    expect(restored.audienceMode).toBe("person");
    expect(restored.personIds).toEqual(STANDALONE.people.map((person) => person.id));
    expect(restored.customForms).toEqual([]);
  });
});

describe("standalone draft · several custom forms (067)", () => {
  const QA = "0b6f3c2e-6d1a-4c1e-9a52-3f1d2b7c8e90";
  const QB = "1c7f4d3f-7e2b-4d2f-8b63-4a2e3c8d9f01";

  it("keeps every custom form and the selected one through a reload", () => {
    const state = {
      ...INITIAL_STANDALONE_STATE,
      formIds: ["custom:2"],
      customForms: [
        { id: "custom:1", name: "vffutn", questionIds: [QA] },
        { id: "custom:2", name: "örnek 1", questionIds: [QA, QB] },
        { id: "custom:3", name: "örnek 2", questionIds: [QB] },
      ],
      name: "örnek 1 · Güz 2026",
    };
    const snapshot = standaloneDraftSnapshot(state, STANDALONE);
    expect(standaloneDraftPayloadSchema.safeParse(snapshot.payload).success).toBe(true);
    const restored = restoreStandaloneDraft(opened("standalone", 0, snapshot.payload as never), STANDALONE);
    expect(restored).toEqual(state);
    expect(standaloneForms(restored, STANDALONE).slice(-3).map((form) => form.name)).toEqual([
      "vffutn",
      "örnek 1",
      "örnek 2",
    ]);
  });

  it("opens an older draft's single customForm as the first form, its selection following it", () => {
    const { customForms: _new, ...older } = INITIAL_STANDALONE_STATE;
    void _new;
    const payload = {
      ...older,
      formIds: [CUSTOM_FORM_ID],
      customForm: { name: "Sunum formu", questionIds: [QA] },
      name: "Sunum formu · Güz 2026",
    };
    expect(standaloneDraftPayloadSchema.safeParse(payload).success).toBe(true);
    const restored = restoreStandaloneDraft(opened("standalone", 0, payload as never), STANDALONE);
    expect(restored.customForms).toEqual([{ id: "custom:1", name: "Sunum formu", questionIds: [QA] }]);
    expect(restored.formIds).toEqual(["custom:1"]);
    expect(restored.name).toBe("Sunum formu · Güz 2026");
    // Saved again, it is written in the new shape.
    const again = standaloneDraftSnapshot(restored, STANDALONE).payload as Record<string, unknown>;
    expect(again.customForms).toEqual(restored.customForms);
    expect(again.customForm).toBeUndefined();
  });

  it("an older draft with no custom form selected keeps its ready selection", () => {
    const { customForms: _new, ...older } = INITIAL_STANDALONE_STATE;
    void _new;
    const restored = restoreStandaloneDraft(
      opened("standalone", 0, { ...older, formIds: ["self"], customForm: null } as never),
      STANDALONE,
    );
    expect(restored).toMatchObject({ formIds: ["self"], customForms: [] });
  });

  it("drops broken, repeated or foreign entries and keeps the rest", () => {
    const payload = {
      ...INITIAL_STANDALONE_STATE,
      formIds: ["custom:4"],
      customForms: [
        { id: "custom:1", name: "A", questionIds: [QA] },
        { id: "custom:1", name: "A again", questionIds: [QA] },
        { id: "self", name: "not custom", questionIds: [QA] },
        { id: "custom:4", name: " ", questionIds: [QA] },
        { id: "custom:5", name: "B", questionIds: [QB] },
      ],
    };
    const restored = restoreStandaloneDraft(opened("standalone", 0, payload as never), STANDALONE);
    expect(restored.customForms.map((form) => form.id)).toEqual(["custom:1", "custom:5"]);
    expect(restored.formIds).toEqual([]);
  });
});

describe("standalone draft · 054", () => {
  const Q = "0b6f3c2e-6d1a-4c1e-9a52-3f1d2b7c8e90";

  it("keeps a ready form's copy and the removed forms; restored, the removed ones stay hidden", () => {
    const state = {
      ...INITIAL_STANDALONE_STATE,
      formIds: ["self"],
      formEdits: { self: { name: "Öz · kısa", questionIds: [Q] } },
      hiddenFormIds: ["mentor", INVENTORY_FORM_ID],
      name: "Öz · kısa · Güz 2026",
    };
    const snapshot = standaloneDraftSnapshot(state, STANDALONE);
    expect(snapshot.payload).toMatchObject({ formEdits: state.formEdits, hiddenFormIds: state.hiddenFormIds });
    expect(snapshot.title).toBe("Öz · kısa · Güz 2026");
    const restored = restoreStandaloneDraft(opened("standalone", 0, snapshot.payload as never), STANDALONE);
    expect(restored).toEqual(state);
    expect(standaloneForms(restored, STANDALONE).map((form) => form.id)).not.toContain("mentor");
    expect(standaloneForms(restored, STANDALONE).find((form) => form.id === "self")?.name).toBe("Öz · kısa");
  });

  it("drops unknown or broken copies, unknown hidden forms and a hidden selection", () => {
    const payload = {
      ...INITIAL_STANDALONE_STATE,
      formIds: ["lead"],
      formEdits: { gone: { name: "x", questionIds: [Q] }, self: { name: " ", questionIds: [] }, lead: { name: "L", questionIds: [Q] } },
      hiddenFormIds: ["lead", "gone", "lead"],
    };
    const restored = restoreStandaloneDraft(opened("standalone", 0, payload as never), STANDALONE);
    expect(restored.formEdits).toEqual({});
    expect(restored.hiddenFormIds).toEqual(["lead"]);
    expect(restored.formIds).toEqual([]);
  });

  it("opens an older draft without formEdits and hiddenFormIds", () => {
    const { formEdits: _edits, hiddenFormIds: _hidden, ...older } = INITIAL_STANDALONE_STATE;
    void _edits;
    void _hidden;
    const restored = restoreStandaloneDraft(opened("standalone", 0, { ...older, formIds: ["self"] } as never), STANDALONE);
    expect(restored).toMatchObject({ formIds: ["self"], formEdits: {}, hiddenFormIds: [] });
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
    excludedSquadKeys: [] as string[],
    types: ["self" as const, "teammate" as const],
    peerCount: 3,
    schedule: { startsOn: "2026-12-22", endsOn: "2026-12-29", autoSend: true, sendReminders: false },
    scheduleTouched: true,
    selectedQuestions: {},
    typeWeights: {},
    competencyWeights: {},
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
    const typed = { ...state, typeWeights: { self: "30", teammate: "70" }, competencyWeights: { c1: "60", c2: "40" } };
    const snapshot = sprintWizardDraftSnapshot(typed, { sprints, iterationId: 8 });
    expect(snapshot.payload).toMatchObject({ typeWeights: { self: "30", teammate: "70" }, competencyWeights: { c1: "60" } });
    const restored = restoreSprintWizardDraft(opened("sprint", 3, snapshot.payload as never), { sprints });
    expect(restored.typeWeights).toEqual({ self: "30", teammate: "70" });
    expect(restored.competencyWeights).toEqual({ c1: "60", c2: "40" });
    const older = restoreSprintWizardDraft(
      opened("sprint", 3, { ...(snapshot.payload as object), typeWeights: undefined, competencyWeights: undefined } as never),
      { sprints },
    );
    expect(older.typeWeights).toEqual({});
    expect(older.competencyWeights).toEqual({});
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

describe("standalone draft · 072 step", () => {
  it("stores the step on screen, clamped to the five steps", () => {
    expect(standaloneDraftSnapshot(INITIAL_STANDALONE_STATE, STANDALONE).step).toBe(0);
    expect(standaloneDraftSnapshot(INITIAL_STANDALONE_STATE, STANDALONE, 3).step).toBe(3);
    expect(standaloneDraftSnapshot(INITIAL_STANDALONE_STATE, STANDALONE, 12).step).toBe(4);
  });
});

describe("standalone draft · several forms selected (075)", () => {
  const QA = "0b6f3c2e-6d1a-4c1e-9a52-3f1d2b7c8e90";

  it("keeps the selected forms, in order, through a reload", () => {
    const state = {
      ...INITIAL_STANDALONE_STATE,
      formIds: ["self", "custom:1", "teammate"],
      customForms: [{ id: "custom:1", name: "Sunum", questionIds: [QA] }],
      name: "Öz değerlendirme · Güz 2026",
    };
    const snapshot = standaloneDraftSnapshot(state, STANDALONE);
    expect(standaloneDraftPayloadSchema.safeParse(snapshot.payload).success).toBe(true);
    expect((snapshot.payload as Record<string, unknown>).formId).toBeUndefined();
    const restored = restoreStandaloneDraft(opened("standalone", 0, snapshot.payload as never), STANDALONE);
    expect(restored.formIds).toEqual(["self", "custom:1", "teammate"]);
    // Without a name the draft is called after the first selected form.
    expect(standaloneDraftSnapshot({ ...state, name: "" }, STANDALONE).title).toBe("Öz değerlendirme");
  });

  it("opens an older draft's single formId as the selection (the fixed custom id follows its form)", () => {
    const { formIds: _new, ...older } = INITIAL_STANDALONE_STATE;
    void _new;
    const self = restoreStandaloneDraft(opened("standalone", 0, { ...older, formId: "self" } as never), STANDALONE);
    expect(self.formIds).toEqual(["self"]);
    const none = restoreStandaloneDraft(opened("standalone", 0, { ...older, formId: null } as never), STANDALONE);
    expect(none.formIds).toEqual([]);
    const { customForms: _list, ...oldest } = older;
    void _list;
    const custom = restoreStandaloneDraft(
      opened("standalone", 0, { ...oldest, formId: CUSTOM_FORM_ID, customForm: { name: "Sunum", questionIds: [QA] } } as never),
      STANDALONE,
    );
    expect(custom.formIds).toEqual(["custom:1"]);
    expect(standaloneDraftPayloadSchema.safeParse({ ...older, formId: "self" }).success).toBe(true);
  });

  it("opens an older draft with Ana Envanter among other forms without Ana Envanter (080)", () => {
    const mixed = { ...INITIAL_STANDALONE_STATE, formIds: ["inventory", "self", "teammate"] };
    expect(restoreStandaloneDraft(opened("standalone", 0, mixed as never), STANDALONE).formIds).toEqual([
      "self",
      "teammate",
    ]);
    const alone = { ...INITIAL_STANDALONE_STATE, formIds: ["inventory"] };
    expect(restoreStandaloneDraft(opened("standalone", 0, alone as never), STANDALONE).formIds).toEqual(["inventory"]);
  });

  it("drops unknown and repeated forms and keeps the rest", () => {
    const payload = { ...INITIAL_STANDALONE_STATE, formIds: ["gone", "self", "self", "teammate"] };
    const restored = restoreStandaloneDraft(opened("standalone", 0, payload as never), STANDALONE);
    expect(restored.formIds).toEqual(["self", "teammate"]);
  });
});
