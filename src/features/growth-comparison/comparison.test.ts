import { describe, expect, it } from "vitest";

import { buildComparison, changeDirection, type CompetencyScoreRow, type ComparisonDetailRows } from "./comparison";
import { buildGrowthDataset } from "./dataset";
import type { Selection } from "./selection";
import { ADA, BORA, CEM, sampleRows } from "./test-rows";

const dataset = buildGrowthDataset(sampleRows());
const NAMES = [
  { id: "iletisim", name: "İletişim" },
  { id: "takim", name: "Takım çalışması" },
  { id: "cozum", name: "Çözüm" },
];

function row(
  periodId: string,
  participantId: string,
  competencyId: string,
  score: number | null,
  extra: Partial<CompetencyScoreRow> = {},
): CompetencyScoreRow {
  return { periodId, participantId, competencyId, score, raterType: null, hidden: false, ...extra };
}
const details = (rows: Partial<ComparisonDetailRows> = {}): ComparisonDetailRows => ({
  competencyScores: [],
  typeScores: [],
  competencies: NAMES,
  ...rows,
});
const sprints = (a: number, b: number, aTeam: number | null = null, bTeam: number | null = null): Selection => ({
  kind: "sprint",
  first: { kind: "sprint", sprintId: a, teamId: aTeam },
  second: { kind: "sprint", sprintId: b, teamId: bTeam },
});
const persons = (aId: string, a: number, bId: string, b: number): Selection => ({
  kind: "katilimci",
  first: { kind: "katilimci", participantId: aId, sprintId: a },
  second: { kind: "katilimci", participantId: bId, sprintId: b },
});

describe("side summaries", () => {
  it("compares two sprints of different terms with the stored totals", () => {
    const result = buildComparison(sprints(7, 4), dataset, details());
    expect(result.first).toMatchObject({ title: "Bahar · SPR-1", detail: "Tüm program", score: 2.5, participantCount: 2 });
    expect(result.second.score).toBeCloseTo(3.3);
    expect(result.delta).toBe(0.8);
    expect(result.sameSubject).toBe(true);
  });

  it("marks two squads as different subjects and the same choice as identical", () => {
    const squads = buildComparison(sprints(4, 4, 1, 2), dataset, details());
    expect(squads).toMatchObject({ sameSubject: false, identical: false, first: { detail: "Ardıç", score: 3 } });
    expect(buildComparison(sprints(4, 4), dataset, details()).identical).toBe(true);
  });

  it("compares two program terms over all their sprints", () => {
    const result = buildComparison(
      { kind: "donem", first: { kind: "donem", iterationId: 10 }, second: { kind: "donem", iterationId: 20 } },
      dataset,
      details(),
    );
    expect(result.first).toMatchObject({ title: "Bahar", detail: "1 sprint", participantCount: 2 });
    expect(result.second).toMatchObject({ title: "Güz", detail: "2 sprint", participantCount: 4 });
    expect(result.second.score).toBeCloseTo((3 + 3.05 + 4 + 3.5 + 2.5 + 4.2 + 3) / 7);
  });

  it("flags a person whose score rests on fewer than three peers", () => {
    const hidden = buildGrowthDataset(sampleRows({ hiddenPeers: [{ periodId: "s1-t1", participantId: ADA }] }));
    const result = buildComparison(persons(ADA, 7, ADA, 4), hidden, details());
    expect(result.first).toMatchObject({ title: "Ada", detail: "Bahar · SPR-1", score: 2, belowPeerThreshold: true });
    expect(result.second.belowPeerThreshold).toBe(false);
  });
});

describe("competencies", () => {
  it("averages people and sorts by change; what one side lacks goes last without a delta", () => {
    const { competencies } = buildComparison(
      sprints(9, 4),
      dataset,
      details({
        competencyScores: [
          row("s2-t1", ADA, "iletisim", 3),
          row("s2-t1", BORA, "iletisim", 4),
          row("s3-t1", ADA, "iletisim", 3),
          row("s2-t1", ADA, "takim", 2),
          row("s3-t1", ADA, "takim", 3),
          row("s3-t1", ADA, "cozum", 5),
        ],
      }),
    );
    expect(competencies.map((c) => [c.name, c.first.score, c.second.score, c.delta])).toEqual([
      ["Takım çalışması", 2, 3, 1],
      ["İletişim", 3.5, 3, -0.5],
      ["Çözüm", null, 5, null],
    ]);
    expect(competencies[2].first.reason).toBe("missing");
  });

  it("never averages a hidden score and says why the side is empty", () => {
    const { competencies } = buildComparison(
      sprints(9, 4),
      dataset,
      details({
        competencyScores: [
          row("s2-t1", ADA, "iletisim", 1, { hidden: true }),
          row("s2-t1", BORA, "iletisim", 4),
          row("s3-t1", ADA, "iletisim", 5),
          row("s2-t1", ADA, "takim", 1, { hidden: true }),
          row("s3-t1", ADA, "takim", 4),
          row("s2-t1", ADA, "cozum", null),
          row("s3-t1", ADA, "cozum", null),
        ],
      }),
    );
    expect(competencies).toHaveLength(2);
    expect(competencies[0]).toMatchObject({ name: "İletişim", first: { score: 4 }, delta: 1 });
    expect(competencies[1]).toMatchObject({ first: { score: null, reason: "hidden" }, delta: null });
  });

  it("uses only the person's own rows and the chosen squad's rows", () => {
    const rows = details({
      competencyScores: [
        row("s3-t1", ADA, "iletisim", 2),
        row("s3-t1", BORA, "iletisim", 5),
        row("s3-t2", CEM, "iletisim", 4),
      ],
    });
    expect(buildComparison(persons(ADA, 4, BORA, 4), dataset, rows).competencies[0]).toMatchObject({
      first: { score: 2 },
      second: { score: 5 },
    });
    expect(buildComparison(sprints(4, 4, 1, 2), dataset, rows).competencies[0]).toMatchObject({
      first: { score: 3.5 },
      second: { score: 4 },
    });
  });
});

