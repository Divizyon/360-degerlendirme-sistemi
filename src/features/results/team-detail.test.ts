import { describe, expect, it } from "vitest";

import type { OverallCompletionData } from "./completion";
import {
  findTeamDetail,
  parseTeamDetailTab,
  periodLengthDays,
  RATER_TYPE_DESCRIPTIONS,
  teamDetailBackLink,
  teamDetailPath,
} from "./team-detail";

const RATE = { assigned: 3, completed: 1, remaining: 2, percent: 33 };

const DATA: OverallCompletionData = {
  periods: [],
  selectedPeriod: {
    id: "p1",
    title: "Sprint 3",
    status: "active",
    statusLabel: "Açık",
    startsAt: "2026-12-14T07:00:00Z",
    endsAt: "2026-12-21T15:00:00Z",
  },
  completion: RATE,
  teamCompletions: [
    { teamId: 7, teamName: "Çınar", completion: RATE },
    { teamId: null, teamName: "Ekipsiz", completion: { assigned: 1, completed: 1, remaining: 0, percent: 100 } },
  ],
  participantsByTeam: [
    {
      teamId: 7,
      teamName: "Çınar",
      completion: RATE,
      participants: [
        {
          userId: "u1",
          userName: "Zeynep",
          completed: 1,
          total: 3,
          lastRemindedAt: null,
          byRaterType: [
            { raterType: "teammate", label: "Akran", completed: 0, total: 2 },
            { raterType: "self", label: "Öz", completed: 1, total: 1 },
          ],
        },
      ],
    },
  ],
};

describe("findTeamDetail (Efe rev35)", () => {
  it("returns the team, its people and its per-relation counts in RATER_TYPES order", () => {
    const detail = findTeamDetail(DATA, "7");
    expect(detail?.team.teamName).toBe("Çınar");
    expect(detail?.participantCount).toBe(1);
    expect(detail?.byRaterType.map((item) => [item.raterType, item.completed, item.total])).toEqual([
      ["self", 1, 1],
      ["teammate", 0, 2],
    ]);
  });

  it("finds people without a team by the 'none' key, even with no person list", () => {
    const detail = findTeamDetail(DATA, "none");
    expect(detail?.team.teamName).toBe("Ekipsiz");
    expect(detail?.group).toBeNull();
    expect(detail?.byRaterType).toEqual([]);
  });

  it("returns null for an unknown team or when no period is selected", () => {
    expect(findTeamDetail(DATA, "99")).toBeNull();
    expect(findTeamDetail({ ...DATA, selectedPeriod: null }, "7")).toBeNull();
  });
});

describe("findTeamDetail participant count (Efe rev38)", () => {
  it("counts only participants, not the team's mentor or program team", () => {
    const group = DATA.participantsByTeam[0]!;
    const mentor = {
      userId: "m1",
      userName: "Mentor",
      completed: 0,
      total: 1,
      lastRemindedAt: null,
      byRaterType: [{ raterType: "mentor" as const, label: "Mentor", completed: 0, total: 1 }],
    };
    const data = { ...DATA, participantsByTeam: [{ ...group, participants: [...group.participants, mentor] }] };
    expect(findTeamDetail(data, "7")?.participantCount).toBe(1);
  });
});

describe("team detail helpers", () => {
  it("reads the tab from ?sekme= and falls back to Değerlendirmeler", () => {
    expect(parseTeamDetailTab("atamalar")).toBe("atamalar");
    expect(parseTeamDetailTab(["sure", "atamalar"])).toBe("sure");
    expect(parseTeamDetailTab("yok")).toBe("degerlendirmeler");
    // The Tamamlanma tab was removed (Efe rev44): old links open the first tab.
    expect(parseTeamDetailTab("tamamlanma")).toBe("degerlendirmeler");
    // The Formlar tab was removed too (Efe rev49).
    expect(parseTeamDetailTab("formlar")).toBe("degerlendirmeler");
    expect(parseTeamDetailTab(undefined)).toBe("degerlendirmeler");
  });

  it("builds the detail address with the period, and the tab only when it is not the first", () => {
    expect(teamDetailPath("7", "p 1")).toBe("/genel-bakis/7?donem=p+1");
    expect(teamDetailPath("none", "p1", "atamalar")).toBe("/genel-bakis/none?donem=p1&sekme=atamalar");
    expect(teamDetailPath("7", "p1", "degerlendirmeler")).toBe("/genel-bakis/7?donem=p1");
  });

  it("keeps the address and the back link under Değerlendirme takibi for its team rows (Efe, 21 Ara)", () => {
    expect(teamDetailPath("7", "p 1", undefined, "ilerleme")).toBe("/ilerleme/ekip/7?donem=p+1");
    expect(teamDetailPath("7", "p1", "atamalar", "ilerleme")).toBe("/ilerleme/ekip/7?donem=p1&sekme=atamalar");
    expect(teamDetailBackLink("p 1", "ilerleme")).toEqual({ href: "/ilerleme?donem=p%201", label: "Değerlendirme takibi" });
    expect(teamDetailBackLink("p1")).toEqual({ href: "/genel-bakis?donem=p1", label: "Genel bakış" });
  });

  it("counts the period length in whole days, rounded up", () => {
    expect(periodLengthDays("2026-12-14T07:00:00Z", "2026-12-21T15:00:00Z")).toBe(8);
    expect(periodLengthDays("2026-12-14T07:00:00Z", "2026-12-21T07:00:00Z")).toBe(7);
    expect(periodLengthDays("2026-12-14T07:00:00Z", undefined)).toBeNull();
    expect(periodLengthDays("2026-12-14T07:00:00Z", "2026-12-01T00:00:00Z")).toBeNull();
  });

  it("describes all six relations", () => {
    expect(Object.keys(RATER_TYPE_DESCRIPTIONS)).toHaveLength(6);
    expect(RATER_TYPE_DESCRIPTIONS.self).toBe("Katılımcı → kendisi");
  });
});
