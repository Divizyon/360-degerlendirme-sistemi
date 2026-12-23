import { describe, expect, it } from "vitest";

import type { MyPeriodResultView } from "./load-my-results";
import {
  buildJourneyPeriod,
  competencyChanges,
  competencyOverall,
  journeyCompetencies,
  metricOf,
  othersScore,
  overallChange,
  relationWeights,
  shortPeriodLabels,
  strengthsAndGrowth,
} from "./my-journey";
import type { WeightBreakdown } from "./weight-breakdown-rows";

type Scores = [self: number | null, peer: number | null, mentor: number | null, program: number | null];
const RELATIONS = ["self", "teammate", "mentor", "program_team"] as const;
const scoresOf = (values: Scores) => ({ self: values[0], teammate: values[1], mentor: values[2], program_team: values[3] });

function view(id: string, competencies: Record<string, Scores>): MyPeriodResultView {
  return {
    period: { id, title: `Sprint ${id}` },
    competencies: Object.entries(competencies).map(([name, values]) => ({
      id: name,
      name,
      comments: [],
      relations: RELATIONS.map((relation, index) => ({
        relation,
        status: values[index] === null ? ("no_evaluation" as const) : ("scored" as const),
        score: values[index],
        raterCount: null,
        raters: [],
      })),
    })),
  };
}

const included = (type: string, weight: number) =>
  ({ kind: "included", type, label: type, weight, score: { status: "missing" } }) as const;
const breakdown: WeightBreakdown = {
  rows: [included("self", 20), included("teammate", 40), included("mentor", 40)],
  peerHidden: false,
  hasMissing: false,
};
const weights = relationWeights(breakdown);
const summary = { overall: { status: "scored", score: 3.8 }, typeScores: [{ type: "self", status: "scored", score: 4.2 }], weightBreakdown: breakdown } as const;
const period = (id: string, competencies: Record<string, Scores>) => buildJourneyPeriod(view(id, competencies), summary);

describe("competencyOverall", () => {
  it("weighs the relations like the overall score; the program team does not count", () => {
    expect(competencyOverall(scoresOf([5, 3, 4, 1]), weights)).toBeCloseTo(5 * 0.2 + 3 * 0.4 + 4 * 0.4);
  });

  it("averages the relations that scored it by their own weights", () => {
    expect(competencyOverall(scoresOf([4, 3, null, null]), weights)).toBeCloseTo((4 * 20 + 3 * 40) / 60);
  });

  it("has no score from the self evaluation alone or without weights", () => {
    expect(competencyOverall(scoresOf([4, null, null, 5]), weights)).toBeNull();
    expect(competencyOverall(scoresOf([4, 3, 3, 3]), null)).toBeNull();
  });
});

describe("othersScore", () => {
  it("is the weighted peer and mentor average, never the program team", () => {
    expect(othersScore(scoresOf([5, 3, 4, 1]), weights)).toBeCloseTo(3.5);
    expect(othersScore(scoresOf([5, null, 4, 1]), weights)).toBe(4);
    expect(othersScore(scoresOf([5, null, null, 1]), weights)).toBeNull();
  });
});

describe("relationWeights", () => {
  it("leaves out types without competency scores and is null when nothing is left", () => {
    expect(relationWeights({ ...breakdown, rows: [included("technical", 50), included("mentor", 50)] })).toEqual([
      { relation: "mentor", weight: 50 },
    ]);
    expect(relationWeights(null)).toBeNull();
  });
});

