import { describe, expect, it } from "vitest";

import { buildGrowthDataset } from "./dataset";
import { buildGrowthHref, parseGrowthParams, resolveSelection, sidePeriodIds, type Selection } from "./selection";
import { ADA, BORA, CEM, DILA, sampleRows } from "./test-rows";

const dataset = buildGrowthDataset(sampleRows());
const empty = buildGrowthDataset(sampleRows({ periods: [], overallScores: [] }));

function resolve(raw: Record<string, string>) {
  const params = parseGrowthParams(raw);
  if (!params.tur) throw new Error("tur is required");
  return resolveSelection(params.tur, params, dataset);
}

describe("parseGrowthParams", () => {
  it("drops malformed values instead of failing", () => {
    expect(parseGrowthParams({ tur: "baska", a: "1; drop", b: "-3", akisi: "x", aekip: "" })).toEqual({});
  });

  it("takes the first of repeated values", () => {
    expect(parseGrowthParams({ tur: ["sprint", "donem"], a: ["4", "9"] })).toEqual({ tur: "sprint", a: 4 });
  });
});

describe("resolveSelection", () => {
  it("compares the last two sprints and terms by default", () => {
    expect(resolve({ tur: "sprint" })).toEqual({
      kind: "sprint",
      first: { kind: "sprint", sprintId: 9, teamId: 1 },
      second: { kind: "sprint", sprintId: 4, teamId: 1 },
    });
    expect(resolve({ tur: "donem" })).toMatchObject({ first: { iterationId: 10 }, second: { iterationId: 20 } });
  });

  it("lets each side have its own sprint, term and squad", () => {
    expect(resolve({ tur: "sprint", a: "7", aekip: "1", b: "4", bekip: "2" })).toMatchObject({
      first: { sprintId: 7, teamId: 1 },
      second: { sprintId: 4, teamId: 2 },
    });
  });

  it("always picks a squad: the chosen one on both sides, else one with a result in both sprints", () => {
    expect(resolve({ tur: "sprint", a: "9", b: "4", bekip: "2" })).toMatchObject({ first: { teamId: 2 }, second: { teamId: 2 } });
    const rows = sampleRows();
    const onlySecond = buildGrowthDataset({ ...rows, periods: rows.periods.filter((period) => period.id !== "s2-t1") });
    expect(resolveSelection("sprint", parseGrowthParams({}), onlySecond)).toMatchObject({
      first: { sprintId: 9, teamId: 2 },
      second: { sprintId: 4, teamId: 2 },
    });
  });

  it("falls back when the sprint is not published or the squad does not exist", () => {
    expect(resolve({ tur: "sprint", b: "5", bekip: "99" })).toMatchObject({ second: { sprintId: 4, teamId: 1 } });
  });

  it("compares a person's first and last sprint by default", () => {
    expect(resolve({ tur: "katilimci", akisi: BORA })).toMatchObject({
      first: { participantId: BORA, sprintId: 7 },
      second: { participantId: BORA, sprintId: 4 },
    });
  });

  it("compares two people in different terms", () => {
    expect(resolve({ tur: "katilimci", akisi: ADA, a: "7", bkisi: CEM, b: "4" })).toMatchObject({
      first: { participantId: ADA, sprintId: 7 },
      second: { participantId: CEM, sprintId: 4 },
    });
  });

  it("falls back to a sprint the person has a result in", () => {
    expect(resolve({ tur: "katilimci", akisi: DILA, a: "7", bkisi: CEM, b: "7" })).toMatchObject({
      first: { participantId: DILA, sprintId: 4 },
      second: { participantId: CEM, sprintId: 4 },
    });
  });

  it("returns null when nothing is published", () => {
    for (const kind of ["donem", "sprint", "katilimci"] as const) {
      expect(resolveSelection(kind, parseGrowthParams({}), empty)).toBeNull();
    }
  });
});

describe("buildGrowthHref", () => {
  it("round-trips every kind of selection", () => {
    const selections: Selection[] = [
      { kind: "donem", first: { kind: "donem", iterationId: 10 }, second: { kind: "donem", iterationId: 20 } },
      {
        kind: "sprint",
        first: { kind: "sprint", sprintId: 7, teamId: 1 },
        second: { kind: "sprint", sprintId: 4, teamId: 2 },
      },
      {
        kind: "katilimci",
        first: { kind: "katilimci", participantId: ADA, sprintId: 7 },
        second: { kind: "katilimci", participantId: CEM, sprintId: 4 },
      },
    ];
    for (const selection of selections) {
      const query = Object.fromEntries(new URL(buildGrowthHref(selection), "http://x").searchParams);
      expect(resolve(query)).toEqual(selection);
    }
    expect(buildGrowthHref()).toBe("/karsilastirma/gelisim");
  });
});

describe("sidePeriodIds", () => {
  it("covers the whole term, one squad or one person", () => {
    expect(sidePeriodIds({ kind: "donem", iterationId: 20 }, dataset)).toEqual(["s2-t1", "s2-t2", "s3-t1", "s3-t2"]);
    expect(sidePeriodIds({ kind: "sprint", sprintId: 9, teamId: 2 }, dataset)).toEqual(["s2-t2"]);
    expect(sidePeriodIds({ kind: "katilimci", participantId: CEM, sprintId: 4 }, dataset)).toEqual(["s3-t2"]);
  });
});
