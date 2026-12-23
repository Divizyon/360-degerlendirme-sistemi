import { describe, expect, it } from "vitest";

import { pieSlices } from "./pie-geometry";

const radiusOf = (path: string) => Number(path.match(/A([\d.]+)/)?.[1]);

describe("pieSlices", () => {
  it("shares add up to one and a larger value reaches further out", () => {
    const slices = pieSlices([5, 3, 3, 3, 3], 100);
    expect(slices.reduce((sum, slice) => sum + (slice?.share ?? 0), 0)).toBeCloseTo(1);
    expect(radiusOf(slices[0]!.path)).toBe(100);
    expect(radiusOf(slices[1]!.path)).toBe(88);
    expect(slices.every((slice) => slice?.label.inside)).toBe(true);
  });

  it("draws a single value as a full circle and nothing for zero", () => {
    const [only, zero] = pieSlices([4, 0], 100);
    expect(only?.path.match(/A/g)).toHaveLength(2);
    expect(only?.label).toEqual({ x: 0, y: 0, inside: true });
    expect(zero).toBeNull();
    expect(pieSlices([], 100)).toEqual([]);
    expect(pieSlices([0, 0], 100)).toEqual([null, null]);
  });

  it("uses the large arc only above half", () => {
    const [big, small] = pieSlices([3, 1], 100);
    expect(big?.path).toContain(" 0 1 1 ");
    expect(small?.path).toContain(" 0 0 1 ");
  });

  it("puts the labels of narrow slices outside, without overlap", () => {
    const outside = pieSlices([60, 1, 1, 1, 1, 1], 100).filter((slice) => slice && !slice.label.inside);
    expect(outside).toHaveLength(5);
    expect(outside.every((slice) => slice?.lineFrom)).toBe(true);
    const ys = outside.filter((slice) => slice!.label.x < 0).map((slice) => slice!.label.y).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(13.99);
  });
});
