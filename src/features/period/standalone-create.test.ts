import { describe, expect, it, vi } from "vitest";

import {
  audienceCount,
  buildStandaloneCreateData,
  durationLabel,
  filterPeople,
  INITIAL_STANDALONE_STATE,
  INVENTORY_FORM_ID,
  isStandaloneCreateRequest,
  iterationShortName,
  loadStandaloneCreate,
  missingFields,
  PREVIEW_ONLY_NOTE,
  questionCountLabel,
  standaloneBackLink,
  standaloneSaveability,
  standaloneSummary,
  suggestedEvaluationName,
  toCreatePeriodInput,
  type LoadStandaloneCreateDeps,
  type StandaloneCreateData,
  type StandaloneState,
} from "./standalone-create";

const DATA: StandaloneCreateData = buildStandaloneCreateData({
  iteration: { id: 8, name: "Güz 2026 Dönemi" },
  sprintRows: [
    { id: 10, name: "360° Değerlendirme", startsOn: "2026-12-07", endsOn: "2026-12-18" },
    { id: 9, name: "Divizyon Günlüğü", startsOn: "2026-11-23", endsOn: "2026-12-04" },
  ],
  sprintSquadIds: { 9: [1, 2], 10: [2] },
  squadRows: [
    { id: 2, name: "Marketplace" },
    { id: 1, name: "Divizyon Günlüğü" },
  ],
  memberRows: [
    { squadId: 1, userId: "a" },
    { squadId: 1, userId: "b" },
    { squadId: 2, userId: "c" },
    { squadId: 2, userId: "b" },
  ],
  mentorIds: ["m1", "m2", "m1"],
  userRows: [
    { id: "a", name: "Ayşe", surname: "Kaya" },
    { id: "b", name: "Bora", surname: "Işık" },
    { id: "c", name: "Cem", surname: "Uçar" },
    { id: "m1", name: "Mehmet", surname: "Mentor" },
    { id: "m2", name: "Melis", surname: "Mentor" },
  ],
  inventoryCount: 53,
  typeCounts: { progress_survey: 6, self: 4 },
});

function state(patch: Partial<StandaloneState> = {}): StandaloneState {
  return { ...INITIAL_STANDALONE_STATE, ...patch };
}

const COMPLETE = state({
  formId: INVENTORY_FORM_ID,
  audienceMode: "squad",
  squadIds: [1],
  subject: "self",
  name: "Ana Envanter · Güz 2026",
  startsOn: "2026-11-24",
  endsOn: "2026-11-26",
});

describe("buildStandaloneCreateData", () => {
  it("lists Ana Envanter first, then the type forms with real counts or zero", () => {
    expect(DATA.forms.map((form) => [form.id, form.questionCount])).toEqual([
      ["inventory", 53],
      ["progress_survey", 6],
      ["self", 4],
      ["teammate", 0],
      ["lead", 0],
      ["technical_lead", 0],
      ["mentor", 0],
    ]);
  });

  it("numbers sprints by start date and sorts squads, people and mentors by name", () => {
    expect(DATA.sprints.map((sprint) => sprint.label)).toEqual([
      "Sprint 1 · Divizyon Günlüğü",
      "Sprint 2 · 360° Değerlendirme",
    ]);
    expect(DATA.squads.map((squad) => [squad.name, squad.memberIds])).toEqual([
      ["Divizyon Günlüğü", ["a", "b"]],
      ["Marketplace", ["c", "b"]],
    ]);
    expect(DATA.people.map((person) => person.name)).toEqual(["Ayşe Kaya", "Bora Işık", "Cem Uçar"]);
    expect(DATA.mentors.map((mentor) => mentor.name)).toEqual(["Mehmet Mentor", "Melis Mentor"]);
  });

  it("leaves out people without an active user row", () => {
    const data = buildStandaloneCreateData({
      iteration: { id: 8, name: "Güz 2026 Dönemi" },
      sprintRows: [],
      sprintSquadIds: {},
      squadRows: [{ id: 1, name: "Divizyon Günlüğü" }],
      memberRows: [
        { squadId: 1, userId: "a" },
        { squadId: 1, userId: "inactive" },
      ],
      mentorIds: ["m1", "inactive-mentor"],
      userRows: [
        { id: "a", name: "Ayşe", surname: "Kaya" },
        { id: "m1", name: "Mehmet", surname: "Mentor" },
      ],
      inventoryCount: 0,
      typeCounts: {},
    });
    expect(data.squads[0]?.memberIds).toEqual(["a"]);
    expect(data.people.map((person) => person.id)).toEqual(["a"]);
    expect(data.mentors.map((mentor) => mentor.id)).toEqual(["m1"]);
  });
});

