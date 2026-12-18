import { describe, expect, it } from "vitest";

import {
  MIN_PLOT_WIDTH,
  fitLabel,
  gapChartLayout,
  pairChartLayout,
} from "./inventory-progress-charts";

// Plot width = chart width − name column − side margins (recharts draws the bars there).
function plotWidth(width: number, layout: ReturnType<typeof gapChartLayout>): number {
  return width - layout.categoryWidth - layout.marginLeft - layout.marginRight;
}

describe("gapChartLayout", () => {
  it("keeps today's wide layout when the width is not known yet (server, first paint)", () => {
    expect(gapChartLayout(null)).toEqual({
      categoryWidth: 150,
      marginLeft: 64,
      marginRight: 64,
      namesAbove: false,
    });
  });

  it("keeps the wide layout on a wide screen (1280 px page, ~1000 px chart)", () => {
    const layout = gapChartLayout(1000);
    expect(layout).toMatchObject({ categoryWidth: 150, marginLeft: 64, marginRight: 64, namesAbove: false });
    expect(plotWidth(1000, layout)).toBe(722);
  });

  it("moves names above the bars on a 360 px phone (~271 px chart): +1,0 on ±2 gets at least 40 px", () => {
    const layout = gapChartLayout(271);
    expect(layout).toEqual({ categoryWidth: 0, marginLeft: 48, marginRight: 48, namesAbove: true });
    const plot = plotWidth(271, layout);
    expect(plot).toBe(175);
    // ±2 axis: +1,0 is a quarter of the plot.
    expect(plot / 4).toBeGreaterThanOrEqual(40);
  });

  it("switches exactly where the wide plot would get narrower than MIN_PLOT_WIDTH", () => {
    const wideSides = 150 + 64 + 64;
    expect(gapChartLayout(wideSides + MIN_PLOT_WIDTH).namesAbove).toBe(false);
    expect(gapChartLayout(wideSides + MIN_PLOT_WIDTH - 1).namesAbove).toBe(true);
  });
});

describe("pairChartLayout", () => {
  it("keeps the wide layout and the given name column on a wide screen", () => {
    expect(pairChartLayout(1000)).toEqual({
      categoryWidth: 150,
      marginLeft: 0,
      marginRight: 56,
      namesAbove: false,
    });
    expect(pairChartLayout(1000, 200).categoryWidth).toBe(200);
  });

  it("moves names above the bars on a 360 px phone, leaving over 40 px per point", () => {
    const layout = pairChartLayout(271);
    expect(layout).toEqual({ categoryWidth: 0, marginLeft: 4, marginRight: 56, namesAbove: true });
    const plot = plotWidth(271, layout);
    expect(plot).toBe(211);
    expect(plot / 5).toBeGreaterThan(40);
  });
});

describe("fitLabel", () => {
  it("keeps a name that fits", () => {
    expect(fitLabel("İletişim", 271)).toBe("İletişim");
  });

  it("shortens a name that does not fit with an ellipsis (the table has the full name)", () => {
    const name = "Çok uzun bir bölüm adı ki telefon ekranında tek satıra sığmaz";
    const label = fitLabel(name, 271);
    expect(label.endsWith("…")).toBe(true);
    expect(label.length).toBe(Math.floor((271 - 8) / 7));
    expect(name.startsWith(label.slice(0, -1))).toBe(true);
  });
});
