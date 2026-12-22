import { describe, expect, it } from "vitest";

import { buildGrowthDataset } from "./dataset";
import { buildGrowthHome, findActiveIteration, istanbulDay, TOP_RISER_COUNT } from "./growth-home";
import { ADA, BORA, sampleRows } from "./test-rows";

const NOW = new Date("2026-12-22T09:00:00Z");
const dataset = buildGrowthDataset(sampleRows());

describe("findActiveIteration", () => {
  it("is the term that contains today", () => {
    expect(findActiveIteration(dataset, NOW)?.name).toBe("Güz");
    expect(findActiveIteration(dataset, new Date("2026-04-01T09:00:00Z"))?.name).toBe("Bahar");
  });

  it("uses the calendar day in Türkiye at the edge of a term", () => {
    const lateEvening = new Date("2026-02-28T21:30:00Z"); // 1 March 00:30 in Istanbul
    expect(istanbulDay(lateEvening)).toBe("2026-03-01");
    expect(findActiveIteration(dataset, lateEvening)?.name).toBe("Bahar");
  });

  it("falls back to the latest term with results between terms", () => {
    expect(findActiveIteration(dataset, new Date("2027-01-15T09:00:00Z"))?.name).toBe("Güz");
  });

  it("stays on the current term even when it has no result yet", () => {
    const home = buildGrowthHome(dataset, new Date("2027-04-01T09:00:00Z"));
    expect(home.activeIteration?.name).toBe("Gelecek");
    expect(home.sinceTermStart).toBeNull();
    expect(home.lastSprint).toBeNull();
  });
});

describe("buildGrowthHome", () => {
  it("shows each squad's last sprint and the change from its previous one", () => {
    const [ardic, cinar] = buildGrowthHome(dataset, NOW).teams;
    expect(ardic).toMatchObject({ name: "Ardıç", participantCount: 2, latest: { sprintId: 4, average: 3 } });
    expect(ardic.previous?.sprintId).toBe(9);
    expect(ardic.delta).toBe(-0.03); // 3,03 → 3,00
    expect(ardic.points).toHaveLength(3);
    expect(cinar).toMatchObject({ latest: { average: 3.6 }, delta: -0.4 });
  });

  it("leaves the change empty for a squad with a single sprint and skips a squad without scores", () => {
    const rows = sampleRows();
    const single = buildGrowthDataset({ ...rows, periods: rows.periods.filter((period) => period.id !== "s2-t2") });
    expect(buildGrowthHome(single, NOW).teams[1]).toMatchObject({ previous: null, delta: null });
    const none = buildGrowthDataset({ ...rows, periodTotals: rows.periodTotals.filter((r) => !r.periodId.endsWith("t2")) });
    expect(buildGrowthHome(none, NOW).teams.map((team) => team.name)).toEqual(["Ardıç"]);
  });

  it("lists only people who improved inside the active term", () => {
    const { sinceTermStart, lastSprint } = buildGrowthHome(dataset, NOW);
    // Ada's 2,00 in Bahar is not used; Bora went down; Dila has one sprint.
    expect(sinceTermStart?.people.map(({ name, from, to, delta }) => [name, from, to, delta])).toEqual([
      ["Ada", 3, 3.5, 0.5],
      ["Cem", 4, 4.2, 0.2],
    ]);
    expect(sinceTermStart).toMatchObject({ fromName: "SPR-2", toName: "SPR-10" });
    expect(lastSprint).toEqual(sinceTermStart);
  });

  it("keeps the top five and leaves out people below the peer threshold", () => {
    const rows = sampleRows();
    const extra = Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000010${i}`);
    const many = buildGrowthDataset({
      ...rows,
      people: [...rows.people, ...extra.map((id, i) => ({ id, name: `Kişi ${i}` }))],
      overallScores: [
        ...rows.overallScores,
        ...extra.flatMap((id, i) => [
          { periodId: "s2-t1", participantId: id, score: 1 },
          { periodId: "s3-t1", participantId: id, score: 2 + i / 10 },
        ]),
      ],
      hiddenPeers: [{ periodId: "s3-t1", participantId: extra[6] }],
    });
    const people = buildGrowthHome(many, NOW).sinceTermStart?.people ?? [];
    expect(people).toHaveLength(TOP_RISER_COUNT);
    expect(people.map((person) => person.name)).toEqual(["Kişi 5", "Kişi 4", "Kişi 3", "Kişi 2", "Kişi 1"]);
    expect(people.some((person) => person.id === ADA || person.id === BORA)).toBe(false);
  });
});