describe("buildJourneyPeriod", () => {
  it("takes the stored scores and averages only the program team", () => {
    const result = period("1", { A: [4, 3, 3, 2], B: [4, 3, 3, 4] });
    expect(result.overall).toBe(3.8);
    expect(result.scores).toEqual({ self: 4.2, teammate: null, mentor: null, program_team: 3 });
  });

  it("keeps the competency scores when the period scores could not be read", () => {
    const result = buildJourneyPeriod(view("1", { A: [4, 3, 3, null] }), null);
    expect(result.overall).toBeNull();
    expect(result.weights).toBeNull();
    expect(result.competencies[0].scores.teammate).toBe(3);
  });

  it("never passes on the score of a hidden cell", () => {
    const hidden = view("1", { A: [4, 3, 3, null] });
    hidden.competencies[0].relations[1] = { ...hidden.competencies[0].relations[1], status: "insufficient_responses", score: 4.8 };
    expect(buildJourneyPeriod(hidden, summary).competencies[0].scores.teammate).toBeNull();
  });
});

describe("changes", () => {
  it("subtracts the shown one decimal scores", () => {
    const [change] = competencyChanges(period("1", { A: [3, 3.14, null, null] }), period("2", { A: [3, 3.36, null, null] }), "teammate");
    // 3,1 → 3,4 on the screen.
    expect(change.difference).toBe(0.3);
  });

  it("gives no overall difference when other relations scored the competency", () => {
    const first = period("1", { A: [4, 3, null, null] });
    const second = period("2", { A: [4, 3, 5, null] });
    expect(overallChange(first.competencies[0], second.competencies[0])).toBeNull();
    const [change] = competencyChanges(first, second);
    expect(change.first).not.toBeNull();
    expect(change.second).not.toBeNull();
    expect(change.difference).toBeNull();
  });

  it("lists a competency of one period only, without a difference", () => {
    const changes = competencyChanges(period("1", { A: [4, 3, 3, null] }), period("2", { B: [4, 3, 3, null] }));
    expect(changes.map(({ name, difference }) => [name, difference])).toEqual([["A", null], ["B", null]]);
  });
});

describe("journeyCompetencies and metricOf", () => {
  it("sorts by Turkish name and finds one competency of a period", () => {
    const one = period("1", { Öğrenme: [4, 3, 3, null], İletişim: [4, 2, 2, null], Ortak: [4, 3, 3, null] });
    expect(journeyCompetencies([one]).map((item) => item.name)).toEqual(["İletişim", "Ortak", "Öğrenme"]);
    expect(metricOf(one, "İletişim")?.others).toBe(2);
    expect(metricOf(one, "yok")).toBeNull();
    expect(metricOf(one, "overall")).toBe(one);
  });
});

describe("comment-only competencies", () => {
  it("are left out of the lists", () => {
    const one = period("1", { A: [4, 3, 3, null], Yorum: [null, null, null, null] });
    expect(journeyCompetencies([one]).map((item) => item.name)).toEqual(["A"]);
    expect(competencyChanges(one, one).map((item) => item.name)).toEqual(["A"]);
  });
});

describe("shortPeriodLabels", () => {
  it("drops the parts every title shares", () => {
    expect(shortPeriodLabels(["Demo · Ekip A · Sprint 1", "Demo · Ekip A · Sprint 2"])).toEqual(["Sprint 1", "Sprint 2"]);
    expect(shortPeriodLabels(["Sprint 4 · Marketplace", "Sprint 5 · Marketplace"])).toEqual(["Sprint 4", "Sprint 5"]);
  });

  it("keeps full titles when a label would be empty", () => {
    expect(shortPeriodLabels(["Sprint 1", "Sprint 1 · 2. değerlendirme"])).toEqual(["Sprint 1", "Sprint 1 · 2. değerlendirme"]);
    expect(shortPeriodLabels(["Sprint 1"])).toEqual(["Sprint 1"]);
  });
});

describe("strengthsAndGrowth", () => {
  it("ranks by the others' score and never puts a competency in both lists", () => {
    const three = period("1", { A: [1, 5, 5, null], B: [5, 3, 3, null], C: [5, 2, 2, null], D: [5, null, null, 5] });
    expect(strengthsAndGrowth(three)).toEqual({ strengths: [{ name: "A", score: 5 }], growth: [{ name: "C", score: 2 }] });
  });
});
