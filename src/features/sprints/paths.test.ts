import { describe, expect, it } from "vitest";

import { newSprintHref, parseIterationParam, sprintListHref } from "./paths";

describe("sprint paths", () => {
  it("builds links with the program period", () => {
    expect(sprintListHref(3)).toBe("/sprintler?donem=3");
    expect(sprintListHref(null)).toBe("/sprintler");
    expect(newSprintHref(3)).toBe("/sprintler/yeni?donem=3");
  });

  it("reads ?donem= as a positive id only", () => {
    expect(parseIterationParam("12")).toBe(12);
    expect(parseIterationParam(["5", "6"])).toBe(5);
    expect(parseIterationParam(undefined)).toBeUndefined();
    expect(parseIterationParam("0")).toBeUndefined();
    expect(parseIterationParam("1.5")).toBeUndefined();
    expect(parseIterationParam("abc")).toBeUndefined();
  });
});
