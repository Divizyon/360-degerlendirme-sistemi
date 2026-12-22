import { describe, expect, it } from "vitest";

import { buildGrowthDataset, peopleScores, periodsAverage, personSprintScores, shownDelta } from "./dataset";
import { ADA, BORA, sampleRows } from "./test-rows";

describe("buildGrowthDataset", () => {
  it("orders sprints by date, not by name or id, and drops sprints without a published period", () => {
    const { sprints, iterations } = buildGrowthDataset(sampleRows());
    expect(sprints.map((sprint) => sprint.label)).toEqual(["Bahar · SPR-1", "Güz · SPR-2", "Güz · SPR-10"]);
    expect(iterations.map((iteration) => iteration.name)).toEqual(["Bahar", "Güz"]);
  });

  it("lists squads and people in Turkish order and keeps people whose name could not be read", () => {
    const rows = sampleRows();
    const dataset = buildGrowthDataset({ ...rows, people: rows.people.filter((person) => person.id !== ADA) });
    expect(dataset.teams.map((team) => team.name)).toEqual(["Ardıç", "Çınar"]);
    expect(dataset.people.find((person) => person.id === ADA)?.name).toBe("Katılımcı");
  });
});

describe("scores", () => {
  it("weights every person equally: total ÷ count, not the mean of squad averages", () => {
    const totals = new Map([
      ["x", { periodId: "x", totalScore: 6, scoredCount: 3 }],
      ["y", { periodId: "y", totalScore: 5, scoredCount: 1 }],
      ["z", { periodId: "z", totalScore: null, scoredCount: 0 }],
    ]);
    expect(periodsAverage(["x", "y", "z"], totals)).toEqual({ average: 11 / 4, count: 4 });
    expect(periodsAverage(["z", "yok"], totals)).toEqual({ average: null, count: 0 });
  });

  it("averages a person's rounds in the same sprint", () => {
    const rows = sampleRows();
    const dataset = buildGrowthDataset({
      ...rows,
      periods: [...rows.periods, { id: "s1-t1-2", sprintId: 7, teamId: 1 }],
      overallScores: [...rows.overallScores, { periodId: "s1-t1-2", participantId: ADA, score: 4 }],
    });
    expect(personSprintScores(dataset, ADA)[0]).toEqual({ sprintId: 7, score: 3, belowPeerThreshold: false });
  });

  it("uses the squad of the latest sprint for a person who changed squads", () => {
    const rows = sampleRows();
    const dataset = buildGrowthDataset({
      ...rows,
      overallScores: [
        ...rows.overallScores.filter((row) => !(row.periodId === "s3-t1" && row.participantId === ADA)),
        { periodId: "s3-t2", participantId: ADA, score: 4 },
      ],
    });
    const ids = dataset.periods.map((period) => period.id);
    expect(peopleScores(dataset, ids).find((person) => person.id === ADA)?.teamName).toBe("Çınar");
  });

  it("leaves people below the peer threshold out of the lists, like period_results does", () => {
    const dataset = buildGrowthDataset(sampleRows({ hiddenPeers: [{ periodId: "s1-t1", participantId: BORA }] }));
    expect(peopleScores(dataset, ["s1-t1"]).map((person) => person.name)).toEqual(["Ada"]);
    expect(personSprintScores(dataset, BORA)[0].belowPeerThreshold).toBe(true);
  });

  it("takes the difference of the shown scores and never treats a missing score as zero", () => {
    expect(shownDelta(3.544, 4.496)).toBe(0.96); // 3,54 → 4,50
    expect(shownDelta(null, 4)).toBeNull();
    expect(shownDelta(4, null)).toBeNull();
  });
});
