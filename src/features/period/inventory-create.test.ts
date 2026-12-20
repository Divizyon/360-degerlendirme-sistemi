import { describe, expect, it, vi } from "vitest";

import {
  advanceBlocker,
  availableSources,
  buildInventoryCreateData,
  defaultInventorySchedule,
  initialInventoryState,
  inventoryBackLink,
  inventorySaveability,
  inventorySummary,
  isInventoryCreateRequest,
  loadInventoryCreate,
  nextStepIndex,
  previousStepIndex,
  saveInventoryDrafts,
  selectionCountText,
  squadDistribution,
  targetSprint,
  toggleAllSelection,
  toggleParticipant,
  type InventoryCreateData,
  type LoadInventoryCreateDeps,
} from "./inventory-create";

const NOW = new Date("2026-12-20T10:00:00+03:00");

function data(sources: string[] = []): InventoryCreateData {
  return buildInventoryCreateData({
    iteration: { id: 8, name: "Güz 2026 Dönemi" },
    sprintRows: [
      { id: 12, name: "Program İzleme", startsOn: "2027-01-04", endsOn: "2027-01-15" },
      { id: 11, name: "Marketplace", startsOn: "2026-12-21", endsOn: "2027-01-01" },
    ],
    squadRows: [
      { id: 3, name: "Marketplace" },
      { id: 1, name: "Divizyon Günlüğü" },
    ],
    memberRows: [
      { squadId: 1, userId: "b" },
      { squadId: 1, userId: "a" },
      { squadId: 3, userId: "c" },
      { squadId: 3, userId: "b" },
      { squadId: 3, userId: "inactive" },
    ],
    userRows: [
      { id: "a", name: "Ayşe", surname: "Kaya" },
      { id: "b", name: "Bora", surname: "Işık" },
      { id: "c", name: "Cem", surname: "Uçar" },
    ],
    sources,
  });
}

describe("buildInventoryCreateData", () => {
  it("lists squads by name, active members once, sprints by number", () => {
    const d = data(["end_inventory", "system"]);
    expect(d.squads.map((squad) => [squad.name, squad.members.map((member) => member.name)])).toEqual([
      ["Divizyon Günlüğü", ["Ayşe Kaya", "Bora Işık"]],
      ["Marketplace", ["Cem Uçar"]],
    ]);
    expect(d.sprints.map((sprint) => sprint.label)).toEqual(["Sprint 1 · Marketplace", "Sprint 2 · Program İzleme"]);
    expect(d.existingSources).toEqual(["end_inventory"]);
  });
});

describe("selection", () => {
  it("starts with everyone and the first missing kind, dates by the sprint rule", () => {
    const state = initialInventoryState(data(["baseline_inventory"]));
    expect(state).toEqual({
      stepIndex: 0,
      selectedIds: ["a", "b", "c"],
      source: "end_inventory",
      startsOn: "2027-01-15",
      endsOn: "2027-01-18",
    });
    expect(initialInventoryState(data(["baseline_inventory", "end_inventory"])).source).toBeNull();
  });

  it("toggles all and one, and counts per squad", () => {
    const d = data();
    expect(toggleAllSelection(d, ["a", "b", "c"])).toEqual([]);
    expect(toggleAllSelection(d, ["a"])).toEqual(["a", "b", "c"]);
    expect(toggleParticipant(["a", "b"], "a")).toEqual(["b"]);
    expect(toggleParticipant(["b"], "c")).toEqual(["b", "c"]);
    expect(selectionCountText(2, 3)).toBe("2 / 3 katılımcı");
    expect(squadDistribution(d, ["a", "c"])).toEqual([
      { squadId: 1, name: "Divizyon Günlüğü", count: 1 },
      { squadId: 3, name: "Marketplace", count: 1 },
    ]);
    expect(squadDistribution(d, ["a"])).toEqual([{ squadId: 1, name: "Divizyon Günlüğü", count: 1 }]);
  });

  it("offers only the kinds the iteration does not have; baseline → first sprint, end → last", () => {
    const d = data(["baseline_inventory"]);
    expect(availableSources(d)).toEqual(["end_inventory"]);
    expect(targetSprint("baseline_inventory", d.sprints)?.id).toBe(11);
    expect(targetSprint("end_inventory", d.sprints)?.id).toBe(12);
    expect(targetSprint(null, d.sprints)).toBeNull();
    expect(defaultInventorySchedule("baseline_inventory", d.sprints)).toEqual({
      startsOn: "2027-01-01",
      endsOn: "2027-01-04",
    });
  });
});

