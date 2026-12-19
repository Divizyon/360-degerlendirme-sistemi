import { describe, expect, it } from "vitest";

import type { AssignedEvaluationItem } from "./assigned-evaluations";
import { groupPastPeriods, pastPeriodHref, selectPastPeriod } from "./past-periods";

function pastItem(id: string, period: number, overrides: Partial<AssignedEvaluationItem> = {}): AssignedEvaluationItem {
  return {
    id,
    rateeName: `Kişi ${id}`,
    relation: "teammate",
    relationLabel: "Akran",
    periodId: `p${period}`,
    periodTitle: `Sprint ${period}`,
    periodStatus: "closed",
    periodEndsAt: "2026-12-01T12:00:00Z",
    periodStartsAt: null,
    completedAt: null,
    status: "submitted",
    statusLabel: "Tamamlandı",
    progress: null,
    ...overrides,
  };
}

const items = [
  pastItem("a", 1, { periodEndsAt: "2026-10-01T12:00:00Z" }),
  pastItem("b", 3, { periodEndsAt: "2026-12-01T12:00:00Z" }),
  pastItem("c", 2, { periodEndsAt: "2026-11-01T12:00:00Z" }),
  pastItem("d", 3, { periodEndsAt: "2026-12-01T12:00:00Z" }),
];

describe("groupPastPeriods", () => {
  it("groups tasks by period, latest closed first, keeping task order", () => {
    const periods = groupPastPeriods(items);
    expect(periods.map((p) => p.title)).toEqual(["Sprint 3", "Sprint 2", "Sprint 1"]);
    expect(periods[0]!.items.map((i) => i.id)).toEqual(["b", "d"]);
  });

  it("is empty without past tasks", () => {
    expect(groupPastPeriods([])).toEqual([]);
  });
});

describe("selectPastPeriod", () => {
  const periods = groupPastPeriods(items);

  it("defaults to the latest closed period", () => {
    expect(selectPastPeriod(periods, undefined)?.periodId).toBe("p3");
    expect(selectPastPeriod(periods, null)?.periodId).toBe("p3");
  });

  it("selects the period in the URL", () => {
    expect(selectPastPeriod(periods, "p1")?.periodId).toBe("p1");
  });

  it("ignores an unknown, foreign or repeated id", () => {
    expect(selectPastPeriod(periods, "baskasinin-donemi")?.periodId).toBe("p3");
    expect(selectPastPeriod(periods, ["p1", "p2"])?.periodId).toBe("p3");
  });

  it("is null without past periods", () => {
    expect(selectPastPeriod([], "p1")).toBeNull();
  });
});

describe("pastPeriodHref", () => {
  const periods = groupPastPeriods(items);

  it("needs no parameter for the latest and keeps the section anchor", () => {
    expect(pastPeriodHref(periods, "p3")).toBe("/degerlendirmelerim#gecmis-donemler");
    expect(pastPeriodHref(periods, "p1")).toBe("/degerlendirmelerim?donem=p1#gecmis-donemler");
  });
});
