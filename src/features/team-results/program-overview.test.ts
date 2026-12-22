import { describe, expect, it } from "vitest";

import { calculateSprintTotal } from "@/features/results/sprint-total";

import { buildProgramOverview, pickCountedPeriods, type ProgramOverviewInput } from "./program-overview";

type Row = ProgramOverviewInput["participantResults"][number];

const combined = (
  periodId: string,
  participantId: string,
  competencyId: string,
  score: number | null,
): Row => ({ periodId, participantId, competencyId, relation: null, score });

const period = (periodId: string, teamId: number, published = true, publishedAt: string | null = "2026-12-01T10:00:00Z") => ({
  periodId,
  teamId,
  published,
  publishedAt: published ? publishedAt : null,
});

const totals = (periodId: string, totalScore: number | null, scoredCount: number) => ({ periodId, totalScore, scoredCount });

const competencies = [
  { id: "c1", name: "İletişim" },
  { id: "c2", name: "Ekip çalışması" },
];

describe("pickCountedPeriods", () => {
  it("takes only the latest published period of a team (Tech Lead, 12 Aralık)", () => {
    const counted = pickCountedPeriods([
      period("p-early", 1, true, "2026-12-01T10:00:00Z"),
      period("p-late", 1, true, "2026-12-03T10:00:00Z"),
      period("p-draft", 1, false),
      period("p-other", 2),
    ]);

    expect(counted).toEqual(
      new Map([
        [1, "p-late"],
        [2, "p-other"],
      ]),
    );
  });

  it("skips teams with no published period", () => {
    expect(pickCountedPeriods([period("p1", 1, false)])).toEqual(new Map());
  });
});

describe("buildProgramOverview", () => {
  it("averages valid participant overall scores of published teams with equal weight and reports coverage", () => {
    // Ekip A: 2 kişi toplam 6, ekip B: 2 kişi toplam 8, ekip C yayımlanmadı.
    const overview = buildProgramOverview({
      periods: [period("pa", 1), period("pb", 2), period("pc", 3, false)],
      periodTotals: [totals("pa", 6, 2), totals("pb", 8, 2), totals("pc", 1, 1)],
      participantResults: [],
      competencies,
    });

    expect(overview.teamCount).toBe(3);
    expect(overview.publishedTeamCount).toBe(2);
    // (6 + 8) / 4 = 3,5
    expect(overview.overall).toEqual({ average: 3.5, count: 4 });
  });

  it("weights participants, not teams", () => {
    // Ekip A: 3 kişi toplam 3 (ort. 1), ekip B: 1 kişi 5. Katılımcı ortalaması 8/4 = 2; ekip ortalaması 3 olurdu.
    const overview = buildProgramOverview({
      periods: [period("pa", 1), period("pb", 2)],
      periodTotals: [totals("pa", 3, 3), totals("pb", 5, 1)],
      participantResults: [],
      competencies,
    });

    expect(overview.overall).toEqual({ average: 2, count: 4 });
  });

  it("uses the same participant set as the team card: sprint-total decides validity (1-2 peers count, 0 does not)", () => {
    // Akranlardan biri bir yetkinliği atlasa bile geçerlilik sprint-total.ts'in completedPeerCount'una göre belirlenir.
    // PO, 22 Aralık 2026: en az 3 akran şartı kalktı; 2 akranlı u2 sayılır, 0 akranlı u4 sayılmaz.
    const sprint = calculateSprintTotal([
      { participantId: "u1", overall: { status: "scored", score: 4 }, completedPeerCount: 3 },
      { participantId: "u2", overall: { status: "scored", score: 2 }, completedPeerCount: 2 },
      { participantId: "u3", overall: { status: "missingData", missingTypeIds: ["teammate"] }, completedPeerCount: 0 },
      { participantId: "u4", overall: { status: "scored", score: 5 }, completedPeerCount: 0 },
    ]);

    const overview = buildProgramOverview({
      periods: [period("pa", 1)],
      periodTotals: [totals("pa", sprint.total, sprint.scoredCount)],
      participantResults: [],
      competencies,
    });

    expect(sprint.scoredCount).toBe(2);
    expect(overview.overall).toEqual({ average: 3, count: 2 });
  });

  it("skips periods without a valid score (empty total)", () => {
    const overview = buildProgramOverview({
      periods: [period("pa", 1), period("pb", 2)],
      periodTotals: [totals("pa", null, 0), totals("pb", 4, 1)],
      participantResults: [],
      competencies,
    });

    expect(overview.overall).toEqual({ average: 4, count: 1 });
  });

  it("averages each competency over participants; empty scores stay out of the denominator", () => {
    const overview = buildProgramOverview({
      periods: [period("pa", 1), period("pb", 2), period("pc", 3, false)],
      periodTotals: [],
      participantResults: [
        combined("pa", "u1", "c1", 5),
        combined("pa", "u2", "c1", 5),
        combined("pb", "u3", "c1", 2),
        combined("pb", "u4", "c1", null),
        combined("pa", "u1", "c2", null),
        // yayımlanmamış ekip: hesaba girmez
        combined("pc", "u5", "c1", 1),
      ],
      competencies,
    });

    // c1 katılımcı ortalaması (5 + 5 + 2) / 3 = 4; ekip ortalamalarının ortalaması (5 + 2) / 2 = 3,5 olurdu.
    expect(overview.competencies).toEqual([
      { competencyId: "c2", name: "Ekip çalışması", average: null, count: 0 },
      { competencyId: "c1", name: "İletişim", average: 4, count: 3 },
    ]);
  });

  it("does not count relation rows (self, mentor…) as competency scores", () => {
    const overview = buildProgramOverview({
      periods: [period("pa", 1)],
      periodTotals: [],
      participantResults: [{ ...combined("pa", "u1", "c1", 5), relation: "self" }],
      competencies,
    });

    expect(overview.competencies).toEqual([]);
  });

  it("counts a team published twice in the sprint once, with its latest period", () => {
    const overview = buildProgramOverview({
      periods: [period("old", 1, true, "2026-12-01T10:00:00Z"), period("new", 1, true, "2026-12-05T10:00:00Z")],
      periodTotals: [totals("old", 1, 1), totals("new", 5, 1)],
      participantResults: [combined("old", "u1", "c1", 1), combined("new", "u1", "c1", 5)],
      competencies,
    });

    expect(overview.teamCount).toBe(1);
    expect(overview.publishedTeamCount).toBe(1);
    expect(overview.overall).toEqual({ average: 5, count: 1 });
    expect(overview.competencies).toEqual([{ competencyId: "c1", name: "İletişim", average: 5, count: 1 }]);
  });

  it("does not fail when the same person is in two team periods of the sprint (counted in each, like the team cards)", () => {
    const overview = buildProgramOverview({
      periods: [period("pa", 1), period("pb", 2)],
      periodTotals: [],
      participantResults: [combined("pa", "u1", "c1", 4), combined("pb", "u1", "c1", 2)],
      competencies,
    });

    expect(overview.competencies).toEqual([{ competencyId: "c1", name: "İletişim", average: 3, count: 2 }]);
  });

  it("returns empty fields when no team is published", () => {
    expect(
      buildProgramOverview({ periods: [period("pa", 1, false)], periodTotals: [], participantResults: [], competencies }),
    ).toEqual({ teamCount: 1, publishedTeamCount: 0, overall: { average: null, count: 0 }, competencies: [] });
  });
});