describe("steps", () => {
  const input = { questionCount: 53, selected: 3, source: "baseline_inventory" as const, available: 2 };

  it("blocks İleri without questions, participants or a kind", () => {
    expect(advanceBlocker("questions", { ...input, questionCount: 0 })).toBe("Önce envanter soruları tanımlanmalı.");
    expect(advanceBlocker("questions", input)).toBeNull();
    expect(advanceBlocker("participants", { ...input, selected: 0 })).toBe("En az bir katılımcı seçin.");
    expect(advanceBlocker("participants", { ...input, source: null })).toBe("Envanter türünü seçin.");
    // Both kinds exist: the summary still opens as a preview.
    expect(advanceBlocker("participants", { ...input, source: null, available: 0 })).toBeNull();
  });

  it("moves forward only when allowed and stays inside the wizard", () => {
    expect(nextStepIndex(0, input)).toBe(1);
    expect(nextStepIndex(0, { ...input, questionCount: 0 })).toBe(0);
    expect(nextStepIndex(1, input)).toBe(2);
    expect(nextStepIndex(2, input)).toBe(2);
    expect(previousStepIndex(2)).toBe(1);
    expect(previousStepIndex(0)).toBe(0);
  });
});

describe("summary and saving", () => {
  const state = { selectedIds: ["a", "b", "c"], source: "baseline_inventory" as const, startsOn: "2027-01-01", endsOn: "2027-01-04" };

  it("counts assignments (one each) and answers (participants × questions)", () => {
    expect(inventorySummary(data(), state, 53)).toEqual([
      { label: "Tür", value: "Başlangıç envanteri" },
      { label: "Soru sayısı", value: "53 soru" },
      { label: "Katılımcı", value: "3 kişi" },
      { label: "Toplam atama", value: "3 atama (her katılımcı kendini)" },
      { label: "Toplam yanıt", value: "159 yanıt (3 × 53)" },
      { label: "Squad dağılımı", value: "Divizyon Günlüğü: 2 kişi · Marketplace: 1 kişi" },
      { label: "Süre", value: "1 Oca – 4 Oca" },
    ]);
  });

  it("says why no kind is chosen when both already exist", () => {
    const both = data(["baseline_inventory", "end_inventory"]);
    expect(inventorySummary(both, { ...state, source: null }, 53)[0]).toEqual({
      label: "Tür",
      value: "Başlangıç ve bitiş envanteri zaten var",
    });
    expect(inventorySummary(data(), { ...state, source: null }, 53)[0]?.value).toBe("Seçilmedi");
  });

  it("plans one draft per squad with a selected participant, on the target sprint", () => {
    const result = inventorySaveability(data(), { ...state, selectedIds: ["a", "b"] }, 53, NOW);
    expect(result).toEqual({
      ok: true,
      sprint: expect.objectContaining({ id: 11 }),
      plan: [
        {
          squadId: 1,
          squadName: "Divizyon Günlüğü",
          input: {
            source: "baseline_inventory",
            sprintId: "11",
            teamId: "1",
            startsAt: "2027-01-01T09:00",
            endsAt: "2027-01-04T18:00",
          },
        },
      ],
    });
  });

  it("refuses without questions, kind, people, a free kind or valid dates", () => {
    expect(inventorySaveability(data(), state, 0, NOW)).toMatchObject({ ok: false });
    expect(inventorySaveability(data(["baseline_inventory", "end_inventory"]), { ...state, source: null }, 53, NOW)).toEqual({
      ok: false,
      reason: "Bu dönemde başlangıç ve bitiş envanteri zaten var.",
    });
    expect(inventorySaveability(data(["baseline_inventory"]), state, 53, NOW)).toEqual({
      ok: false,
      reason: "Başlangıç envanteri bu dönemde zaten var.",
    });
    expect(inventorySaveability(data(), { ...state, selectedIds: [] }, 53, NOW)).toEqual({
      ok: false,
      reason: "En az bir katılımcı seçin.",
    });
    expect(inventorySaveability(data(), { ...state, endsOn: "2026-12-01" }, 53, NOW)).toEqual({
      ok: false,
      reason: "Bitiş, açılıştan sonra olmalıdır.",
    });
  });

  it("saves squad by squad and collects problems", async () => {
    const result = inventorySaveability(data(), state, 53, NOW);
    if (!result.ok) throw new Error(result.reason);
    const createPeriod = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, data: { id: "p1" } })
      .mockResolvedValueOnce({ ok: false, message: "Zaten var.", existingPeriodId: "p0" });
    expect(await saveInventoryDrafts(result.plan, createPeriod)).toEqual({
      created: [{ squadName: "Divizyon Günlüğü", periodId: "p1" }],
      problems: [{ squadName: "Marketplace", message: "Zaten var.", periodId: "p0" }],
    });
    expect(createPeriod).toHaveBeenCalledTimes(2);
  });
});

