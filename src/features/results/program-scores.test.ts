import { describe, expect, it } from "vitest";

import { formatScore } from "./calculate-results";
import {
  calculateProgramScores,
  type ProgramParticipantScores,
  type ProgramTeamResults,
} from "./program-scores";

const participant = (
  participantId: string,
  overallScore: number | null,
  competencies: Record<string, number | null> = {},
): ProgramParticipantScores => ({
  participantId,
  overallScore,
  competencyScores: Object.entries(competencies).map(([competencyId, score]) => ({ competencyId, score })),
});

const team = (
  teamId: number,
  participants: ProgramParticipantScores[],
  published = true,
): ProgramTeamResults => ({ teamId, published, participants });

describe("calculateProgramScores", () => {
  it("averages every valid participant score once, with equal weight (AC3)", () => {
    // Katılımcı ortalaması: (4 + 2 + 5 + 3) / 4 = 3,5.
    // Ekip ortalamalarının ortalaması olsaydı: (11/3 + 3) / 2 ≈ 3,33.
    const result = calculateProgramScores([
      team(1, [participant("p1", 4), participant("p2", 2), participant("p3", 5)]),
      team(2, [participant("p4", 3)]),
    ]);

    expect(result.overall).toEqual({ average: 3.5, count: 4 });
  });

  it("counts only published teams and reports the coverage (AC2)", () => {
    const result = calculateProgramScores([
      team(1, [participant("p1", 4)]),
      team(2, [participant("p2", 1)], false),
      team(3, [participant("p3", 2)]),
    ]);

    expect(result.teamCount).toBe(3);
    expect(result.publishedTeamCount).toBe(2);
    expect(result.overall).toEqual({ average: 3, count: 2 });
  });

  it("does not count a missing or hidden score as zero and leaves it out of the denominator (AC4)", () => {
    const result = calculateProgramScores([team(1, [participant("p1", 4), participant("p2", null)])]);

    expect(result.overall).toEqual({ average: 4, count: 1 });
  });

  it("averages each competency separately; an empty score leaves only that competency's denominator", () => {
    const result = calculateProgramScores([
      team(1, [
        participant("p1", 4, { c1: 4, c2: 2 }),
        participant("p2", 3, { c1: null, c2: 4 }),
      ]),
      team(2, [participant("p3", 5, { c1: 5, c2: 3 })]),
    ]);

    expect(result.competencies).toEqual([
      { competencyId: "c1", average: 4.5, count: 2 },
      { competencyId: "c2", average: 3, count: 3 },
    ]);
  });

  it("weights each participant equally in competency averages too, not each team", () => {
    // c1 katılımcı ortalaması: (5 + 5 + 2) / 3 = 4; ekip ortalamalarının ortalaması olsaydı: (5 + 2) / 2 = 3,5.
    const result = calculateProgramScores([
      team(1, [participant("p1", 5, { c1: 5 }), participant("p2", 5, { c1: 5 })]),
      team(2, [participant("p3", 2, { c1: 2 })]),
    ]);

    expect(result.competencies).toEqual([{ competencyId: "c1", average: 4, count: 3 }]);
  });

  it("accepts a boundary score with floating-point drift from weighted averaging", () => {
    // 1 × 0,333 + 1 × 0,333 + 1 × 0,334 → 0,9999999999999999 (calculateOverallScore'un ürettiği gibi)
    const drifted = [33.3, 33.3, 33.4].reduce((sum, weight) => sum + 1 * (weight / 100), 0);
    expect(drifted).toBeLessThan(1);

    const result = calculateProgramScores([team(1, [participant("p1", drifted, { c1: drifted })])]);

    expect(result.overall.average).toBeCloseTo(1, 10);
    expect(result.competencies[0]?.average).toBeCloseTo(1, 10);
  });

  it("leaves a field empty when it has no valid score", () => {
    const result = calculateProgramScores([team(1, [participant("p1", null, { c1: null })])]);

    expect(result.overall).toEqual({ average: null, count: 0 });
    expect(result.competencies).toEqual([{ competencyId: "c1", average: null, count: 0 }]);
  });

  it("returns empty fields when no team is published", () => {
    expect(calculateProgramScores([team(1, [participant("p1", 4, { c1: 4 })], false)])).toEqual({
      teamCount: 1,
      publishedTeamCount: 0,
      overall: { average: null, count: 0 },
      competencies: [],
    });
  });

  it("returns empty fields when the period has no teams", () => {
    expect(calculateProgramScores([])).toEqual({
      teamCount: 0,
      publishedTeamCount: 0,
      overall: { average: null, count: 0 },
      competencies: [],
    });
  });

  it("does not round in between; only the display rounds", () => {
    // (3,33 + 3,34 + 3,38) / 3 = 3,35 → ekranda "3,4"; ara yuvarlamayla 3,3 + 3,3 + 3,4 → 3,33 → "3,3" olurdu.
    const { overall } = calculateProgramScores([
      team(1, [participant("p1", 3.33), participant("p2", 3.34), participant("p3", 3.38)]),
    ]);

    expect(overall.average).toBeCloseTo(3.35, 10);
    expect(formatScore(overall.average!)).toBe("3,4");
  });

  it("accepts fractional scores, since participant scores are themselves averages", () => {
    expect(calculateProgramScores([team(1, [participant("p1", 3.75)])]).overall.average).toBe(3.75);
  });

  it.each([0.5, 5.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects an out-of-range score: %s", (score) => {
    expect(() => calculateProgramScores([team(1, [participant("p1", score)])])).toThrow(RangeError);
    expect(() => calculateProgramScores([team(1, [participant("p1", 3, { c1: score })])])).toThrow(RangeError);
  });

  it("does not validate scores of unpublished teams, since they are not used", () => {
    expect(() => calculateProgramScores([team(1, [participant("p1", 9)], false)])).not.toThrow();
  });

  it("rejects the same team twice", () => {
    expect(() => calculateProgramScores([team(1, []), team(1, [])])).toThrow(/Aynı ekip/);
  });

  it("rejects the same participant twice, so a score is never counted twice", () => {
    expect(() =>
      calculateProgramScores([team(1, [participant("p1", 4)]), team(2, [participant("p1", 4)])]),
    ).toThrow(/Aynı katılımcı/);
  });

  it("rejects the same competency twice for one participant", () => {
    const duplicated: ProgramParticipantScores = {
      participantId: "p1",
      overallScore: 4,
      competencyScores: [
        { competencyId: "c1", score: 4 },
        { competencyId: "c1", score: 2 },
      ],
    };

    expect(() => calculateProgramScores([team(1, [duplicated])])).toThrow(/Aynı yetkinlik/);
  });
});
