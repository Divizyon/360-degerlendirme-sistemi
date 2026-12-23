import { describe, expect, it } from "vitest";

import type { TeamProgress } from "@/features/mentor-inventory-progress/inventory-progress";
import type { MentorTeamResultsPageData } from "@/features/mentor-team-results/load-mentor-team-results";
import type { MentorMemberRow } from "@/features/mentor-team-results/member-rows";

import {
  TREND_PERIODS,
  inventorySummary,
  memberChanges,
  scoreChange,
  teamSnapshot,
  trendPeriodIds,
} from "./mentor-overview";

const member = (id: string, overall: number | null) =>
  ({ id, name: id, overall }) as unknown as MentorMemberRow;

describe("teamSnapshot", () => {
  it("is null without a selected period or a view", () => {
    expect(
      teamSnapshot({ periods: [], selectedPeriod: null, view: null }),
    ).toBeNull();
  });

  it("takes the team averages and the members of the selected period", () => {
    const data = {
      periods: [],
      selectedPeriod: { id: "p2", label: "Sprint 2" },
      view: {
        overall: { score: 3.4 },
        byType: {
          self: { score: 3.8 },
          teammate: { score: 3.2 },
          mentor: { score: null },
        },
      },
      members: [member("a", 3.1)],
    } as unknown as MentorTeamResultsPageData;
    expect(teamSnapshot(data)).toEqual({
      periodId: "p2",
      label: "Sprint 2",
      overall: 3.4,
      self: 3.8,
      teammate: 3.2,
      mentor: null,
      members: [member("a", 3.1)],
    });
  });

  it("keeps members null when they were not read", () => {
    const data = {
      periods: [],
      selectedPeriod: { id: "p1", label: "Sprint 1" },
      view: {
        overall: { score: 3 },
        byType: {
          self: { score: 3 },
          teammate: { score: 3 },
          mentor: { score: 3 },
        },
      },
    } as unknown as MentorTeamResultsPageData;
    expect(teamSnapshot(data)?.members).toBeNull();
  });
});

describe("trendPeriodIds", () => {
  const periods = ["p6", "p5", "p4", "p3", "p2", "p1"].map((id) => ({ id }));

  it("gives the selected period and the ones before it, oldest first, at most TREND_PERIODS", () => {
    expect(TREND_PERIODS).toBe(4);
    expect(trendPeriodIds(periods, "p6")).toEqual(["p3", "p4", "p5", "p6"]);
    expect(trendPeriodIds(periods, "p2")).toEqual(["p1", "p2"]);
  });

  it("is empty for an unknown period", () => {
    expect(trendPeriodIds(periods, "x")).toEqual([]);
  });
});

describe("scoreChange", () => {
  it("rounds the change to one decimal, as it is shown", () => {
    expect(scoreChange(3.456, 3.1)).toBe(0.4);
    expect(scoreChange(2.5, 3)).toBe(-0.5);
    // A small fall is "no change", not a down arrow with 0,0 (and never -0).
    expect(Object.is(scoreChange(3.36, 3.4), 0)).toBe(true);
  });

  it("is null when a side has no score", () => {
    expect(scoreChange(null, 3)).toBeNull();
    expect(scoreChange(3, null)).toBeNull();
    expect(scoreChange(3, undefined)).toBeNull();
  });
});

describe("memberChanges", () => {
  it("matches members by id against the previous period", () => {
    const changes = memberChanges(
      [member("a", 3.5), member("b", 3), member("c", null)],
      [member("a", 3), member("c", 2)],
    );
    expect(changes.get("a")).toBe(0.5);
    expect(changes.get("b")).toBeNull();
    expect(changes.get("c")).toBeNull();
  });

  it("gives no change without a previous period", () => {
    expect(memberChanges([member("a", 3)], null).get("a")).toBeNull();
  });
});

describe("inventorySummary", () => {
  it("is null without a published comparison", () => {
    expect(inventorySummary(null, null)).toBeNull();
    expect(inventorySummary("Bitiş envanteri", null)).toBeNull();
  });

  it("summarises the team's change and the best sections", () => {
    const progress = {
      members: [{}, {}, {}],
      sections: [],
      comparedMemberCount: 2,
      teamAverageGap: 0.4,
      bestSections: [{ section: "İletişim" }, { section: "Takım" }],
    } as unknown as TeamProgress;
    expect(inventorySummary("Bitiş envanteri", progress)).toEqual({
      label: "Bitiş envanteri",
      teamAverageGap: 0.4,
      comparedMemberCount: 2,
      memberCount: 3,
      bestSections: ["İletişim", "Takım"],
    });
  });
});
