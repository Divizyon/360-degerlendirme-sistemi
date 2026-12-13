import { describe, expect, it } from "vitest";

import { calculateSprintTotal } from "@/features/results/sprint-total";

import {
  buildProgramOverview,
  MIN_PROGRAM_PARTICIPANT_COUNT,
  pickCountedPeriods,
  type ProgramOverviewInput,
} from "./program-overview";

type Row = ProgramOverviewInput["participantResults"][number];

const combined = (
  periodId: string,
  participantId: string,
  competencyId: string,
  score: number | null,
  hiddenByThreshold = false,
): Row => ({ periodId, participantId, competencyId, relation: null, score, hiddenByThreshold });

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

// Ortalama hesabı testleri küçük örneklerle yazıldı; en az katılımcı kuralı aşağıda ayrıca denenir.
const averageOnly = (input: ProgramOverviewInput) => buildProgramOverview(input, { minParticipantCount: 1 });

describe("buildProgramOverview", () => {
  it("averages valid participant overall scores of published teams with equal weight and reports coverage", () => {
    // Ekip A: 2 kişi toplam 6, ekip B: 2 kişi toplam 8, ekip C yayımlanmadı.
    const overview = averageOnly({
      periods: [period("pa", 1), period("pb", 2), period("pc", 3, false)],
      periodTotals: [totals("pa", 6, 2), totals("pb", 8, 2), totals("pc", 1, 1)],
      participantResults: [],
      competencies,
    });

    expect(overview.teamCount).toBe(3);
    expect(overview.publishedTeamCount).toBe(2);
    // (6 + 8) / 4 = 3,5
    expect(overview.overall).toEqual({ average: 3.5, count: 4, hiddenByMinimum: false });
  });

  it("weights participants, not teams", () => {
    // Ekip A: 3 kişi toplam 3 (ort. 1), ekip B: 1 kişi 5. Katılımcı ortalaması 8/4 = 2; ekip ortalaması 3 olurdu.
    const overview = averageOnly({
      periods: [period("pa", 1), period("pb", 2)],
      periodTotals: [totals("pa", 3, 3), totals("pb", 5, 1)],
      participantResults: [],
      competencies,
    });

    expect(overview.overall).toEqual({ average: 2, count: 4, hiddenByMinimum: false });
  });

  it("uses the same participant set as the team card: sprint-total's peer threshold decides validity", () => {
    // Akranlardan biri bir yetkinliği atlasa bile geçerlilik sprint-total.ts'in completedPeerCount'una göre belirlenir.
    const sprint = calculateSprintTotal([
      { participantId: "u1", overall: { status: "scored", score: 4 }, completedPeerCount: 3 },
      { participantId: "u2", overall: { status: "scored", score: 2 }, completedPeerCount: 2 },
      { participantId: "u3", overall: { status: "missingData", missingTypeIds: ["teammate"] }, completedPeerCount: 0 },
    ]);

    const overview = averageOnly({
      periods: [period("pa", 1)],
      periodTotals: [totals("pa", sprint.total, sprint.scoredCount)],
      participantResults: [],
      competencies,
    });

    expect(overview.overall).toEqual({ average: sprint.average, count: 1, hiddenByMinimum: false });
  });

  it("skips periods without a valid score (empty total)", () => {
    const overview = averageOnly({
      periods: [period("pa", 1), period("pb", 2)],
      periodTotals: [totals("pa", null, 0), totals("pb", 4, 1)],
      participantResults: [],
      competencies,
    });

    expect(overview.overall).toEqual({ average: 4, count: 1, hiddenByMinimum: false });
  });

  it("averages each competency over participants; hidden or empty scores stay out of the denominator", () => {
    const overview = averageOnly({
      periods: [period("pa", 1), period("pb", 2), period("pc", 3, false)],
      periodTotals: [],
      participantResults: [
        combined("pa", "u1", "c1", 5),
        combined("pa", "u2", "c1", 5),
        combined("pb", "u3", "c1", 2),
        combined("pb", "u4", "c1", 1, true),
        combined("pa", "u1", "c2", null),
        // yayımlanmamış ekip: hesaba girmez
        combined("pc", "u5", "c1", 1),
      ],
      competencies,
    });

    // c1 katılımcı ortalaması (5 + 5 + 2) / 3 = 4; ekip ortalamalarının ortalaması (5 + 2) / 2 = 3,5 olurdu.
    expect(overview.competencies).toEqual([
      { competencyId: "c2", name: "Ekip çalışması", average: null, count: 0, hiddenByMinimum: false },
      { competencyId: "c1", name: "İletişim", average: 4, count: 3, hiddenByMinimum: false },
    ]);
  });

  it("does not count relation rows (self, mentor…) as competency scores", () => {
    const overview = averageOnly({
      periods: [period("pa", 1)],
      periodTotals: [],
      participantResults: [{ ...combined("pa", "u1", "c1", 5), relation: "self" }],
      competencies,
    });

    expect(overview.competencies).toEqual([]);
  });

  it("counts a team published twice in the sprint once, with its latest period", () => {
    const overview = averageOnly({
      periods: [period("old", 1, true, "2026-12-01T10:00:00Z"), period("new", 1, true, "2026-12-05T10:00:00Z")],
      periodTotals: [totals("old", 1, 1), totals("new", 5, 1)],
      participantResults: [combined("old", "u1", "c1", 1), combined("new", "u1", "c1", 5)],
      competencies,
    });

    expect(overview.teamCount).toBe(1);
    expect(overview.publishedTeamCount).toBe(1);
    expect(overview.overall).toEqual({ average: 5, count: 1, hiddenByMinimum: false });
    expect(overview.competencies).toEqual([{ competencyId: "c1", name: "İletişim", average: 5, count: 1, hiddenByMinimum: false }]);
  });

  it("does not fail when the same person is in two team periods of the sprint (counted in each, like the team cards)", () => {
    const overview = averageOnly({
      periods: [period("pa", 1), period("pb", 2)],
      periodTotals: [],
      participantResults: [combined("pa", "u1", "c1", 4), combined("pb", "u1", "c1", 2)],
      competencies,
    });

    expect(overview.competencies).toEqual([{ competencyId: "c1", name: "İletişim", average: 3, count: 2, hiddenByMinimum: false }]);
  });

  it("returns empty fields when no team is published", () => {
    expect(
      averageOnly({ periods: [period("pa", 1, false)], periodTotals: [], participantResults: [], competencies }),
    ).toEqual({ teamCount: 1, publishedTeamCount: 0, overall: { average: null, count: 0, hiddenByMinimum: false }, competencies: [] });
  });
});

