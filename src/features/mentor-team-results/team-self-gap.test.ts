import { describe, expect, it } from "vitest";

import { countSelfGapLabels, teamSelfGap } from "./team-self-gap";

const cell = (score: number | null) => ({ score, participantCount: score === null ? 0 : 3 });

describe("teamSelfGap", () => {
  it("öz − akran ve mentor ortalaması; eşikte etiketler", () => {
    expect(teamSelfGap({ self: cell(4.5), teammate: cell(3.5), mentor: cell(3.5) })?.label).toBe("blindSpot");
    expect(teamSelfGap({ self: cell(2.5), teammate: cell(3.5), mentor: cell(3.5) })?.label).toBe("hiddenStrength");
    expect(teamSelfGap({ self: cell(3.6), teammate: cell(3.5), mentor: cell(3.5) })?.label).toBeNull();
  });

  it("gizli akran puanında yalnız mentorla, öz yoksa hiç hesaplanmaz", () => {
    expect(teamSelfGap({ self: cell(4), teammate: cell(null), mentor: cell(3) })?.gap).toBe(1);
    expect(teamSelfGap({ self: cell(null), teammate: cell(3), mentor: cell(3) })).toBeNull();
  });
});

describe("countSelfGapLabels", () => {
  it("etiketli yetkinlikleri sayar, hesaplanamıyorsa null", () => {
    const competency = (id: string, self: number | null) => ({
      id,
      name: id,
      score: cell(3.5),
      self: cell(self),
      teammate: cell(3.5),
      mentor: cell(3.5),
    });
    const base = { overall: cell(3.5), byType: { self: cell(3.5), teammate: cell(3.5), mentor: cell(3.5) } };
    expect(
      countSelfGapLabels({ ...base, competencies: [competency("a", 4.6), competency("b", 2.4), competency("c", 3.6)] }),
    ).toEqual({ blindSpot: 1, hiddenStrength: 1 });
    expect(countSelfGapLabels({ ...base, competencies: [competency("a", null)] })).toBeNull();
  });
});
