import { describe, expect, it } from "vitest";

import {
  BASELINE_INVENTORY_TITLE,
  buildBaselineInventoryView,
  pickBaselinePeriodId,
  withBaselineOption,
} from "./my-baseline-inventory";
import { buildMyCompetencyProgress } from "./my-competency-progress";
import type { MyPeriodResultView } from "./load-my-results";

const rows = [
  { periodId: "inv", competencyId: "c1", score: 2.5 },
  { periodId: "inv", competencyId: "c2", score: null },
];
const names = new Map([
  ["c1", "İletişim"],
  ["c2", "Takım çalışması"],
]);

describe("pickBaselinePeriodId", () => {
  it("returns null without inventory scores", () => {
    expect(pickBaselinePeriodId([], [])).toBeNull();
  });

  it("returns the only inventory period", () => {
    expect(pickBaselinePeriodId(rows, [])).toBe("inv");
  });

  it("picks the inventory that ended last when there are several", () => {
    const several = [...rows, { periodId: "inv2", competencyId: "c1", score: 3 }];
    const dates = [
      { id: "inv", endsAt: "2026-09-01T00:00:00Z" },
      { id: "inv2", endsAt: "2026-10-01T00:00:00Z" },
    ];
    expect(pickBaselinePeriodId(several, dates)).toBe("inv2");
  });
});

describe("withBaselineOption", () => {
  const periods = [
    { id: "p2", title: "Sprint 2" },
    { id: "inv", title: "Envanter dönemi" },
    { id: "p1", title: "Sprint 1" },
  ];

  it("adds the inventory once, as the oldest choice", () => {
    expect(withBaselineOption(periods, "inv")).toEqual([
      { id: "p2", title: "Sprint 2" },
      { id: "p1", title: "Sprint 1" },
      { id: "inv", title: BASELINE_INVENTORY_TITLE },
    ]);
  });

  it("leaves the list as it is without an inventory", () => {
    expect(withBaselineOption(periods, null)).toEqual(periods);
  });
});

describe("buildBaselineInventoryView", () => {
  it("gives each scored competency one scored cell for the chosen relation", () => {
    const view = buildBaselineInventoryView("inv", rows, names, "teammate");
    expect(view.period).toEqual({ id: "inv", title: BASELINE_INVENTORY_TITLE });
    expect(view.competencies).toEqual([
      {
        id: "c1",
        name: "İletişim",
        relations: [
          { relation: "teammate", status: "scored", score: 2.5, raterCount: null, raters: [] },
        ],
        comments: [],
      },
    ]);
  });

  it("ignores rows of another period", () => {
    const view = buildBaselineInventoryView("other", rows, names, "self");
    expect(view.competencies).toEqual([]);
  });

  it("sits next to a result period in the progress chart (AC1–AC4)", () => {
    const sprint: MyPeriodResultView = {
      period: { id: "p1", title: "Sprint 1" },
      competencies: [
        {
          id: "c1",
          name: "İletişim",
          relations: [{ relation: "self", status: "scored", score: 3.5, raterCount: 1, raters: [] }],
          comments: [],
        },
        {
          id: "c2",
          name: "Takım çalışması",
          relations: [{ relation: "self", status: "scored", score: 4, raterCount: 1, raters: [] }],
          comments: [],
        },
      ],
    };
    const progress = buildMyCompetencyProgress(
      [buildBaselineInventoryView("inv", rows, names, "self"), sprint],
      "self",
    );

    expect(progress.periods.map((period) => period.title)).toEqual([
      BASELINE_INVENTORY_TITLE,
      "Sprint 1",
    ]);
    const communication = progress.rows.find((row) => row.competencyId === "c1");
    expect(communication?.difference).toBe(1);
    expect(communication?.progress).toBe(true);
    // No inventory score for c2: no difference, with a reason (AC4).
    const teamwork = progress.rows.find((row) => row.competencyId === "c2");
    expect(teamwork?.difference).toBeNull();
    expect(teamwork?.reason).not.toBeNull();
  });
});
