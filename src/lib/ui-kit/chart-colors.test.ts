import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { RATER_TYPES } from "@/lib/rater-types";

import { COMPARE_COLORS, DELTA_COLORS, RATER_COLORS, SERIES_COLORS, teamColors } from "./chart-colors";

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

  it("keeps a team's colour whatever other teams are shown and in whatever order", () => {
    const all = teamColors([4, 2, 1, 3]);
    expect(new Set(all.values()).size).toBe(4);
    expect(teamColors([3, 2]).get(2)).toBe(all.get(2));
    expect(teamColors([3, 2]).get(3)).toBe(all.get(3));
    // 1 and 9 fall on the same tone: the later one takes a free colour. No team id: still a colour.
    const close = teamColors([9, 1, null]);
    expect(new Set(close.values()).size).toBe(3);
    expect(close.get(1)).toBe(all.get(1));
  });

  it("uses only tokens that exist in globals.css", () => {
    const all = [RATER_COLORS, SERIES_COLORS, COMPARE_COLORS, DELTA_COLORS].flatMap((group) => Object.values(group)).join(" ");
    expect(all).not.toMatch(/#[0-9a-f]{3}/i);
    for (const [token] of all.matchAll(/--[a-z-]+/g)) expect(css).toContain(`${token}:`);
  });
});
