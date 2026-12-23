// loadSprintDetail (088): yetki sırası, bulunamayan sprint, ek bölümlerin okunması ve hata durumunda null olması.
// Sahte bağımlılıklar; gerçek kişi yok.
import { describe, expect, it, vi } from "vitest";

import type { TeamResultsPageData } from "@/features/team-results/load-team-results";
import type { ResultsOverviewData } from "@/features/team-results/overview-rows";

import {
  countComments,
  loadSprintDetail,
  personScores,
  relationScores,
  SPRINT_DETAIL_MESSAGES,
  type LoadSprintDetailDeps,
} from "./load-sprint-detail";

const overview: ResultsOverviewData = {
  iterationId: 12,
  iterationName: "Aralık 2026 dönemi",
  periods: [
    { iterationId: 11, name: "Kasım 2026", label: "Kasım", shortLabel: "Kas" },
    { iterationId: 12, name: "Aralık 2026", label: "Aralık", shortLabel: "Ara" },
  ],
  rows: [
    { sprintId: 41, sprintName: "Kod", iterationId: 11, average: 4.0, people: 2, distinctPeople: null, submitted: 4, expected: 4 },
    { sprintId: 41, sprintName: "Kod", iterationId: 12, average: 4.2, people: 2, distinctPeople: 2, submitted: 4, expected: 4 },
  ],
  peopleCount: 2,
  competencyRows: [
    { competencyId: "c1", name: "İletişim", sprintId: 41, iterationId: 11, average: 4.0 },
    { competencyId: "c1", name: "İletişim", sprintId: 41, iterationId: 12, average: 4.2 },
  ],
};

const page = (data: Partial<TeamResultsPageData> = {}): TeamResultsPageData => ({
  sprints: [{ id: 41, name: "Kod" }],
  selectedSprint: { id: 41, name: "Kod" },
  teams: [],
  programOverview: null,
  overview,
  ...data,
});

