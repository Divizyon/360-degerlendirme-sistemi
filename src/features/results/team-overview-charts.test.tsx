import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BarShapeProps } from "recharts";

import { BAR_STAGGER_MS, RisingBar } from "./team-overview-charts";

function bar(over: Partial<BarShapeProps>): BarShapeProps {
  return {
    x: 40,
    y: 120,
    width: 56,
    height: 60,
    index: 0,
    value: 10,
    isActive: false,
    background: { x: 40, y: 8, width: 56, height: 192 },
    ...over,
  } as BarShapeProps;
}

describe("Genel bakış grafiklerinin ilk açılış animasyonu (Efe 23 Ara)", () => {
  it("scales each team's segments around the chart base line, one team a little after the other", () => {
    const first = renderToStaticMarkup(<svg><RisingBar {...bar({ index: 0 })} /></svg>);
    // Base line = background bottom (8 + 192), not the segment's own bottom: the stack rises as one.
    expect(first).toContain("transform-origin:68px 200px");
    expect(first).toContain("animation-delay:0ms");
    expect(first).toContain('class="overview-bar-rise"');
    const third = renderToStaticMarkup(<svg><RisingBar {...bar({ index: 2, y: 60 })} /></svg>);
    expect(third).toContain(`animation-delay:${2 * BAR_STAGGER_MS}ms`);
    expect(third).toContain("transform-origin:68px 200px");
    // The final bar is in the DOM (the animation only scales it).
    expect(first).toMatch(/<path[^>]*class="recharts-rectangle"/);
  });

  it("has the keyframes and no animation with prefers-reduced-motion", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain("@keyframes overview-rise");
    expect(css).toMatch(/\.overview-area-rise \.recharts-area\s*\{[^}]*transform-origin: 50% 100%/);
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.overview-area-rise \.recharts-area,\s*\.overview-bar-rise,[\s\S]*?animation: none !important;/,
    );
  });
});
