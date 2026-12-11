import { describe, expect, it } from "vitest";

import { istanbulDate, type SquadMembership, teamLookup, teamsOnDate, withTeams } from "./participant-teams";

const member = (userId: string, squadId: number, joinedOn: string, leftOn: string | null = null): SquadMembership => ({
  userId,
  squadId,
  joinedOn,
  leftOn,
});

describe("istanbulDate", () => {
  it("uses the Istanbul day, not the UTC day", () => {
    expect(istanbulDate("2026-11-30T22:30:00Z")).toBe("2026-12-01");
    expect(istanbulDate("2026-12-01T20:59:00Z")).toBe("2026-12-01");
  });
});

describe("teamsOnDate", () => {
  it("takes the team the person was in on the period start, not the current one (AC1, AC2)", () => {
    const rows = [member("a", 1, "2026-10-01", "2026-11-14"), member("a", 2, "2026-11-15")];
    expect(teamsOnDate(rows, "2026-11-01").get("a")).toBe(1);
    expect(teamsOnDate(rows, "2026-12-01").get("a")).toBe(2);
  });

  it("counts the joining and leaving days as membership", () => {
    const rows = [member("a", 1, "2026-11-01", "2026-11-10")];
    expect(teamsOnDate(rows, "2026-11-01").get("a")).toBe(1);
    expect(teamsOnDate(rows, "2026-11-10").get("a")).toBe(1);
    expect(teamsOnDate(rows, "2026-11-11").has("a")).toBe(false);
    expect(teamsOnDate(rows, "2026-10-31").has("a")).toBe(false);
  });

  it("leaves the team empty when the person is in two teams that day", () => {
    const rows = [member("a", 1, "2026-10-01"), member("a", 2, "2026-11-01"), member("b", 3, "2026-10-01")];
    const teams = teamsOnDate(rows, "2026-11-05");
    expect(teams.has("a")).toBe(false);
    expect(teams.get("b")).toBe(3);
  });
});

describe("withTeams", () => {
  const teams = new Map([
    ["rater", 1],
    ["ratee", 2],
  ]);

  it("writes the rater's and the ratee's own teams", () => {
    const rows = withTeams([{ rater_id: "rater", ratee_id: "ratee", rater_type: "teammate" }], teamLookup(null, teams));
    expect(rows).toEqual([
      { rater_id: "rater", ratee_id: "ratee", rater_type: "teammate", rater_team_id: 1, ratee_team_id: 2 },
    ]);
  });

  it("leaves the rater team empty for an anonymous row and the team empty for an unknown person", () => {
    const rows = withTeams([{ rater_id: null, ratee_id: "other" }], teamLookup(null, teams));
    expect(rows[0]).toMatchObject({ rater_team_id: null, ratee_team_id: null });
  });

  it("uses the period's team when the period has one", () => {
    const rows = withTeams([{ rater_id: null, ratee_id: "ratee" }], teamLookup(9, teams));
    expect(rows[0]).toMatchObject({ rater_team_id: 9, ratee_team_id: 9 });
  });
});
