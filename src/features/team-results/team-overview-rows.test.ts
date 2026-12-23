// Ekip kartları (sprint + ekip) ve önceki dönem tabanı (23 Aralık). Sahte veri; gerçek kişi ya da ekip yok.
import { describe, expect, it } from "vitest";

import { buildTeamOverviewRows } from "./team-overview-rows";

// Kasım (10): Sprint A; ekip 10 ve ekip 20. Aralık (11): Sprint B; ekip 10 (iki tur), ekip 30 (yeni kimlik, üyeleri
// Kasım'da ekip 20'deydi) ve ekip 40 (yeni kişiler). Aralık'ta ayrıca Sprint C (daha geç başlar), ekip 10.
const sprints = [
  { id: 1, name: "Sprint A", iterationId: 10, startsOn: "2026-11-02" },
  { id: 2, name: "Sprint B", iterationId: 11, startsOn: "2026-12-01" },
  { id: 3, name: "Sprint C", iterationId: 11, startsOn: "2026-12-15" },
];
const allPeriods = [
  { id: "k-10", sprintId: 1, teamId: 10 },
  { id: "k-20", sprintId: 1, teamId: 20 },
  { id: "a-10", sprintId: 2, teamId: 10 },
  { id: "a-10-2", sprintId: 2, teamId: 10 },
  { id: "a-30", sprintId: 2, teamId: 30 },
  { id: "a-40", sprintId: 2, teamId: 40 },
  { id: "c-10", sprintId: 3, teamId: 10 },
];
const totals = [
  { periodId: "k-10", totalScore: 8, scoredCount: 2 },
  { periodId: "k-20", totalScore: 9, scoredCount: 2 },
  { periodId: "a-10", totalScore: 4.5, scoredCount: 1 },
  { periodId: "a-10-2", totalScore: 8, scoredCount: 2 },
  { periodId: "a-30", totalScore: 8.4, scoredCount: 2 },
  { periodId: "a-40", totalScore: 3.9, scoredCount: 1 },
  { periodId: "c-10", totalScore: 4.2, scoredCount: 1 },
];
const members = [
  { periodId: "a-10", participantId: "u1" },
  { periodId: "a-10-2", participantId: "u2" },
  { periodId: "a-30", participantId: "u3" },
  { periodId: "a-30", participantId: "u4" },
  { periodId: "a-40", participantId: "u9" },
  { periodId: "c-10", participantId: "u1" },
];
const memberScores = [
  { periodId: "k-10", participantId: "u1", score: 4 },
  { periodId: "k-10", participantId: "u2", score: 4 },
  { periodId: "k-20", participantId: "u3", score: 4.4 },
  { periodId: "k-20", participantId: "u3", score: 4.6 },
  { periodId: "k-20", participantId: "u4", score: 4 },
];
const base = {
  iterationId: 11,
  periods: [{ iterationId: 10 }, { iterationId: 11 }],
  sprints,
  teamNames: new Map([
    [10, "Çınar"],
    [20, "Meşe"],
    [30, "Ardıç"],
  ]),
  allPeriods,
  totals,
  members,
  memberScores,
};

