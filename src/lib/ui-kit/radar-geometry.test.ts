import { describe, expect, it } from "vitest";

import { pointsAttr, radarAngle, radarPoint, radarPolygon, wrapAxisLabel } from "./radar-geometry";

describe("radar geometrisi", () => {
  it("ilk eksen tepededir", () => {
    expect(radarAngle(0, 4)).toBeCloseTo(-Math.PI / 2);
    const top = radarPoint(0, 4, 1, 100, 100, 50);
    expect(top.x).toBeCloseTo(100);
    expect(top.y).toBeCloseTo(50);
  });

  it("değeri olmayan eksen merkeze düşer, değer aralığa göre ölçeklenir", () => {
    const [a, b] = radarPolygon([null, 5], 0, 5, 100, 100, 50);
    expect(a).toEqual({ x: 100, y: 100 });
    expect(b.y).toBeCloseTo(150);
  });

  it("nokta listesini svg biçimine çevirir", () => {
    expect(pointsAttr([{ x: 1, y: 2.25 }])).toBe("1.0,2.3");
  });
});

describe("wrapAxisLabel (REV6)", () => {
  it("keeps a short label on one line", () => {
    expect(wrapAxisLabel("İletişim")).toEqual(["İletişim"]);
  });

  it("splits a long label into two lines without dropping words", () => {
    expect(wrapAxisLabel("Seed Topluluk Birliği")).toEqual(["Seed Topluluk", "Birliği"]);
    expect(wrapAxisLabel("Problem çözme ve analitik düşünme")).toEqual(["Problem çözme", "ve analitik düşünme"]);
  });

  it("never breaks a single long word", () => {
    expect(wrapAxisLabel("Sorumluluksahipliği")).toEqual(["Sorumluluksahipliği"]);
  });
});
