import { describe, expect, it } from "vitest";

import { squadCode } from "./evaluation-types";

import {
  businessDayCount,
  completionByPerson,
  countByRelation,
  detailTabHref,
  parsePeriodDetailTab,
  periodBackLink,
  periodDurationLabel,
  periodDetailHeading,
  periodDetailSubtitle,
  periodDetailTabHref,
  periodDetailTitle,
  inventoryKindLabel,
  periodSprintLabel,
  shortIterationName,
  totalProgress,
} from "./period-detail";

describe("parsePeriodDetailTab", () => {
  it("reads a known tab", () => {
    expect(parsePeriodDetailTab("tamamlanma")).toBe("tamamlanma");
    expect(parsePeriodDetailTab(["kurallar", "formlar"])).toBe("kurallar");
  });

  it("falls back to the evaluations tab for a missing or unknown value", () => {
    expect(parsePeriodDetailTab(undefined)).toBe("degerlendirmeler");
    expect(parsePeriodDetailTab("yok")).toBe("degerlendirmeler");
    expect(parsePeriodDetailTab(3)).toBe("degerlendirmeler");
  });

  it("uses the first value when the query parameter is repeated", () => {
    // Next.js represents repeated search parameters as an array. The current
    // contract is deterministic, though a repeated parameter remains ambiguous.
    expect(parsePeriodDetailTab(["tamamlanma", "kurallar"])).toBe("tamamlanma");
    expect(parsePeriodDetailTab(["bilinmeyen", "kurallar"])).toBe("degerlendirmeler");
    expect(parsePeriodDetailTab([])).toBe("degerlendirmeler");
  });
});

describe("periodDetailTabHref", () => {
  it("keeps the default tab on the bare URL and adds ?sekme= for the others", () => {
    expect(periodDetailTabHref("p1", "degerlendirmeler")).toBe("/donemler/p1");
    expect(periodDetailTabHref("p1", "formlar")).toBe("/donemler/p1?sekme=formlar");
  });
});

describe("countByRelation", () => {
  it("counts assigned and completed per relation in the fixed order, skipping empty ones", () => {
    const rows = [
      { raterType: "teammate", status: "completed" },
      { raterType: "self", status: "pending" },
      { raterType: "teammate", status: "draft" },
      { raterType: "teammate", status: "not_completed" },
      { raterType: "self", status: "completed" },
    ] as const;

    expect(countByRelation(rows)).toEqual([
      { raterType: "self", label: expect.any(String), assigned: 2, completed: 1, percent: 50 },
      { raterType: "teammate", label: expect.any(String), assigned: 3, completed: 1, percent: 33 },
    ]);
  });

  it("returns nothing without assignments", () => {
    expect(countByRelation([])).toEqual([]);
  });
});

describe("totalProgress", () => {
  it("sums all tasks; 0 % when nothing is assigned", () => {
    expect(totalProgress([])).toEqual({ assigned: 0, completed: 0, percent: 0 });
    expect(
      totalProgress([
        { raterType: "self", status: "completed" },
        { raterType: "mentor", status: "pending" },
        { raterType: "mentor", status: "completed" },
      ]),
    ).toEqual({ assigned: 3, completed: 2, percent: 67 });
  });
});

describe("completionByPerson", () => {
  it("puts raters with missing forms first, most missing first, then by Turkish name order", () => {
    const rows = [
      { raterId: "a", raterName: "Zeynep Ak", status: "completed" },
      { raterId: "b", raterName: "Çağla Er", status: "pending" },
      { raterId: "c", raterName: "Cem Su", status: "pending" },
      { raterId: "c", raterName: "Cem Su", status: "draft" },
      { raterId: "d", raterName: "Ali Can", status: "completed" },
      { raterId: "b", raterName: "Çağla Er", status: "completed" },
      { raterId: null, raterName: "—", status: "pending" },
    ] as const;

    expect(completionByPerson(rows).map((p) => [p.name, p.assigned, p.completed, p.missing])).toEqual([
      ["Cem Su", 2, 0, 2],
      ["Çağla Er", 2, 1, 1],
      ["Ali Can", 1, 1, 0],
      ["Zeynep Ak", 1, 1, 0],
    ]);
  });
});

describe("periodDetailTitle", () => {
  it("joins sprint and team, else uses the title, else a generic name", () => {
    expect(periodDetailTitle({ sprintName: "Sprint 3", teamName: "Mobil", title: "x" })).toBe(
      "Sprint 3 · Mobil",
    );
    expect(periodDetailTitle({ sprintName: null, teamName: null, title: " Eski dönem " })).toBe(
      "Eski dönem",
    );
    expect(periodDetailTitle({ sprintName: null, teamName: null, title: null })).toBe(
      "Değerlendirme dönemi",
    );
  });
});