describe("evaluator types", () => {
  it("reads self, peer and mentor from the type scores and hides peers below the threshold", () => {
    const { types } = buildComparison(
      persons(ADA, 9, ADA, 4),
      dataset,
      details({
        typeScores: [
          { periodId: "s2-t1", participantId: ADA, type: "self", score: 4 },
          { periodId: "s2-t1", participantId: ADA, type: "teammate", score: 3 },
          { periodId: "s3-t1", participantId: ADA, type: "teammate", score: 3.5 },
        ],
        competencyScores: [row("s2-t1", ADA, "iletisim", 3, { raterType: "teammate", hidden: true })],
      }),
    );
    expect(types).toEqual([
      { type: "self", first: { score: 4, reason: null }, second: { score: null, reason: "missing" } },
      { type: "teammate", first: { score: null, reason: "hidden" }, second: { score: 3.5, reason: null } },
      {
        type: "mentor",
        first: { score: null, reason: "missing" },
        second: { score: null, reason: "missing" },
      },
      {
        type: "program_team",
        first: { score: null, reason: "missing" },
        second: { score: null, reason: "missing" },
      },
    ]);
  });

  it("averages the program team per person first", () => {
    const team = { raterType: "program_team" } as const;
    const { types } = buildComparison(
      sprints(4, 4),
      dataset,
      details({
        competencyScores: [
          row("s3-t1", ADA, "iletisim", 5, team),
          row("s3-t1", ADA, "takim", 5, team),
          row("s3-t1", ADA, "cozum", 5, team),
          row("s3-t1", BORA, "iletisim", 3, team),
        ],
      }),
    );
    expect(types[3].first.score).toBe(4);
  });
});

describe("people", () => {
  it("compares people with a score on both sides and counts the directions", () => {
    const { people } = buildComparison(sprints(9, 4), dataset, details());
    expect(people?.changes.map((c) => [c.name, c.delta, c.direction])).toEqual([
      ["Ada", 0.5, "up"],
      ["Cem", 0.2, "up"],
      ["Bora", -0.55, "down"],
    ]);
    expect(people?.counts).toEqual({ up: 2, same: 0, down: 1 });
    expect(people?.second.map((person) => person.name)).toEqual(["Ada", "Bora", "Cem", "Dila"]);
  });

  it("treats a change under 0,10 as unchanged", () => {
    expect([0.09, -0.09, 0, 0.1, -0.1].map(changeDirection)).toEqual(["same", "same", "same", "up", "down"]);
  });

  it("returns both distributions when two squads share nobody", () => {
    const { people } = buildComparison(sprints(4, 4, 1, 2), dataset, details());
    expect(people?.changes).toEqual([]);
    expect(people?.first.map((person) => person.name)).toEqual(["Ada", "Bora"]);
    expect(people?.second.map((person) => person.name)).toEqual(["Cem", "Dila"]);
  });

  it("is not built for a person comparison, and a journey is not built for the others", () => {
    expect(buildComparison(persons(ADA, 7, ADA, 4), dataset, details()).people).toBeNull();
    expect(buildComparison(sprints(9, 4), dataset, details()).journey).toBeNull();
  });
});

describe("journey", () => {
  it("follows one line for the same person and keeps gaps empty", () => {
    const { journey } = buildComparison(
      persons(CEM, 9, CEM, 4),
      dataset,
      details({
        competencyScores: [
          row("s2-t2", CEM, "iletisim", 4),
          row("s3-t2", CEM, "iletisim", 3, { hidden: true }),
          row("s3-t2", CEM, "takim", 2, { raterType: "mentor" }),
        ],
      }),
    );
    expect(journey?.sprints.map((sprint) => sprint.name)).toEqual(["SPR-1", "SPR-2", "SPR-10"]);
    expect(journey?.people).toEqual([
      {
        id: CEM,
        name: "Cem",
        points: [
          { sprintId: 7, overall: null, competencies: {} },
          { sprintId: 9, overall: 4, competencies: { iletisim: 4 } },
          { sprintId: 4, overall: 4.2, competencies: {} },
        ],
      },
    ]);
  });

  it("has two lines for two people", () => {
    const { journey, sameSubject } = buildComparison(persons(ADA, 7, CEM, 4), dataset, details());
    expect(journey?.people.map((person) => person.name)).toEqual(["Ada", "Cem"]);
    expect(sameSubject).toBe(false);
  });
});
