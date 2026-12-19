import { describe, expect, it } from "vitest";

import {
  gapHalfWidthPercent,
  heatMixPercent,
  rankStrengths,
  scorePercent,
  selfVsOthersGap,
} from "./result-visuals-math";

describe("scorePercent", () => {
  it("puanı 5 üzerinden yüzdeye çevirir ve sınırlar", () => {
    expect(scorePercent(2.5)).toBe(50);
    expect(scorePercent(6)).toBe(100);
    expect(scorePercent(-1)).toBe(0);
    expect(scorePercent(null)).toBe(0);
    expect(scorePercent(Number.NaN)).toBe(0);
  });
});

describe("heatMixPercent", () => {
  it("1 → 12, 5 → 80, aralık dışı sınırlanır, boş 0", () => {
    expect(heatMixPercent(1)).toBe(12);
    expect(heatMixPercent(5)).toBe(80);
    expect(heatMixPercent(3)).toBe(46);
    expect(heatMixPercent(0)).toBe(12);
    expect(heatMixPercent(null)).toBe(0);
  });
});

describe("rankStrengths", () => {
  const item = (id: string, score: number | null) => ({ id, name: id, score });

  it("en yüksek ikiyi güçlü, en düşük ikiyi gelişim alanı yapar; boş puan girmez", () => {
    const result = rankStrengths([
      item("a", 3),
      item("b", 4.5),
      item("c", null),
      item("d", 2),
      item("e", 4),
      item("f", 3.5),
    ]);
    expect(result.strengths.map((x) => x.id)).toEqual(["b", "e"]);
    expect(result.growth.map((x) => x.id)).toEqual(["d", "a"]);
  });

  it("az yetkinlikte listeler çakışmaz", () => {
    const result = rankStrengths([item("a", 3), item("b", 4)]);
    expect(result.strengths.map((x) => x.id)).toEqual(["b"]);
    expect(result.growth.map((x) => x.id)).toEqual(["a"]);
    expect(rankStrengths([item("a", 3)]).growth).toEqual([]);
    expect(rankStrengths([])).toEqual({ strengths: [], growth: [] });
  });
});

describe("selfVsOthersGap", () => {
  it("öz puandan diğerlerinin ortalamasını çıkarır; boşları atlar", () => {
    expect(selfVsOthersGap(4, [3, null, 2])).toBeCloseTo(1.5);
    expect(selfVsOthersGap(null, [3])).toBeNull();
    expect(selfVsOthersGap(4, [null])).toBeNull();
  });
});

describe("gapHalfWidthPercent", () => {
  it("farkı yarı genişliğe çevirir ve 50'de keser", () => {
    expect(gapHalfWidthPercent(0.75)).toBe(25);
    expect(gapHalfWidthPercent(-3)).toBe(50);
    expect(gapHalfWidthPercent(null)).toBe(0);
  });
});