describe("period page header (EK 1)", () => {
  const period = {
    sprintId: 3,
    sprintName: "Sprint 3",
    teamName: "Divizyon Günlüğü",
    teamId: 1,
    title: null,
    // 18 Dec 09:00 – 24 Dec 17:00 Turkey time
    startsAt: "2026-12-18T06:00:00Z",
    endsAt: "2026-12-24T14:00:00Z",
    iteration: { id: 5, name: "Güz 2026 Dönemi" },
  };

  it("uses the squad name as heading, the period title without a squad", () => {
    expect(periodDetailHeading(period)).toBe("Divizyon Günlüğü");
    expect(periodDetailHeading({ sprintName: "Sprint 3", teamName: null, title: null })).toBe("Sprint 3");
  });

  it("writes the shared squad code, short iteration and dates, without the sprint name", () => {
    // The code's text belongs to squadCode (period-groups.ts); EK 3 wants "SPR-01".
    expect(periodDetailSubtitle(period)).toBe(`${squadCode(1)} · Güz 2026 · 18–24 Ara`);
    expect(periodDetailSubtitle(period)).not.toContain("Sprint 3");
    expect(periodDetailSubtitle({ ...period, teamId: null, iteration: null })).toBe("18–24 Ara");
  });

  it("names the info card's sprint line with code and squad", () => {
    expect(periodSprintLabel(period)).toBe(`${squadCode(1)} · Divizyon Günlüğü`);
  });

  it("links back to the list of the iteration only", () => {
    expect(periodBackLink(period)).toEqual({ href: "/donemler?donem=5", label: "Güz 2026 Dönemi" });
    expect(periodBackLink({ iteration: null })).toEqual({ href: "/donemler", label: "Dönemler" });
  });

  it("shortens only a trailing 'Dönemi'", () => {
    expect(shortIterationName("Güz 2026 Dönemi")).toBe("Güz 2026");
    expect(shortIterationName("Bahar 2027")).toBe("Bahar 2027");
  });
});

describe("tab and type links", () => {
  it("leaves the default tab out of the URL", () => {
    expect(detailTabHref("/donemler/p1", "degerlendirmeler")).toBe("/donemler/p1");
    expect(detailTabHref("/donemler/p1", "formlar")).toBe("/donemler/p1?sekme=formlar");
  });

});

describe("businessDayCount", () => {
  it("counts Monday–Friday of the Turkey calendar, both ends included", () => {
    // Mon 21 Dec 09:00 – Fri 25 Dec 18:00 (Turkey time)
    expect(businessDayCount("2026-12-21T06:00:00Z", "2026-12-25T15:00:00Z")).toBe(5);
    // Fri 18 Dec – Thu 24 Dec: the weekend is skipped
    expect(businessDayCount("2026-12-18T06:00:00Z", "2026-12-24T14:00:00Z")).toBe(5);
    // 23:30 UTC on Sun 20 Dec is already Mon 21 Dec in Turkey
    expect(businessDayCount("2026-12-20T23:30:00Z", "2026-12-21T10:00:00Z")).toBe(1);
  });

  it("gives 0 for a weekend, a reversed range or an invalid date", () => {
    expect(businessDayCount("2026-12-26T08:00:00Z", "2026-12-27T08:00:00Z")).toBe(0);
    expect(businessDayCount("2026-12-25T08:00:00Z", "2026-12-21T08:00:00Z")).toBe(0);
    expect(businessDayCount("x", "2026-12-21T08:00:00Z")).toBe(0);
  });
});

describe("periodDurationLabel", () => {
  it("writes the short range and the business days", () => {
    expect(periodDurationLabel("2026-12-21T06:00:00Z", "2026-12-25T15:00:00Z")).toBe("21–25 Ara · 5 iş günü");
    expect(periodDurationLabel("x", "y")).toBe("");
  });
});

describe("periodDetailHeading with rounds (Efe, 21 Ara)", () => {
  const base = { sprintName: "Sprint 3", teamName: "Divizyon Günlüğü", title: null, teamId: 1 };

  it("adds the round only when the sprint + squad has more than one evaluation", () => {
    expect(periodDetailHeading({ ...base, round: 2, roundCount: 2 })).toBe("Divizyon Günlüğü · 2. değerlendirme");
    expect(periodDetailHeading({ ...base, round: 1, roundCount: 1 })).toBe("Divizyon Günlüğü");
    expect(periodDetailHeading(base)).toBe("Divizyon Günlüğü");
  });

  it("carries the round into the sprint line of the info card", () => {
    expect(periodSprintLabel({ ...base, round: 1, roundCount: 2 })).toBe(
      `${squadCode(1)} · Divizyon Günlüğü · 1. değerlendirme`,
    );
  });
});

describe("inventory period names", () => {
  const base = { sprintName: "Sprint 1", teamName: "Divizyon Günlüğü", title: "Ana Envanter", teamId: 1 };

  it("uses the inventory kind instead of the sprint name", () => {
    expect(inventoryKindLabel("baseline_inventory")).toBe("Başlangıç envanteri");
    expect(inventoryKindLabel("system")).toBeNull();
    expect(periodDetailTitle({ ...base, source: "baseline_inventory" })).toBe("Başlangıç envanteri · Divizyon Günlüğü");
    expect(periodDetailHeading({ ...base, source: "end_inventory", round: 1, roundCount: 2 })).toBe(
      "Bitiş envanteri · Divizyon Günlüğü",
    );
    expect(periodSprintLabel({ ...base, source: "baseline_inventory" })).toBe(
      `${squadCode(1)} · Başlangıç envanteri · Divizyon Günlüğü`,
    );
  });

  it("keeps the sprint name for a sprint evaluation", () => {
    expect(periodDetailTitle({ ...base, source: "system" })).toBe("Sprint 1 · Divizyon Günlüğü");
    expect(periodDetailHeading({ ...base, source: "system" })).toBe("Divizyon Günlüğü");
  });
});
