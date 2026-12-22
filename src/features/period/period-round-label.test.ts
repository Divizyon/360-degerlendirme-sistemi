import { describe, expect, it } from "vitest";
import {
  countRounds,
  labelPeriodRounds,
  periodRound,
  readRound,
  periodRoundLabel,
  roundGroupKey,
  roundText,
} from "./period-round-label";

describe("periodRoundLabel", () => {
  it("adds the round when the sprint has more than one evaluation", () => {
    expect(periodRoundLabel("Sprint 3", 2, 2)).toBe("Sprint 3 · 2. değerlendirme");
    expect(periodRoundLabel("Sprint 3", 1, 3)).toBe("Sprint 3 · 1. değerlendirme");
  });

  it("keeps the base label for a single evaluation", () => {
    expect(periodRoundLabel("Sprint 3", 1, 1)).toBe("Sprint 3");
    expect(periodRoundLabel("Sprint 3", 1, 0)).toBe("Sprint 3");
  });

  it("falls back to the round alone without a base label", () => {
    expect(periodRoundLabel("", 2, 2)).toBe("2. değerlendirme");
    expect(roundText(3)).toBe("3. değerlendirme");
  });
});

describe("periodRound", () => {
  it("reads valid rounds and treats the rest as the first", () => {
    expect(periodRound({ round: 2 })).toBe(2);
    expect(periodRound({})).toBe(1);
    expect(periodRound({ round: null })).toBe(1);
    expect(periodRound({ round: 0 })).toBe(1);
    expect(periodRound({ round: 1.5 })).toBe(1);
  });
});

describe("readRound", () => {
  it("reads round from an untyped row", () => {
    expect(readRound({ round: 3 })).toBe(3);
    expect(readRound({ id: "x" })).toBe(1);
    expect(readRound({ round: "2" })).toBe(1);
    expect(readRound(null)).toBe(1);
  });
});

describe("countRounds and labelPeriodRounds", () => {
  const a1 = { id: "a1", sprintId: 3, teamId: 10, source: "system", round: 1 };
  const a2 = { id: "a2", sprintId: 3, teamId: 10, source: "system", round: 2 };
  const b1 = { id: "b1", sprintId: 3, teamId: 11, source: "system", round: 1 };
  const inv = { id: "inv", sprintId: 3, teamId: 10, source: "baseline_inventory", round: 1 };
  const old1 = { id: "o1", sprintId: null, teamId: null, source: "peer_import", round: 1 };
  const old2 = { id: "o2", sprintId: null, teamId: null, source: "peer_import", round: 1 };

  it("counts per sprint, squad and type", () => {
    const counts = countRounds([a1, a2, b1, inv]);
    expect(counts.get(roundGroupKey(a1))).toBe(2);
    expect(counts.get(roundGroupKey(b1))).toBe(1);
    expect(counts.get(roundGroupKey(inv))).toBe(1);
  });

  it("numbers only groups with more than one evaluation", () => {
    const labels = labelPeriodRounds([a1, a2, b1, inv, old1, old2], () => "Sprint 3");
    expect(labels.get(a1)).toBe("Sprint 3 · 1. değerlendirme");
    expect(labels.get(a2)).toBe("Sprint 3 · 2. değerlendirme");
    expect(labels.get(b1)).toBe("Sprint 3");
    expect(labels.get(inv)).toBe("Sprint 3");
    expect(labels.get(old1)).toBe("Sprint 3");
    expect(labels.get(old2)).toBe("Sprint 3");
  });
});
