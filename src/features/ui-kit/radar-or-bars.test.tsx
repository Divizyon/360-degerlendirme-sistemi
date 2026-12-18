import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { canDrawRadar, RadarOrBars } from "./radar-or-bars";

const series = [
  { name: "Öz", color: "var(--chart-self)", values: [4, null] },
  { name: "Mentor", color: "var(--chart-mentor)", values: [3.5, 2] },
];

describe("RadarOrBars", () => {
  it("needs at least 3 axes for a radar", () => {
    expect(canDrawRadar(["A", "B"])).toBe(false);
    expect(canDrawRadar(["A", "B", "C"])).toBe(true);
  });

  it("falls back to bars with 2 axes and shows a missing value as a dash", () => {
    const html = renderToStaticMarkup(
      <RadarOrBars axes={["İletişim", "Teknik derinlik"]} series={series} label="Puanlar" />,
    );
    expect(html).toContain('data-slot="radar-fallback-bars"');
    expect(html).not.toContain("<svg");
    expect(html).toContain("Radar için en az 3 yetkinlik gerekir");
    expect(html).toContain("4,0");
    expect(html).toContain("3,5");
    expect(html).toContain(">—<");
    expect(html).toContain("width:70%");
  });

  it("draws the radar with 3 axes", () => {
    const html = renderToStaticMarkup(
      <RadarOrBars
        axes={["A", "B", "C"]}
        series={[{ name: "Öz", color: "red", values: [1, 2, 3] }]}
        label="Puanlar"
      />,
    );
    expect(html).toContain("<svg");
    expect(html).not.toContain("radar-fallback-bars");
  });
});
