import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { RATER_TYPES } from "@/lib/rater-types";

import { COMPARE_COLORS, DELTA_COLORS, RATER_COLORS, SERIES_COLORS } from "./chart-colors";

const css = readFileSync("src/app/globals.css", "utf8");

describe("chart colours", () => {
  it("gives every relation its own colour; mentor is the design rule's blue", () => {
    expect(new Set(RATER_TYPES.map((type) => RATER_COLORS[type])).size).toBe(RATER_TYPES.length);
    expect(RATER_COLORS.mentor).toBe("var(--chart-mentor)");
  });

  it("keeps the series and the two compared sides apart", () => {
    expect(new Set(SERIES_COLORS).size).toBe(SERIES_COLORS.length);
    expect(COMPARE_COLORS.first).not.toBe(COMPARE_COLORS.second);
  });

  it("uses only tokens that exist in globals.css", () => {
    const all = [RATER_COLORS, SERIES_COLORS, COMPARE_COLORS, DELTA_COLORS].flatMap((group) => Object.values(group)).join(" ");
    expect(all).not.toMatch(/#[0-9a-f]{3}/i);
    for (const [token] of all.matchAll(/--[a-z-]+/g)) expect(css).toContain(`${token}:`);
  });
});