describe("buildTeamOverviewRows", () => {
  it("one card per sprint + team of the shown period: sprints by start, teams by name; rounds merge (scored_count weighted)", () => {
    const rows = buildTeamOverviewRows(base);
    expect(rows.map((row) => [row.key, row.sprintName, row.teamName, row.periodIds])).toEqual([
      ["2-30", "Sprint B", "Ardıç", ["a-30"]],
      ["2-10", "Sprint B", "Çınar", ["a-10", "a-10-2"]],
      ["2-40", "Sprint B", "Ekip 40", ["a-40"]],
      ["3-10", "Sprint C", "Çınar", ["c-10"]],
    ]);
    const cinar = rows.find((row) => row.key === "2-10");
    expect(cinar?.average).toBeCloseTo(12.5 / 3);
    expect(cinar?.people).toBe(3);
  });

  it("a/b/c: same team id → team score; new id → members' Kasım average (per person first); no data → null", () => {
    const rows = buildTeamOverviewRows(base);
    const baseline = (key: string) => rows.find((row) => row.key === key)?.history;
    // a) Çınar Kasım'da da vardı: ekibin Kasım puanı 8 ÷ 2 = 4.
    expect(baseline("2-10")).toEqual([{ iterationId: 10, baseline: { value: 4, source: "team" } }]);
    // Aynı ekip başka sprintte de aynı tabanı alır (ekibin dönemdeki bütün dönemleri).
    expect(baseline("3-10")).toEqual([{ iterationId: 10, baseline: { value: 4, source: "team" } }]);
    // b) Ardıç yeni kimlik: u3 (4,4 ve 4,6 → 4,5) ve u4 (4,0) → 4,25.
    const ardic = baseline("2-30")?.[0];
    expect(ardic?.baseline?.source).toBe("members");
    expect(ardic?.baseline?.value).toBeCloseTo(4.25);
    // c) Ekip 40: kimlik de üyeler de Kasım'da yok.
    expect(baseline("2-40")).toEqual([{ iterationId: 10, baseline: null }]);
  });

  it("a team filter keeps only that team's cards, but rule b still reads other teams' periods", () => {
    const rows = buildTeamOverviewRows({ ...base, teamId: 30 });
    expect(rows.map((row) => row.key)).toEqual(["2-30"]);
    expect(rows[0].history[0].baseline?.value).toBeCloseTo(4.25);
  });

  it("members fall back to participants with results when the scope list is empty", () => {
    const rows = buildTeamOverviewRows({
      ...base,
      members: [],
      participants: [
        { periodId: "a-30", participantId: "u3" },
        { periodId: "a-30", participantId: "u3" },
      ],
    });
    const ardic = rows.find((row) => row.key === "2-30");
    expect(ardic?.history[0].baseline?.value).toBeCloseTo(4.5);
    expect(ardic?.distinctPeople).toBe(1);
  });

  it("first period: no history; people and forms come from the card's periods", () => {
    const rows = buildTeamOverviewRows({
      ...base,
      periods: [{ iterationId: 11 }],
      forms: [
        { periodId: "a-10", assignedCount: 4, completedCount: 3 },
        { periodId: "a-10-2", assignedCount: 4, completedCount: 5 },
        { periodId: "a-30", assignedCount: 0, completedCount: 0 },
      ],
    });
    const cinar = rows.find((row) => row.key === "2-10");
    expect(cinar?.history).toEqual([]);
    expect([cinar?.submitted, cinar?.expected]).toEqual([7, 8]);
    expect(cinar?.distinctPeople).toBeNull();
  });

  it("competencies: current score of the card and the previous baseline with the same a/b/c rule", () => {
    const rows = buildTeamOverviewRows({
      ...base,
      competencyScores: [
        { periodId: "a-10", participantId: "u1", competencyId: "c1", score: 4.5 },
        { periodId: "k-10", participantId: "u1", competencyId: "c1", score: 4 },
        { periodId: "a-30", participantId: "u3", competencyId: "c1", score: 4.6 },
        { periodId: "a-30", participantId: "u4", competencyId: "c1", score: 4.2 },
        { periodId: "k-20", participantId: "u3", competencyId: "c1", score: 4 },
        { periodId: "k-20", participantId: "u4", competencyId: "c1", score: 4.2 },
        { periodId: "a-40", participantId: "u9", competencyId: "c2", score: 3.5 },
      ],
      competencies: [{ id: "c1", name: "İletişim" }],
    });
    const competencies = (key: string) => rows.find((row) => row.key === key)?.competencies;
    expect(competencies("2-10")).toEqual([
      { competencyId: "c1", name: "İletişim", average: 4.5, baseline: { value: 4, source: "team" } },
    ]);
    const ardic = competencies("2-30")?.[0];
    expect(ardic?.average).toBeCloseTo(4.4);
    expect(ardic?.baseline?.source).toBe("members");
    expect(ardic?.baseline?.value).toBeCloseTo(4.1);
    expect(competencies("2-40")).toEqual([
      { competencyId: "c2", name: "Adı bulunamayan yetkinlik", average: 3.5, baseline: null },
    ]);
  });
});
