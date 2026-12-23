// loadTeamDetail (088; sprint + ekip): yetki sırası, bulunamayan sprint/ekip (404), ek bölümlerin okunması, hata
// durumunda null olması ve rol: direktörde kişi adı hiç okunmaz (ADR-0005). Sahte bağımlılıklar; gerçek kişi yok.
import { describe, expect, it, vi } from "vitest";

import type { TeamResultsPageData } from "@/features/team-results/load-team-results";
import type { ResultsOverviewData } from "@/features/team-results/overview-rows";
import type { OverviewTeamRow } from "@/features/team-results/team-overview-rows";

import {
  canSeeNames,
  countComments,
  loadTeamDetail,
  personScores,
  relationScores,
  TEAM_DETAIL_MESSAGES,
  type LoadTeamDetailDeps,
} from "./load-sprint-detail";

const teamRow = (overrides: Partial<OverviewTeamRow>): OverviewTeamRow => ({
  key: "41-7",
  sprintId: 41,
  sprintName: "Kod",
  teamId: 7,
  teamName: "Çınar",
  periodIds: ["p-now"],
  average: 4.2,
  people: 2,
  distinctPeople: 2,
  submitted: 4,
  expected: 4,
  history: [{ iterationId: 11, baseline: { value: 4.0, source: "team" } }],
  competencies: [{ competencyId: "c1", name: "İletişim", average: 4.2, baseline: { value: 4.0, source: "team" } }],
  ...overrides,
});

