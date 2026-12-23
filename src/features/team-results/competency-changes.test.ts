// Yetkinlik değişimi tablosunun saf hesapları (086). Sahte veri; gerçek kişi yok.
import { describe, expect, it } from "vitest";

import {
  averageCompetencyScores,
  buildCompetencyChangeTable,
  changeBarPercent,
  competencyDelta,
  competencySummary,
  maxAbsChange,
} from "./competency-changes";
import type { OverviewCompetencyRow } from "./overview-rows";
import { scoreDelta } from "./results-overview";

describe("competencyDelta", () => {
  it("is the difference of the displayed (2-digit) scores, like the sprint delta", () => {
    expect(competencyDelta(4.32, 4.1)).toBe(0.22);
    expect(competencyDelta(3.95, 4.05)).toBe(-0.1);
    expect(competencyDelta(4.2, 4.2)).toBe(0);
    // 4,126 → 4,13 ve 4,004 → 4,00 ekranda görünen puanlar; fark 0,13.
    expect(competencyDelta(4.126, 4.004)).toBe(0.13);
    expect(competencyDelta(4.126, 4.004)).toBe(scoreDelta(4.13, 4));
  });

  it("is null when one side is missing", () => {
    expect(competencyDelta(4.1, null)).toBeNull();
    expect(competencyDelta(undefined, 4.1)).toBeNull();
    expect(competencyDelta(Number.NaN, 4.1)).toBeNull();
  });
});

describe("averageCompetencyScores", () => {
  it("averages participants' combined scores per competency in the given periods; empty scores are skipped", () => {
    const averages = averageCompetencyScores(
      ["p1", "p2"],
      [
        { periodId: "p1", competencyId: "c1", score: 4 },
        { periodId: "p2", competencyId: "c1", score: 3 },
        { periodId: "p2", competencyId: "c1", score: null },
        { periodId: "p1", competencyId: "c2", score: null },
        { periodId: "other", competencyId: "c1", score: 1 },
      ],
    );
    expect(averages.get("c1")).toBe(3.5);
    expect(averages.get("c2")).toBeNull();
    expect(averages.size).toBe(2);
  });
});

describe("changeBarPercent and maxAbsChange", () => {
  it("bar length is |change| ÷ the table's largest |change|", () => {
    expect(maxAbsChange([0.22, -0.31, null, 0.05])).toBe(0.31);
    expect(changeBarPercent(-0.31, 0.31)).toBe(100);
    expect(changeBarPercent(0.155, 0.31)).toBeCloseTo(50);
    expect(changeBarPercent(0.22, 0.31)).toBeCloseTo(70.97, 1);
  });

  it("no change or no scale is 0; never above 100", () => {
    expect(changeBarPercent(null, 0.31)).toBe(0);
    expect(changeBarPercent(0.1, 0)).toBe(0);
    expect(changeBarPercent(0.5, 0.31)).toBe(100);
    expect(maxAbsChange([null, null])).toBe(0);
  });
});

describe("competencySummary", () => {
  it("counts rises and falls", () => {
    expect(competencySummary([0.22, 0.2, 0.15, 0.1, 0.05, -0.05])).toBe("5 arttı, 1 azaldı");
    expect(competencySummary([0.05, -0.1, -0.05, -0.15, -0.04, -0.31])).toBe("1 arttı, 5 azaldı");
  });

  it("all the same way: 'N yetkinlik arttı / azaldı / değişmedi'", () => {
    expect(competencySummary([0.25, 0.22, 0.18, 0.09, 0.08, 0.02])).toBe("6 yetkinlik arttı");
    expect(competencySummary([-0.1, -0.2, -0.05])).toBe("3 yetkinlik azaldı");
    expect(competencySummary([0, 0])).toBe("2 yetkinlik değişmedi");
  });

  it("adds 'N değişmedi'; missing changes are not counted; nothing compared is null", () => {
    expect(competencySummary([0.1, 0.2, 0, -0.1, null])).toBe("2 arttı, 1 azaldı, 1 değişmedi");
    expect(competencySummary([0.1, 0])).toBe("1 arttı, 1 değişmedi");
    expect(competencySummary([null, null])).toBeNull();
    expect(competencySummary([])).toBeNull();
  });
});

describe("buildCompetencyChangeTable", () => {
  const row = (competencyId: string, sprintId: number, iterationId: number, average: number | null): OverviewCompetencyRow => ({
    competencyId,
    name: competencyId === "c1" ? "Problem çözme" : "İletişim",
    sprintId,
    iterationId,
    average,
  });
  const sprints = [
    { sprintId: 1, name: "Sprint A", score: 4.31, delta: 0.11, previousCaption: "Kasım'da 4,20" },
    { sprintId: 2, name: "Sprint B", score: 3.94, delta: -0.1, previousCaption: "Kasım'da 4,04" },
  ];
  const rows = [
    row("c1", 1, 10, 4.1),
    row("c1", 1, 11, 4.32),
    row("c1", 2, 10, 4.0),
    row("c1", 2, 11, 3.9),
    row("c2", 1, 10, 4.0),
    row("c2", 1, 11, 4.05),
    // Önceki dönemde yok: "—".
    row("c2", 2, 11, 4.0),
    // Daha eski dönem: hesaba girmez.
    row("c1", 1, 9, 1),
  ];

  it("one row per competency, one change per sprint (current − previous period); header values from the cards", () => {
    const table = buildCompetencyChangeTable({ sprints, rows, currentIterationId: 11, previousIterationId: 10 });
    expect(table?.rows).toEqual([
      { competencyId: "c1", name: "Problem çözme", changes: [0.22, -0.1] },
      { competencyId: "c2", name: "İletişim", changes: [0.05, null] },
    ]);
    expect(table?.maxChange).toBe(0.22);
    expect(table?.sprints).toEqual([
      { ...sprints[0], summary: "2 yetkinlik arttı", falling: false },
      { ...sprints[1], summary: "1 yetkinlik azaldı", falling: true },
    ]);
  });

  it("is null without a previous period, without sprints, or without any comparable change", () => {
    expect(buildCompetencyChangeTable({ sprints, rows, currentIterationId: 11, previousIterationId: null })).toBeNull();
    expect(buildCompetencyChangeTable({ sprints: [], rows, currentIterationId: 11, previousIterationId: 10 })).toBeNull();
    expect(buildCompetencyChangeTable({ sprints, rows: [], currentIterationId: 11, previousIterationId: 10 })).toBeNull();
    expect(
      buildCompetencyChangeTable({ sprints, rows: [row("c1", 1, 11, 4)], currentIterationId: 11, previousIterationId: 10 }),
    ).toBeNull();
  });
});
