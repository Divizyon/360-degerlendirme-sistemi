import { describe, expect, it } from "vitest";

import type { MyComparisonCell, MyPeriodComparison } from "./compare-my-periods";
import { beforeAfterRadar } from "./comparison-radar";

const cell = (relation: MyComparisonCell["relation"], first: number | null, second: number | null): MyComparisonCell => ({
  relation,
  first,
  second,
  difference: first !== null && second !== null ? second - first : null,
  reason: null,
});

function comparison(rows: { name: string; cells: MyComparisonCell[] }[]): MyPeriodComparison {
  return {
    first: { id: "a", title: "Sprint 1" },
    second: { id: "b", title: "Sprint 2" },
    overall: null,
    types: [],
    rows: rows.map((row, index) => ({ competencyId: `c${index}`, competencyName: row.name, cells: row.cells })),
  };
}

const three = comparison([
  { name: "İletişim", cells: [cell("self", 3, 3.5), cell("teammate", 3.2, 3.6)] },
  { name: "Takım", cells: [cell("self", 2.8, 3.1), cell("teammate", null, 3.4)] },
  { name: "Problem çözme", cells: [cell("self", 3.4, 3.4), cell("teammate", 3, 3.3)] },
]);

describe("beforeAfterRadar", () => {
  it("uses the first relation with at least three common competencies", () => {
    expect(beforeAfterRadar(three, null)).toEqual({
      relation: "self",
      axes: ["İletişim", "Takım", "Problem çözme"],
      first: [3, 2.8, 3.4],
      second: [3.5, 3.1, 3.4],
    });
  });

  it("uses the selected relation and returns null when it has fewer than three common competencies", () => {
    expect(beforeAfterRadar(three, "teammate")).toBeNull();
  });

  it("returns null when no relation has three common competencies", () => {
    const two = comparison([
      { name: "A", cells: [cell("self", 3, 3)] },
      { name: "B", cells: [cell("self", 3, 4)] },
    ]);
    expect(beforeAfterRadar(two, null)).toBeNull();
  });
});
