import { describe, expect, it } from "vitest";

import { MY_RESULTS_PERIOD_PARAM, myResultsPeriodHref, selectMyResultsPeriod } from "./my-results-period-param";

const periods = [
  { id: "p2", title: "Sprint 2" },
  { id: "p1", title: "Sprint 1" },
];

describe("selectMyResultsPeriod", () => {
  it("picks the period in the URL when it is one of the user's periods", () => {
    expect(selectMyResultsPeriod(periods, "p1")?.id).toBe("p1");
  });

  it("falls back to the newest for a missing, repeated or foreign id", () => {
    expect(selectMyResultsPeriod(periods, undefined)?.id).toBe("p2");
    expect(selectMyResultsPeriod(periods, ["p1", "p2"])?.id).toBe("p2");
    expect(selectMyResultsPeriod(periods, "baska-birinin-donemi")?.id).toBe("p2");
  });

  it("returns null without published periods", () => {
    expect(selectMyResultsPeriod([], "p1")).toBeNull();
  });
});

describe("myResultsPeriodHref", () => {
  it("needs no parameter for the newest period", () => {
    expect(myResultsPeriodHref(periods, "p2")).toBe("/sonuclarim");
    expect(myResultsPeriodHref(periods, "p1")).toBe(`/sonuclarim?${MY_RESULTS_PERIOD_PARAM}=p1`);
  });
});
