import { describe, expect, it } from "vitest";

import {
  buildSprintComparison,
  buildSprintTrend,
  buildTeamCompetencyAverages,
  previousSprintDelta,
  sprintScore,
  teamExtremes,
} from "./team-results-extras";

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

describe("sprintScore (Efe, 21 Ara)", () => {
  it("sprintin bütün değerlendirmeleri (turlar dahil), bütün katılımcılar: Σ toplam ÷ Σ sayı", () => {
    const totals = [
      // Ekip 10'un ara ve sonu değerlendirmesi ikisi de girer.
      { periodId: "ara", totalScore: 10, scoredCount: 5 },
      { periodId: "sonu", totalScore: 20, scoredCount: 5 },
      { periodId: "diger", totalScore: 6, scoredCount: 2 },
      { periodId: "baska-sprint", totalScore: 50, scoredCount: 10 },
    ];
    expect(sprintScore(["ara", "sonu", "diger"], totals)).toEqual({ average: 3, count: 12 });
    expect(sprintScore([], totals)).toEqual({ average: null, count: 0 });
  });
});

describe("buildSprintComparison", () => {
  it("iterasyonun her sprinti bir satır; puansız sprint null; çizgi bütün sprintlerin ortalaması; katılım yüzdesi", () => {
    const result = buildSprintComparison({
      sprintsOldestFirst: [
        { id: 1, name: "Sprint 1" },
        { id: 2, name: "Sprint 2", endsLabel: "14 Oca" },
      ],
      periods: [
        { id: "a", sprintId: 1 },
        { id: "b", sprintId: 1 },
      ],
      totals: [
        { periodId: "a", totalScore: 8, scoredCount: 2 },
        { periodId: "b", totalScore: 3, scoredCount: 1 },
      ],
      participation: [
        { periodId: "a", assignedCount: 10, completedCount: 9 },
        { periodId: "b", assignedCount: 10, completedCount: 6 },
        { periodId: "x", assignedCount: 5, completedCount: 0 },
      ],
    });
    expect(result.rows).toEqual([
      { sprintId: 1, name: "Sprint 1", published: true, average: 11 / 3, percent: 75 },
      { sprintId: 2, name: "Sprint 2", published: false, endsLabel: "14 Oca", average: null, percent: null },
    ]);
    expect(result.programAverage).toBeCloseTo(11 / 3);
  });
});

describe("teamExtremes", () => {
  const team = (teamId: number, overall: number | null, round = 1) => ({ teamId, teamName: `T${teamId}`, round, overall });

  it("en yüksek ve en düşük ekip; puansız ekip girmez, ekibin puanlı son değerlendirmesi sayılır", () => {
    expect(teamExtremes([team(1, 3.4), team(2, 5, 1), team(2, 3.7, 2), team(2, null, 3), team(3, null)])).toEqual({
      highest: { name: "T2", score: 3.7 },
      lowest: { name: "T1", score: 3.4 },
    });
  });

  it("karşılaştıracak iki farklı puan yoksa null", () => {
    expect(teamExtremes([])).toBeNull();
    expect(teamExtremes([team(1, 3), team(2, null)])).toBeNull();
    expect(teamExtremes([team(1, 3), team(2, 3)])).toBeNull();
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
