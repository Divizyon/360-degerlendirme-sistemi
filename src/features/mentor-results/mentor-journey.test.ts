import { describe, expect, it } from "vitest";

import { type MentorJourney, metricValues, OVERALL_METRIC, shortSprintLabels, summarizeJourney, totalChange } from "./mentor-journey";

const point = (n: number, overall: number | null, byCompetency: Record<string, number | null>, evaluatorCount: number | null = 8) => ({
  periodId: `p${n}`,
  label: `Sprint ${n}`,
  overall,
  byCompetency,
  evaluatorCount,
});
const journey: MentorJourney = {
  points: [point(1, 3.9, { a: 4.2, b: 3.6 }), point(2, null, {}, null), point(3, 4.1, { a: 4.4 }, 9)],
  competencies: [
    { id: "a", name: "Teknik" },
    { id: "b", name: "Ürün" },
  ],
};

describe("mentor journey", () => {
  it("averages scored periods only; a missing score is never 0", () => {
    const summary = summarizeJourney(journey);
    expect(summary.average).toBeCloseTo(4);
    expect(summary.highest).toMatchObject({ name: "Teknik" });
    expect(summary.highest?.score).toBeCloseTo(4.3);
    expect(summary.lowest).toEqual({ name: "Ürün", score: 3.6 });
    expect([summary.scoredCount, summary.evaluationCount]).toEqual([2, 17]);
  });

  it("does not guess a count or a lowest it does not have", () => {
    const summary = summarizeJourney({ points: [point(1, 4, { a: 4 }, null)], competencies: [journey.competencies[0]!] });
    expect([summary.lowest, summary.evaluationCount]).toEqual([null, null]);
    expect(summarizeJourney({ points: [], competencies: [] }).average).toBeNull();
  });

  it("labels every period by its sprint only", () => {
    expect(
      shortSprintLabels(["Bahar · Sprint 1 sonu değerlendirme", "Program İzleme · Sprint 1 sonu değerlendirme", "360° Değerlendirme · Sprint 2 ara değerlendirme"]),
    ).toEqual(["S1 sonu", "S1 sonu", "S2 ara"]);
  });

  it("reads the chosen score and its change from the shown decimals", () => {
    expect(metricValues(journey, OVERALL_METRIC)).toEqual([3.9, null, 4.1]);
    expect(metricValues(journey, "b")).toEqual([3.6, null, null]);
    expect(totalChange([3.94, null, 4.05])).toBe(0.2);
    expect(totalChange([4, null])).toBeNull();
  });
});