describe("names and labels", () => {
  it("shortens the iteration name and suggests '<form> · <iteration>'", () => {
    expect(iterationShortName("Güz 2026 Dönemi")).toBe("Güz 2026");
    expect(iterationShortName("Demo arşivi")).toBe("Demo arşivi");
    expect(suggestedEvaluationName({ name: "Ana Envanter" }, "Güz 2026 Dönemi")).toBe("Ana Envanter · Güz 2026");
    expect(suggestedEvaluationName({ name: "Ana Envanter" }, null)).toBe("Ana Envanter");
    expect(suggestedEvaluationName(null, "Güz 2026 Dönemi")).toBe("");
  });

  it("formats question counts and durations", () => {
    expect(questionCountLabel(53)).toBe("53 soru");
    expect(questionCountLabel(0)).toBe("soru yok");
    expect(durationLabel("2026-12-23", "2026-12-25")).toBe("23 Ara – 25 Ara");
    expect(durationLabel("2027-01-04", "")).toBe("4 Oca – ?");
    expect(durationLabel("", "")).toBe("Seçilmedi");
  });

  it("opens only for ?tur=bagimsiz", () => {
    expect(isStandaloneCreateRequest({ tur: "bagimsiz" })).toBe(true);
    expect(isStandaloneCreateRequest({ tur: ["bagimsiz"] })).toBe(true);
    expect(isStandaloneCreateRequest({ kaynak: "bagimsiz" })).toBe(false);
    expect(isStandaloneCreateRequest({ tur: "sprint" })).toBe(false);
  });

  it("links back to the iteration's period list", () => {
    expect(standaloneBackLink({ id: 8, name: "Güz 2026 Dönemi" })).toEqual({
      href: "/donemler?donem=8",
      label: "Güz 2026 Dönemi",
    });
    expect(standaloneBackLink(null).label).toBe("Değerlendirme dönemleri");
  });
});

describe("audienceCount", () => {
  it("counts each person once for every mode", () => {
    expect(audienceCount(state({ audienceMode: "all" }), DATA)).toBe(3);
    expect(audienceCount(state({ audienceMode: "sprint", sprintIds: [10] }), DATA)).toBe(2);
    expect(audienceCount(state({ audienceMode: "sprint", sprintIds: [9, 10] }), DATA)).toBe(3);
    expect(audienceCount(state({ audienceMode: "squad", squadIds: [1, 2] }), DATA)).toBe(3);
    expect(audienceCount(state({ audienceMode: "squad", squadIds: [] }), DATA)).toBe(0);
    expect(audienceCount(state({ audienceMode: "person", personIds: ["a", "a", "zz"] }), DATA)).toBe(1);
    expect(audienceCount(state({ audienceMode: "mentors" }), DATA)).toBe(2);
  });

  it("filters people by name or squad, ignoring Turkish case", () => {
    expect(filterPeople(DATA.people, "ışık").map((person) => person.id)).toEqual(["b"]);
    expect(filterPeople(DATA.people, "market").map((person) => person.id)).toEqual(["c"]);
    expect(filterPeople(DATA.people, "  ")).toHaveLength(3);
  });
});

describe("standaloneSummary", () => {
  it("shows 'Seçilmedi' until filled in", () => {
    expect(standaloneSummary(state(), DATA)).toEqual({
      form: "Seçilmedi",
      audience: "3 kişi",
      subject: "Seçilmedi",
      duration: "Seçilmedi",
      viewers: "Yalnız program ekibi",
    });
  });

  it("names the form, subject person and dates", () => {
    const summary = standaloneSummary(
      state({ formId: "self", subject: "person", subjectPersonId: "m1", startsOn: "2026-12-23", endsOn: "2026-12-25" }),
      DATA,
    );
    expect(summary.form).toBe("Öz değerlendirme");
    expect(summary.subject).toBe("Belirli bir kişi: Mehmet Mentor");
    expect(summary.duration).toBe("23 Ara – 25 Ara");
  });
});

