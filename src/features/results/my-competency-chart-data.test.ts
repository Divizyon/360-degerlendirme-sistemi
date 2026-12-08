import { describe, expect, it } from "vitest";

import { buildCompetencyChartData } from "./my-competency-chart-data";
import type {
  MyCompetencyResultView,
  MyPeriodResultView,
  MyRelationCell,
} from "./load-my-results";

const RELATIONS = ["self", "teammate", "mentor", "program_team"] as const;

function cell(
  relation: MyRelationCell["relation"],
  status: MyRelationCell["status"],
  score: number | null,
  raters: MyRelationCell["raters"] = [],
): MyRelationCell {
  return { relation, status, score, levelLabel: null, raterCount: null, raters };
}

function competency(
  id: string,
  name: string,
  relations: MyRelationCell[] = [],
): MyCompetencyResultView {
  return { id, name, relations, comments: [] };
}

function view(competencies: MyCompetencyResultView[]): MyPeriodResultView {
  return { period: { id: "period-1", title: "Dönem 1" }, competencies };
}

describe("buildCompetencyChartData", () => {
  it("preserves competency order and provides every relation key for each row", () => {
    const rows = buildCompetencyChartData(
      view([competency("c-2", "İkinci"), competency("c-1", "Birinci")]),
    );

    expect(rows.map(({ competencyId }) => competencyId)).toEqual(["c-2", "c-1"]);
    for (const row of rows) {
      expect(Object.keys(row.scores)).toEqual(RELATIONS);
      expect(Object.keys(row.statuses)).toEqual(RELATIONS);
    }
  });

  it("copies a scored cell's score and status", () => {
    const [row] = buildCompetencyChartData(
      view([competency("c-1", "İletişim", [cell("self", "scored", 4.25)])]),
    );

    expect(row?.scores.self).toBe(4.25);
    expect(row?.statuses.self).toBe("scored");
  });

  it("masks a score when responses are insufficient, even if the source cell has a score", () => {
    const [row] = buildCompetencyChartData(
      view([
        competency("c-1", "İletişim", [cell("teammate", "insufficient_responses", 2.77)]),
      ]),
    );

    expect(row?.scores.teammate).toBeNull();
    expect(row?.statuses.teammate).toBe("insufficient_responses");
  });

  it("marks no-evaluation and missing relation cells with null scores", () => {
    const [row] = buildCompetencyChartData(
      view([competency("c-1", "İletişim", [cell("self", "no_evaluation", null)])]),
    );

    expect(row?.scores.self).toBeNull();
    expect(row?.statuses.self).toBe("no_evaluation");
    expect(row?.scores.teammate).toBeNull();
    expect(row?.statuses.teammate).toBe("no_evaluation");
  });

  it.each([null, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid scored values %s",
    (score) => {
      const [row] = buildCompetencyChartData(
        view([competency("c-1", "İletişim", [cell("self", "scored", score)])]),
      );

      expect(row?.scores.self).toBeNull();
      expect(row?.statuses.self).toBe("no_evaluation");
    },
  );

  it("uses only the combined mentor score and ignores individual rater scores", () => {
    const [row] = buildCompetencyChartData(
      view([
        competency("c-1", "İletişim", [
          cell("mentor", "scored", 3.6, [
            { raterName: "Mentor A", score: 1 },
            { raterName: "Mentor B", score: 5 },
          ]),
        ]),
      ]),
    );

    expect(row?.scores.mentor).toBe(3.6);
    expect(row?.statuses.mentor).toBe("scored");
  });
});
