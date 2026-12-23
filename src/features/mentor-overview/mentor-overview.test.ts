import { describe, expect, it } from "vitest";

import type { AssignedEvaluationItem } from "@/features/evaluation/assigned-evaluations";
import type { TeamProgress } from "@/features/mentor-inventory-progress/inventory-progress";
import type { MentorTeamResultsPageData } from "@/features/mentor-team-results/load-mentor-team-results";
import type { MentorMemberRow } from "@/features/mentor-team-results/member-rows";

import {
  TREND_PERIODS,
  inventorySummary,
  memberChanges,
  nextForms,
  scoreChange,
  teamOptions,
  teamSnapshot,
  teamTrend,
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

describe("teamTrend", () => {
  const snap = (
    periodId: string,
    label: string,
    overall: number | null,
    members: MentorMemberRow[] | null = null,
  ) => ({
    periodId,
    label,
    overall,
    self: null,
    teammate: null,
    mentor: null,
    members,
  });

  it("counts the rising sprints, the steps and the total since the first sprint", () => {
    const trend = teamTrend([
      snap("p1", "Sprint 1", 3.4),
      snap("p2", "Sprint 2", 3.6),
      snap("p3", "Sprint 3", 3.7),
    ]);
    expect(trend.points.map((point) => point.score)).toEqual([3.4, 3.6, 3.7]);
    expect(trend.steps).toEqual([0.2, 0.1]);
    expect(trend.lastChange).toBe(0.1);
    expect(trend.risingSprints).toBe(3);
    expect(trend.total).toBe(0.3);
  });

  it("stops the rising run at a fall and skips sprints without a team average", () => {
    const trend = teamTrend([
      snap("p1", "Sprint 1", 3.6),
      snap("p2", "Sprint 2", 3.2),
      snap("p3", "Sprint 3", null),
      snap("p4", "Sprint 4", 3.5),
    ]);
    expect(trend.points.map((point) => point.periodId)).toEqual([
      "p1",
      "p2",
      "p4",
    ]);
    expect(trend.risingSprints).toBe(2);
    expect(trend.total).toBe(-0.1);
  });

  it("has no change with one sprint", () => {
    const trend = teamTrend([snap("p1", "Sprint 1", 3)]);
    expect(trend).toMatchObject({
      steps: [],
      lastChange: null,
      risingSprints: 0,
      total: null,
      improvers: [],
    });
  });

  it("lists the members who rose most since the first sprint, at most three, only rises", () => {
    const first = [
      member("a", 3),
      member("b", 3),
      member("c", 3),
      member("d", 3),
      member("e", 3),
    ];
    const last = [
      member("a", 3.6),
      member("b", 3.5),
      member("c", 3.2),
      member("d", 3.1),
      member("e", 2.8),
    ];
    const trend = teamTrend([
      snap("p1", "Sprint 1", 3, first),
      snap("p2", "Sprint 2", 3.2, last),
    ]);
    expect(trend.improvers).toEqual([
      { id: "a", name: "a", change: 0.6 },
      { id: "b", name: "b", change: 0.5 },
      { id: "c", name: "c", change: 0.2 },
    ]);
    expect(trend.improversSince).toBe("S1");
  });

  it("has no improvers when the members were not read", () => {
    expect(
      teamTrend([
        snap("p1", "Sprint 1", 3),
        snap("p2", "Sprint 2", 3.2, [member("a", 3)]),
      ]).improvers,
    ).toEqual([]);
  });
});

describe("nextForms", () => {
  const item = (
    id: string,
    status: string,
    endsAt: string,
    extra: Record<string, unknown> = {},
  ) =>
    ({
      id,
      rateeName: `Üye ${id}`,
      relation: "mentor",
      relationLabel: "Mentor",
      periodId: `p-${endsAt}`,
      periodTitle: `Dönem ${endsAt}`,
      periodStatus: "active",
      periodEndsAt: endsAt,
      periodStartsAt: null,
      completedAt: null,
      status,
      statusLabel: status,
      progress: null,
      ...extra,
    }) as unknown as AssignedEvaluationItem;

  it("gives the started forms first, then the new ones, at most three, and counts the rest", () => {
    const result = nextForms([
      item("a", "assigned", "2027-01-10T20:59:00Z"),
      item("b", "submitted", "2027-01-10T20:59:00Z"),
      item("c", "draft", "2027-01-10T20:59:00Z", {
        progress: { answered: 2, total: 6 },
      }),
      item("d", "assigned", "2027-01-10T20:59:00Z"),
      item("e", "assigned", "2027-01-10T20:59:00Z"),
    ]);
    expect(result.forms.map((form) => form.id)).toEqual(["c", "a", "d"]);
    expect(result.forms[0]!.progress).toEqual({ answered: 2, total: 6 });
    expect(result.forms[1]!.progress).toBeNull();
    expect(result.more).toBe(1);
  });

  it("is empty when every form is sent", () => {
    expect(nextForms([item("b", "submitted", "2027-01-10T20:59:00Z")])).toEqual(
      { forms: [], more: 0 },
    );
  });
});

describe("teams", () => {
  const periods = [
    { id: "a3", teamId: 1, teamName: "Ekip A" },
    { id: "b2", teamId: 2, teamName: "Ekip B" },
    { id: "a2", teamId: 1, teamName: "Ekip A" },
    { id: "a1", teamId: 1, teamName: "Ekip A" },
  ];

  it("keeps the trend to the selected period's team", () => {
    expect(trendPeriodIds(periods, "a3")).toEqual(["a1", "a2", "a3"]);
    expect(trendPeriodIds(periods, "b2")).toEqual(["b2"]);
  });

  it("lists each team once with its newest period", () => {
    expect(teamOptions(periods)).toEqual([
      { teamId: 1, name: "Ekip A", newestPeriodId: "a3" },
      { teamId: 2, name: "Ekip B", newestPeriodId: "b2" },
    ]);
  });
});