const overview: ResultsOverviewData = {
  iterationId: 12,
  iterationName: "Aralık 2026 dönemi",
  periods: [
    { iterationId: 11, name: "Kasım 2026", label: "Kasım", shortLabel: "Kas" },
    { iterationId: 12, name: "Aralık 2026", label: "Aralık", shortLabel: "Ara" },
  ],
  rows: [],
  peopleCount: 3,
  teamRows: [
    teamRow({}),
    teamRow({ key: "41-8", teamId: 8, teamName: "Ardıç", periodIds: ["p-other"], average: 4.0, people: 1, distinctPeople: 1 }),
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

const TARGET = { sprintId: 41, teamId: 7, iterationId: 12 };

function deps(overrides: Partial<LoadTeamDetailDeps> = {}): LoadTeamDetailDeps & { calls: string[] } {
  const calls: string[] = [];
  const log = <T,>(name: string, value: T) => {
    calls.push(name);
    return value;
  };
  return {
    calls,
    authorize: async () => log("authorize", { ok: true as const, role: "program_ekibi" as const }),
    loadOverview: async () => log("loadOverview", { ok: true as const, data: page() }),
    listIterationSprints: async () =>
      log("listIterationSprints", [
        { id: 31, name: "Kod", iteration_id: 11 },
        { id: 32, name: "Tasarım", iteration_id: 11 },
      ]),
    listPublishedPeriods: async () =>
      log("listPublishedPeriods", [
        { id: "p-old", sprint_id: 31 },
        { id: "p-old-2", sprint_id: 32 },
      ]),
    listRelationResults: async () =>
      log("listRelationResults", [
        { period_id: "p-now", participant_id: "u1", competency_id: "c1", rater_type: "self", rater_id: null, avg_score: 4 },
        { period_id: "p-now", participant_id: "u2", competency_id: "c1", rater_type: "self", rater_id: null, avg_score: 3 },
        { period_id: "p-now", participant_id: "u1", competency_id: "c1", rater_type: "teammate", rater_id: null, avg_score: 4.5 },
        { period_id: "p-now", participant_id: "u1", competency_id: "c1", rater_type: "mentor", rater_id: "m1", avg_score: 1 },
      ]),
    listOverallScores: async (periodIds) =>
      log(
        "listOverallScores",
        [
          { period_id: "p-now", participant_id: "u1", score: 4.4 },
          { period_id: "p-now", participant_id: "u2", score: 4.0 },
          { period_id: "p-old", participant_id: "u1", score: 4.1 },
          // u2 önceki dönemde başka ekipteydi: yine sayılır.
          { period_id: "p-old-2", participant_id: "u2", score: 4.2 },
        ].filter((row) => periodIds.includes(row.period_id)),
      ),
    listUsers: async () =>
      log("listUsers", [
        { id: "u1", name: "Ada", surname: "Test" },
        { id: "u2", name: "Bora", surname: "Deneme" },
      ]),
    canReadComments: async () => log("canReadComments", true),
    listComments: async () => log("listComments", [{ texts: ["İyi", " ", "Daha erken sorabilir"] }, { texts: null }]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadTeamDetail", () => {
  it("yetki reddedilirse başka okuma yapılmaz", async () => {
    const d = deps({ authorize: async () => ({ ok: false, message: "Yetkiniz yok." }) });
    await expect(loadTeamDetail(TARGET, d)).resolves.toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(d.calls).toEqual([]);
  });

  it("program ekibi: özet, ilişki puanları, kişiler adlarıyla ve yorum sayısı", async () => {
    const loadOverview = vi.fn(async () => ({ ok: true as const, data: page() }));
    const d = deps({ loadOverview });
    const result = await loadTeamDetail(TARGET, d);
    expect(d.calls[0]).toBe("authorize");
    // Ekip filtresi verilmez: sıra için sprintin bütün ekipleri gerekir.
    expect(loadOverview).toHaveBeenCalledWith({ iterationId: 12, sprintId: 41 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const model = result.data;
    expect([model.teamName, model.sprintName, model.backHref, model.score, model.delta]).toEqual([
      "Çınar",
      "Kod",
      "/sonuclar/ekipler?iterasyon=12",
      4.2,
      0.2,
    ]);
    expect(model.stats.rank).toEqual({ position: 1, total: 2, caption: "Ardıç 4,00 ile ikinci" });
    expect(model.competencyScores?.rows[0]).toMatchObject({ name: "İletişim", self: 3.5, team: 4.5, manager: null, average: 4.2 });
    expect(model.stats.improvedPeople).toEqual({ improved: 1, total: 2, caption: "En büyük artış: Ada Test +0,30" });
    expect(model.stats.comments).toEqual({ count: 2, perPerson: 1 });
    expect(d.calls).toContain("listUsers");
    expect(model.recommendations.some((item) => item.title === "Bora Deneme ile birebir görüşün")).toBe(true);
  });

  it("önceki puan: kişinin önceki dönemdeki bütün yayımlanmış dönemlerinden, yalnız ekibin kişileri", async () => {
    const listOverallScores = vi.fn(deps().listOverallScores);
    const listIterationSprints = vi.fn(deps().listIterationSprints);
    await loadTeamDetail(TARGET, deps({ listOverallScores, listIterationSprints }));
    expect(listIterationSprints).toHaveBeenCalledWith([11]);
    expect(listOverallScores).toHaveBeenNthCalledWith(1, ["p-now"]);
    expect(listOverallScores).toHaveBeenNthCalledWith(2, ["p-old", "p-old-2"], ["u1", "u2"]);
  });

  it("direktör: kişi adı hiç okunmaz; kartta ve önerilerde isim yok, yalnız sayı", async () => {
    const listUsers = vi.fn(deps().listUsers);
    const d = deps({ authorize: async () => ({ ok: true, role: "direktor" }), listUsers });
    const result = await loadTeamDetail(TARGET, d);
    expect(listUsers).not.toHaveBeenCalled();
    if (!result.ok) throw new Error("ok bekleniyordu");
    expect(result.data.stats.improvedPeople).toEqual({ improved: 1, total: 2, caption: "Kasım'a göre" });
    const text = JSON.stringify(result.data);
    for (const name of ["Ada", "Bora", "Test", "Deneme"]) expect(text).not.toContain(name);
    expect(text).not.toContain("birebir");
  });

  it("canSeeNames: yalnız program ekibi", () => {
    expect(canSeeNames("program_ekibi")).toBe(true);
    expect(canSeeNames("direktor")).toBe(false);
    expect(canSeeNames("mentor")).toBe(false);
    expect(canSeeNames("katilimci")).toBe(false);
  });

  it("ek okumalar hata verirse yalnız o bölüm null olur", async () => {
    const fail = async () => {
      throw new Error("RLS");
    };
    const d = deps({ listRelationResults: fail, listOverallScores: fail, listComments: fail });
    const result = await loadTeamDetail(TARGET, d);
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
    const result = await loadTeamDetail(TARGET, d);
    expect(d.calls).not.toContain("listComments");
    if (!result.ok) throw new Error("ok bekleniyordu");
    expect(result.data.stats.comments).toBeNull();
    expect(result.data.stats.improvedPeople).toEqual({ improved: 1, total: 2, caption: "Kasım'a göre" });
  });

  it("sprint başka dönemdeyse, özet yoksa ya da ekip bu sprintte yoksa bulunamadı (404)", async () => {
    const notFound = { ok: false, message: TEAM_DETAIL_MESSAGES.notFound, notFound: true };
    const other = deps({ loadOverview: async () => ({ ok: true, data: page({ selectedSprint: { id: 40, name: "Eski" } }) }) });
    await expect(loadTeamDetail(TARGET, other)).resolves.toEqual(notFound);
    const none = deps({ loadOverview: async () => ({ ok: true, data: page({ overview: null }) }) });
    await expect(loadTeamDetail(TARGET, none)).resolves.toEqual(notFound);
    await expect(loadTeamDetail({ ...TARGET, teamId: 99 }, deps())).resolves.toEqual(notFound);
    const failed = deps({ loadOverview: async () => ({ ok: false, message: "Ekip sonuçları yüklenemedi." }) });
    await expect(loadTeamDetail({ ...TARGET, iterationId: null }, failed)).resolves.toEqual({
      ok: false,
      message: "Ekip sonuçları yüklenemedi.",
    });
  });

  it("beklenmeyen hata genel mesajla döner", async () => {
    const d = deps({
      loadOverview: async () => {
        throw new Error("boom");
      },
    });
    await expect(loadTeamDetail(TARGET, d)).resolves.toEqual({ ok: false, message: TEAM_DETAIL_MESSAGES.loadFailed });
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

  it("personScores: turların ortalaması, önceki dönem ayrı; ad yoksa null", () => {
    const rows = [
      { period_id: "a", participant_id: "u", score: 4 },
      { period_id: "b", participant_id: "u", score: 4.5 },
      { period_id: "old", participant_id: "u", score: 3.9 },
      { period_id: "old", participant_id: "gone", score: 3 },
    ];
    expect(personScores(["a", "b"], ["old"], rows, new Map([["u", "Ada"]]))).toEqual([
      { name: "Ada", current: 4.25, previous: 3.9 },
    ]);
    expect(personScores(["a", "b"], ["old"], rows, null)).toEqual([{ name: null, current: 4.25, previous: 3.9 }]);
  });

  it("countComments: boş metin sayılmaz", () => {
    expect(countComments([{ texts: ["a", "", "b"] }, { texts: null }, {}])).toBe(2);
  });
});
