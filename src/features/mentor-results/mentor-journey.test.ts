import { describe, expect, it } from "vitest";

import { iterationJourney, journeyIterations, type MentorJourney, metricValues, OVERALL_METRIC, shortSprintLabels, summarizeJourney, teamLabels, totalChange } from "./mentor-journey";

const point = (n: number, overall: number | null, byCompetency: Record<string, number | null>, evaluatorCount: number | null = 8) => ({
  periodId: `p${n}`,
  label: `Sprint ${n}`,
  iterationId: 2 as number | null,
  startsAt: "2026-10-05T00:00:00Z",
  endsAt: "2026-12-20T00:00:00Z",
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

  it("splits the journey by iteration, newest first", () => {
    const spring = { ...point(0, 3, { b: 3 }), iterationId: 1, startsAt: "2026-03-02T00:00:00Z", endsAt: "2026-03-20T00:00:00Z" };
    const all: MentorJourney = { ...journey, points: [spring, ...journey.points.map((p) => ({ ...p, byCompetency: { a: 4 } }))] };
    const iterations = journeyIterations(all.points);
    expect(iterations).toEqual([
      { key: "2", label: "Ekim 2026 – Aralık 2026" },
      { key: "1", label: "Mart 2026" },
    ]);
    expect(iterationJourney(all, "1")).toEqual({ points: [spring], competencies: [{ id: "b", name: "Ürün" }] });
    expect(iterationJourney(all, "2").competencies.map((c) => c.id)).toEqual(["a"]);
  });

  it("names the team only when the periods are of several teams", () => {
    const one = "360° Değerlendirme · Sprint 1 ara değerlendirme";
    expect(teamLabels([one, one])).toEqual([null, null]);
    expect(teamLabels([one, "Program İzleme · Sprint 1 ara değerlendirme"])).toEqual(["360° Değerlendirme", "Program İzleme"]);
  });

  it("reads the chosen score and its change from the shown decimals", () => {
    expect(metricValues(journey, OVERALL_METRIC)).toEqual([3.9, null, 4.1]);
    expect(metricValues(journey, "b")).toEqual([3.6, null, null]);
    expect(totalChange([3.94, null, 4.05])).toBe(0.2);
    expect(totalChange([4, null])).toBeNull();
  });
});