describe("routing and loading", () => {
  it("opens for ?tur=envanter and links back to the iteration", () => {
    expect(isInventoryCreateRequest({ tur: "envanter" })).toBe(true);
    expect(isInventoryCreateRequest({ tur: "sprint" })).toBe(false);
    expect(inventoryBackLink({ id: 8, name: "Güz 2026 Dönemi" })).toEqual({ href: "/donemler?donem=8", label: "Güz 2026 Dönemi" });
  });

  function deps(overrides: Partial<LoadInventoryCreateDeps> = {}): LoadInventoryCreateDeps {
    return {
      authorize: vi.fn(async () => ({ ok: true as const, userId: "u" })),
      listIterations: vi.fn(async () => [{ id: 8, name: "Güz 2026 Dönemi", startsOn: "2026-11-16", endsOn: "2027-01-08" }]),
      listSprints: vi.fn(async () => [{ id: 11, name: "Marketplace", startsOn: "2026-12-21", endsOn: "2027-01-01" }]),
      listSprintSquadIds: vi.fn(async () => [1, 1]),
      listSquads: vi.fn(async () => [{ id: 1, name: "Divizyon Günlüğü" }]),
      listSquadMembers: vi.fn(async () => [{ squadId: 1, userId: "a" }]),
      listUsers: vi.fn(async () => [{ id: "a", name: "Ayşe", surname: "Kaya" }]),
      listInventorySources: vi.fn(async () => ["end_inventory"]),
      ...overrides,
    };
  }

  it("checks the role before reading anything", async () => {
    const d = deps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Yetkiniz yok." })) });
    expect(await loadInventoryCreate(d, undefined)).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(d.listIterations).not.toHaveBeenCalled();
  });

  it("loads the iteration's squads, people and existing kinds", async () => {
    const d = deps();
    const result = await loadInventoryCreate(d, 8, NOW);
    if (!result.ok) throw new Error(result.message);
    expect(result.data.squads).toEqual([{ id: 1, name: "Divizyon Günlüğü", members: [{ id: "a", name: "Ayşe Kaya" }] }]);
    expect(result.data.existingSources).toEqual(["end_inventory"]);
    expect(d.listSquads).toHaveBeenCalledWith([1]);
  });

  it("gives a generic message on errors", async () => {
    const logError = vi.fn();
    const result = await loadInventoryCreate(deps({ listSprints: vi.fn(async () => Promise.reject(new Error("db"))), logError }), 8, NOW);
    expect(result).toEqual({ ok: false, message: "Envanter bilgileri yüklenemedi. Lütfen sayfayı yenileyin." });
    expect(logError).toHaveBeenCalled();
  });
});
