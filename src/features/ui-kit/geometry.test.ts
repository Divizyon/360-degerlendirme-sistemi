import { describe, expect, it } from "vitest";

import {
  clampPercent,
  donutArcs,
  gaugeFraction,
  gaugeNeedleAngle,
  gaugePoint,
  ringDash,
  ringRadius,
} from "./geometry";

describe("clampPercent", () => {
  it("keeps values in 0–100 and turns bad numbers into 0", () => {
    expect(clampPercent(42)).toBe(42);
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(clampPercent(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("ringRadius / ringDash", () => {
  it("fits the stroke inside the box", () => {
    expect(ringRadius(168, 16)).toBe(76);
    expect(ringRadius(10, 20)).toBe(0);
  });

  it("hides the part of the circle that is not done", () => {
    const radius = 50;
    const full = 2 * Math.PI * radius;
    expect(ringDash(0, radius)).toEqual({ circumference: full, offset: full });
    expect(ringDash(100, radius).offset).toBe(0);
    expect(ringDash(25, radius).offset).toBeCloseTo(full * 0.75);
    expect(ringDash(150, radius).offset).toBe(0);
  });
});

describe("donutArcs", () => {
  const radius = 50;
  const full = 2 * Math.PI * radius;

  it("splits the circle by value and leaves a gap between visible arcs", () => {
    const arcs = donutArcs([{ value: 1 }, { value: 3 }], radius, 3);
    expect(arcs[0].start).toBe(0);
    expect(arcs[0].length).toBeCloseTo(full / 4 - 3);
    expect(arcs[1].start).toBeCloseTo(full / 4);
    expect(arcs[1].length).toBeCloseTo((full * 3) / 4 - 3);
  });

  it("draws a single visible segment as a closed circle without a gap", () => {
    const arcs = donutArcs([{ value: 0 }, { value: 5 }], radius, 3);
    expect(arcs[0].length).toBe(0);
    expect(arcs[1].length).toBeCloseTo(full);
  });

  it("returns empty arcs when there is nothing to show", () => {
    const arcs = donutArcs([{ value: 0 }, { value: -2 }, { value: Number.NaN }], radius);
    expect(arcs.every((arc) => arc.length === 0)).toBe(true);
  });
});

describe("gauge", () => {
  it("places values on a 1–5 scale and clamps outside values", () => {
    expect(gaugeFraction(1, 1, 5)).toBe(0);
    expect(gaugeFraction(3, 1, 5)).toBe(0.5);
    expect(gaugeFraction(5, 1, 5)).toBe(1);
    expect(gaugeFraction(7, 1, 5)).toBe(1);
    expect(gaugeFraction(Number.NaN, 1, 5)).toBe(0);
    expect(gaugeFraction(3, 5, 5)).toBe(0);
  });

  it("turns the needle from left (-90°) to right (90°)", () => {
    expect(gaugeNeedleAngle(1, 1, 5)).toBe(-90);
    expect(gaugeNeedleAngle(3, 1, 5)).toBe(0);
    expect(gaugeNeedleAngle(5, 1, 5)).toBe(90);
  });

  it("finds tick positions on the half circle", () => {
    const left = gaugePoint(0, 150, 150, 100);
    const top = gaugePoint(0.5, 150, 150, 100);
    expect(left.x).toBeCloseTo(50);
    expect(left.y).toBeCloseTo(150);
    expect(top.x).toBeCloseTo(150);
    expect(top.y).toBeCloseTo(50);
  });
});
