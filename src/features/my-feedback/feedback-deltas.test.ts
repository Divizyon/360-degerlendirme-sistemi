import { describe, expect, it } from "vitest";

import { competencyDeltas, previousPeriodId, scoreDelta } from "./feedback-deltas";

describe("scoreDelta", () => {
  it("gösterilen puanların farkını verir", () => {
    expect(scoreDelta(3.94, 3.56)).toBe(0.3);
    expect(scoreDelta(3.5, 3.9)).toBe(-0.4);
  });

  it("bir taraf yoksa null döner", () => {
    expect(scoreDelta(null, 3)).toBeNull();
    expect(scoreDelta(3, null)).toBeNull();
    expect(scoreDelta(3, undefined)).toBeNull();
  });
});

describe("competencyDeltas", () => {
  it("yetkinlik kimliğine göre eşler, önceki dönem yoksa null", () => {
    const deltas = competencyDeltas(
      [
        { competencyId: "a", score: 4 },
        { competencyId: "b", score: 3 },
      ],
      [{ competencyId: "a", score: 3.5 }],
    );
    expect(deltas.get("a")).toBe(0.5);
    expect(deltas.get("b")).toBeNull();
    expect(competencyDeltas([{ competencyId: "a", score: 4 }], null).get("a")).toBeNull();
  });
});

describe("previousPeriodId", () => {
  it("yeniden eskiye listede bir sonrakini verir", () => {
    const periods = [{ id: "p3" }, { id: "p2" }, { id: "p1" }];
    expect(previousPeriodId(periods, "p3")).toBe("p2");
    expect(previousPeriodId(periods, "p1")).toBeNull();
    expect(previousPeriodId(periods, "x")).toBeNull();
  });
});