describe("missingFields and standaloneSaveability", () => {
  it("lists every missing field of an empty form", () => {
    expect(missingFields(state(), DATA)).toEqual([
      "Form seçin.",
      "Değerlendirme konusunu seçin.",
      "Değerlendirme adını yazın.",
      "Açılış tarihini seçin.",
      "Bitiş tarihini seçin.",
    ]);
  });

  it("asks for a selection in the picker modes, a subject person and a later end date", () => {
    const missing = missingFields(
      state({ ...COMPLETE, audienceMode: "sprint", sprintIds: [], subject: "person", endsOn: "2026-11-24" }),
      DATA,
    );
    expect(missing).toEqual([
      "En az bir sprint seçin.",
      "Değerlendirilecek kişiyi seçin.",
      "Bitiş, açılıştan sonra olmalı.",
    ]);
  });

  it("saves only Ana Envanter + Kendisi for one squad inside a sprint", () => {
    expect(standaloneSaveability(COMPLETE, DATA)).toEqual({
      kind: "inventory",
      sprintId: 9,
      squadId: 1,
      sprintLabel: "Sprint 1 · Divizyon Günlüğü",
      squadName: "Divizyon Günlüğü",
    });
  });

  it("is a preview for other forms, other subjects, several squads or a date outside sprints", () => {
    expect(standaloneSaveability({ ...COMPLETE, formId: "self" }, DATA)).toEqual({
      kind: "preview",
      reason: PREVIEW_ONLY_NOTE,
    });
    expect(standaloneSaveability({ ...COMPLETE, subject: "program" }, DATA).kind).toBe("preview");
    expect(standaloneSaveability({ ...COMPLETE, squadIds: [1, 2] }, DATA).kind).toBe("preview");
    expect(standaloneSaveability({ ...COMPLETE, audienceMode: "all" }, DATA).kind).toBe("preview");
    expect(
      standaloneSaveability({ ...COMPLETE, startsOn: "2026-12-05", endsOn: "2026-12-06" }, DATA).kind,
    ).toBe("preview");
  });

  it("is incomplete while anything is missing", () => {
    const result = standaloneSaveability({ ...COMPLETE, name: "  " }, DATA);
    expect(result).toEqual({ kind: "incomplete", missing: ["Değerlendirme adını yazın."] });
  });

  it("builds the createPeriodAction input in Turkey time", () => {
    const target = standaloneSaveability(COMPLETE, DATA);
    if (target.kind !== "inventory") throw new Error("expected inventory");
    expect(toCreatePeriodInput(COMPLETE, target)).toEqual({
      source: "baseline_inventory",
      sprintId: "9",
      teamId: "1",
      startsAt: "2026-11-24T09:00",
      endsAt: "2026-11-26T23:59",
    });
  });
});

describe("loadStandaloneCreate", () => {
  function deps(overrides: Partial<LoadStandaloneCreateDeps> = {}): LoadStandaloneCreateDeps {
    return {
      authorize: vi.fn(async () => ({ ok: true as const, userId: "u" })),
      listIterations: vi.fn(async () => [{ id: 8, name: "Güz 2026 Dönemi", startsOn: "2026-11-16", endsOn: "2027-01-08" }]),
      listSprints: vi.fn(async () => [{ id: 9, name: "Divizyon Günlüğü", startsOn: "2026-11-23", endsOn: "2026-12-04" }]),
      listSprintPeriods: vi.fn(async () => [
        { sprintId: 9, teamId: 1 },
        { sprintId: 9, teamId: 1 },
      ]),
      listSquads: vi.fn(async () => [{ id: 1, name: "Divizyon Günlüğü" }]),
      listSquadMembers: vi.fn(async () => [{ squadId: 1, userId: "a" }]),
      listMentorIds: vi.fn(async () => ["m1"]),
      listUsers: vi.fn(async () => [
        { id: "a", name: "Ayşe", surname: "Kaya" },
        { id: "m1", name: "Mehmet", surname: "Mentor" },
      ]),
      countInventoryQuestions: vi.fn(async () => 53),
      countSprintQuestionsByType: vi.fn(async () => ({ self: 4 })),
      ...overrides,
    };
  }

  it("checks permission before reading anything", async () => {
    const d = deps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Yetkiniz yok." })) });
    expect(await loadStandaloneCreate(d, undefined)).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(d.listIterations).not.toHaveBeenCalled();
  });

  it("reads the requested iteration and its people", async () => {
    const d = deps();
    const result = await loadStandaloneCreate(d, 8, new Date("2026-12-20T10:00:00Z"));
    if (!result.ok) throw new Error(result.message);
    expect(result.data.iteration).toEqual({ id: 8, name: "Güz 2026 Dönemi" });
    expect(result.data.sprintSquadIds).toEqual({ 9: [1] });
    expect(result.data.people.map((person) => person.name)).toEqual(["Ayşe Kaya"]);
    expect(result.data.mentors.map((mentor) => mentor.name)).toEqual(["Mehmet Mentor"]);
    expect(d.listUsers).toHaveBeenCalledWith(["a", "m1"]);
  });

  it("returns empty lists without an iteration and a generic message on errors", async () => {
    const empty = await loadStandaloneCreate(deps({ listIterations: vi.fn(async () => []) }), undefined);
    expect(empty).toEqual({
      ok: true,
      data: { iteration: null, forms: [], sprints: [], squads: [], sprintSquadIds: {}, people: [], mentors: [] },
    });

    const logError = vi.fn();
    const failed = await loadStandaloneCreate(
      deps({ listSprints: vi.fn(async () => Promise.reject(new Error("db"))), logError }),
      undefined,
    );
    expect(failed).toEqual({ ok: false, message: "Değerlendirme bilgileri yüklenemedi. Lütfen sayfayı yenileyin." });
    expect(logError).toHaveBeenCalled();
  });
});