describe("buildProgramOverview minimum participant rule (Tech Lead, 13 Aralık)", () => {
  const overviewWith = (overallCount: number, c1Count: number, c2Count: number) =>
    buildProgramOverview({
      periods: [period("pa", 1)],
      periodTotals: [totals("pa", 4 * overallCount, overallCount)],
      participantResults: [
        ...Array.from({ length: c1Count }, (_, i) => combined("pa", `a${i}`, "c1", 4)),
        ...Array.from({ length: c2Count }, (_, i) => combined("pa", `b${i}`, "c2", 3)),
      ],
      competencies,
    });

  it("uses 3 as the minimum", () => {
    expect(MIN_PROGRAM_PARTICIPANT_COUNT).toBe(3);
  });

  it("hides the overall average below the minimum and shows it at the minimum", () => {
    expect(overviewWith(2, 3, 3).overall).toEqual({ average: null, count: 2, hiddenByMinimum: true });
    expect(overviewWith(3, 3, 3).overall).toEqual({ average: 4, count: 3, hiddenByMinimum: false });
  });

  it("applies the minimum to each competency separately", () => {
    const { competencies: rows } = overviewWith(5, 2, 3);

    expect(rows).toEqual([
      { competencyId: "c2", name: "Ekip çalışması", average: 3, count: 3, hiddenByMinimum: false },
      { competencyId: "c1", name: "İletişim", average: null, count: 2, hiddenByMinimum: true },
    ]);
  });

  it("does not mark an average with no participants as hidden by the minimum", () => {
    expect(overviewWith(0, 0, 0).overall).toEqual({ average: null, count: 0, hiddenByMinimum: false });
  });

  it("counts participants of different teams together", () => {
    // İki ekipte 2 + 1 kişi: tek ekip için 3'ten az olsa da program düzeyinde 3 kişi var.
    const overview = buildProgramOverview({
      periods: [period("pa", 1), period("pb", 2)],
      periodTotals: [totals("pa", 8, 2), totals("pb", 4, 1)],
      participantResults: [],
      competencies,
    });

    expect(overview.overall).toEqual({ average: 4, count: 3, hiddenByMinimum: false });
  });
});
