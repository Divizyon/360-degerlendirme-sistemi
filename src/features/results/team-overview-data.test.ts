import { describe, expect, it } from "vitest";

import type { TeamCompletionSummary } from "./completion";
import {
  closingDays,
  cumulativeCompleted,
  finishedTeamCount,
  laggingTeam,
  teamsFromBehind,
  weekdayLabel,
} from "./team-overview-data";

const days = (counts: number[]) => ({
  daysLeft: 2,
  lastSevenDays: counts.map((count, index) => ({ date: `2026-12-${String(16 + index).padStart(2, "0")}`, count })),
});

const team = (teamId: number | null, name: string, completed: number, assigned: number): TeamCompletionSummary => ({
  teamId,
  teamName: name,
  completion: {
    assigned,
    completed,
    remaining: assigned - completed,
    percent: assigned === 0 ? null : Math.round((completed / assigned) * 100),
  },
});

describe("cumulativeCompleted", () => {
  it("starts from the earlier completions and ends at the total", () => {
    const points = cumulativeCompleted(days([0, 0, 2, 1, 0, 3, 4]), 30);
    expect(points.map((point) => point.total)).toEqual([20, 20, 22, 23, 23, 26, 30]);
    expect(points.at(-1)).toMatchObject({ date: "2026-12-22", day: "Sal", added: 4 });
  });

  it("never goes below zero and is empty without activity", () => {
    expect(cumulativeCompleted(days([1, 1, 1, 1, 1, 1, 1]), 3)[0]?.total).toBe(1);
    expect(cumulativeCompleted(undefined, 3)).toEqual([]);
  });

  it("names the days in Turkish", () => {
    expect(weekdayLabel("2026-12-16")).toBe("Çar");
    expect(weekdayLabel("2026-12-20")).toBe("Paz");
  });
});

describe("closingDays", () => {
  const range = { startsAt: "2026-12-18T09:00:00+03:00", endsAt: "2026-12-24T23:59:00+03:00" };
  it("counts the days of the range and those passed, today included (the server's last activity day)", () => {
    expect(closingDays(range, days([0, 0, 0, 0, 0, 0, 0]))).toEqual({ totalDays: 7, passedDays: 5, leftDays: 2 });
  });
  it("stays inside the range and is null without a day", () => {
    expect(closingDays({ ...range, endsAt: "2026-12-20T23:59:00+03:00" }, days([0, 0, 0, 0, 0, 0, 0]))).toEqual({
      totalDays: 3,
      passedDays: 3,
      leftDays: 0,
    });
    expect(closingDays(range, undefined)).toBeNull();
  });
});

describe("teams", () => {
  const teams = [team(1, "Marketplace", 9, 10), team(null, "Ekipsiz", 0, 4), team(2, "Program İzleme", 2, 10), team(3, "Boş", 0, 0)];
  it("orders from the furthest behind, teams without tasks last", () => {
    expect(teamsFromBehind(teams).map((item) => item.teamName)).toEqual(["Ekipsiz", "Program İzleme", "Marketplace", "Boş"]);
  });
  it("picks the lagging real team, never Ekipsiz, and none when all are done", () => {
    expect(laggingTeam(teams)?.teamName).toBe("Program İzleme");
    expect(laggingTeam([team(1, "A", 5, 5), team(null, "Ekipsiz", 0, 3)])).toBeNull();
  });
  it("counts finished real teams", () => {
    expect(finishedTeamCount([team(1, "A", 5, 5), team(2, "B", 1, 5), team(null, "Ekipsiz", 3, 3)])).toEqual({
      finished: 1,
      total: 2,
    });
  });
});
