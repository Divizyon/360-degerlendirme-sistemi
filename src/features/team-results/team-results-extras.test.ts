import { describe, expect, it } from "vitest";

import { buildSprintTrend, buildTeamCompetencyAverages, previousSprintDelta } from "./team-results-extras";

describe("buildSprintTrend", () => {
  it("her sprint için geçerli puan toplamı / sayısı; puansız sprint null", () => {
    const trend = buildSprintTrend({
      sprintsOldestFirst: [
        { id: 1, name: "S1" },
        { id: 2, name: "S2" },
        { id: 3, name: "S3" },
      ],
      periods: [
        { id: "a", sprintId: 1 },
        { id: "b", sprintId: 1 },
        { id: "c", sprintId: 2 },
        { id: "d", sprintId: 3 },
      ],
      totals: [
        { periodId: "a", totalScore: 9, scoredCount: 3 },
        { periodId: "b", totalScore: 4, scoredCount: 1 },
        { periodId: "c", totalScore: 7, scoredCount: 2 },
        { periodId: "d", totalScore: null, scoredCount: 0 },
      ],
    });
    expect(trend.map((p) => p.average)).toEqual([3.25, 3.5, null]);
    expect(previousSprintDelta(trend, 2)).toBeCloseTo(0.25);
    expect(previousSprintDelta(trend, 1)).toBeNull();
    expect(previousSprintDelta(trend, 3)).toBeNull();
  });
});

describe("buildTeamCompetencyAverages", () => {
  it("boş puanı atlar, sıfır saymaz; hiç geçerli puan yoksa null", () => {
    const result = buildTeamCompetencyAverages([
      { periodId: "p", competencyId: "c1", score: 4 },
      { periodId: "p", competencyId: "c1", score: 3 },
      { periodId: "p", competencyId: "c1", score: null },
      { periodId: "p", competencyId: "c2", score: null },
      { periodId: "p", competencyId: null, score: 5 },
    ]);
    expect(result).toEqual([
      { periodId: "p", competencyId: "c1", average: 3.5 },
      { periodId: "p", competencyId: "c2", average: null },
    ]);
  });

  it("tek katılımcılı ekipte de ortalama yazar (en az 3 şartı yok, PO 22 Aralık 2026)", () => {
    expect(buildTeamCompetencyAverages([{ periodId: "p", competencyId: "c1", score: 2 }])).toEqual([
      { periodId: "p", competencyId: "c1", average: 2 },
    ]);
  });
});