function deps(overrides: Partial<LoadSprintDetailDeps> = {}): LoadSprintDetailDeps & { calls: string[] } {
  const calls: string[] = [];
  const log = <T,>(name: string, value: T) => {
    calls.push(name);
    return value;
  };
  return {
    calls,
    authorize: async () => log("authorize", { ok: true as const }),
    loadOverview: async () => log("loadOverview", { ok: true as const, data: page() }),
    listIterationSprints: async () =>
      log("listIterationSprints", [
        { id: 41, name: "Kod", iteration_id: 12 },
        { id: 31, name: " kod ", iteration_id: 11 },
        { id: 32, name: "Tasarım", iteration_id: 11 },
      ]),
    listPublishedPeriods: async () =>
      log("listPublishedPeriods", [
        { id: "p-now", sprint_id: 41 },
        { id: "p-old", sprint_id: 31 },
      ]),
    listRelationResults: async () =>
      log("listRelationResults", [
        { period_id: "p-now", participant_id: "u1", competency_id: "c1", rater_type: "self", rater_id: null, avg_score: 4 },
        { period_id: "p-now", participant_id: "u2", competency_id: "c1", rater_type: "self", rater_id: null, avg_score: 3 },
        { period_id: "p-now", participant_id: "u1", competency_id: "c1", rater_type: "teammate", rater_id: null, avg_score: 4.5 },
        { period_id: "p-now", participant_id: "u1", competency_id: "c1", rater_type: "mentor", rater_id: "m1", avg_score: 1 },
      ]),
    listOverallScores: async () =>
      log("listOverallScores", [
        { period_id: "p-now", participant_id: "u1", score: 4.4 },
        { period_id: "p-now", participant_id: "u2", score: 4.0 },
        { period_id: "p-old", participant_id: "u1", score: 4.1 },
      ]),
    listUsers: async () => log("listUsers", [{ id: "u1", name: "Ada", surname: "Test" }]),
    canReadComments: async () => log("canReadComments", true),
    listComments: async () => log("listComments", [{ texts: ["İyi", " ", "Daha erken sorabilir"] }, { texts: null }]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadSprintDetail", () => {
  it("yetki reddedilirse başka okuma yapılmaz", async () => {
    const d = deps({ authorize: async () => ({ ok: false, message: "Yetkiniz yok." }) });
    await expect(loadSprintDetail(41, 12, d)).resolves.toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(d.calls).toEqual([]);
  });

  it("gerçek veri: özet, ilişki puanları, kişiler ve yorum sayısı", async () => {
    const d = deps();
    const result = await loadSprintDetail(41, 12, d);
    expect(d.calls[0]).toBe("authorize");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const model = result.data;
    expect([model.key, model.sample, model.backHref, model.score, model.delta]).toEqual([
      "41",
      false,
      "/sonuclar/ekipler?iterasyon=12",
      4.2,
      0.2,
    ]);
    expect(model.competencyScores?.rows[0]).toMatchObject({ name: "İletişim", self: 3.5, team: 4.5, manager: null, average: 4.2 });
    expect(model.stats.improvedPeople).toEqual({ improved: 1, total: 1, caption: "En büyük artış: Ada Test +0,30" });
    expect(model.stats.comments).toEqual({ count: 2, perPerson: 1 });
  });

  it("ek okumalar hata verirse yalnız o bölüm null olur", async () => {
    const fail = async () => {
      throw new Error("RLS");
    };
    const d = deps({ listRelationResults: fail, listOverallScores: fail, listComments: fail });
    const result = await loadSprintDetail(41, 12, d);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.competencyScores?.rows[0]).toMatchObject({ self: null, team: null, manager: null });
    expect(result.data.stats.improvedPeople).toBeNull();
    expect(result.data.stats.comments).toBeNull();
    expect(result.data.score).toBe(4.2);
    expect(d.logError).toHaveBeenCalledTimes(3);
  });

  it("yorum izni yoksa yorum okunmaz; ad okunamazsa kişi kartı adsız", async () => {
    const d = deps({
      canReadComments: async () => false,
      listUsers: async () => {
        throw new Error("RLS");
      },
    });
    const result = await loadSprintDetail(41, 12, d);
    expect(d.calls).not.toContain("listComments");
    if (!result.ok) throw new Error("ok bekleniyordu");
    expect(result.data.stats.comments).toBeNull();
    expect(result.data.stats.improvedPeople).toEqual({ improved: 1, total: 1, caption: null });
  });

  it("sprint başka dönemdeyse ya da özet yoksa bulunamadı", async () => {
    const other = deps({ loadOverview: async () => ({ ok: true, data: page({ selectedSprint: { id: 40, name: "Eski" } }) }) });
    await expect(loadSprintDetail(41, 12, other)).resolves.toEqual({ ok: false, message: SPRINT_DETAIL_MESSAGES.notFound });
    const none = deps({ loadOverview: async () => ({ ok: true, data: page({ overview: null }) }) });
    await expect(loadSprintDetail(41, 12, none)).resolves.toEqual({ ok: false, message: SPRINT_DETAIL_MESSAGES.notFound });
    const failed = deps({ loadOverview: async () => ({ ok: false, message: "Ekip sonuçları yüklenemedi." }) });
    await expect(loadSprintDetail(41, null, failed)).resolves.toEqual({ ok: false, message: "Ekip sonuçları yüklenemedi." });
  });

  it("beklenmeyen hata genel mesajla döner", async () => {
    const d = deps({
      loadOverview: async () => {
        throw new Error("boom");
      },
    });
    await expect(loadSprintDetail(41, 12, d)).resolves.toEqual({ ok: false, message: SPRINT_DETAIL_MESSAGES.loadFailed });
    expect(d.logError).toHaveBeenCalled();
  });
});

describe("yardımcılar", () => {
  it("relationScores: değerlendirici satırları (rater_id dolu) girmez", () => {
    expect(
      relationScores(
        ["p"],
        [
          { period_id: "p", participant_id: "a", competency_id: "c", rater_type: "mentor", rater_id: null, avg_score: 4 },
          { period_id: "p", participant_id: "a", competency_id: "c", rater_type: "mentor", rater_id: "m", avg_score: 1 },
          { period_id: "x", participant_id: "a", competency_id: "c", rater_type: "self", rater_id: null, avg_score: 1 },
        ],
      ),
    ).toEqual([{ competencyId: "c", self: null, team: null, manager: 4 }]);
  });

  it("personScores: turların ortalaması, önceki dönem ayrı", () => {
    expect(
      personScores(
        ["a", "b"],
        ["old"],
        [
          { period_id: "a", participant_id: "u", score: 4 },
          { period_id: "b", participant_id: "u", score: 4.5 },
          { period_id: "old", participant_id: "u", score: 3.9 },
          { period_id: "old", participant_id: "gone", score: 3 },
        ],
        new Map([["u", "Ada"]]),
      ),
    ).toEqual([{ name: "Ada", current: 4.25, previous: 3.9 }]);
  });

  it("countComments: boş metin sayılmaz", () => {
    expect(countComments([{ texts: ["a", "", "b"] }, { texts: null }, {}])).toBe(2);
  });
});
