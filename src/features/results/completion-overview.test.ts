import { describe, expect, it } from "vitest";

import { buildCompletionActivity, type ParticipantTeamGroup } from "./completion";
import { listPendingPeople, sumCompletionByRaterType } from "./completion-overview";

const RATE = { assigned: 0, completed: 0, remaining: 0, percent: null };

const GROUPS: ParticipantTeamGroup[] = [
  {
    teamId: 1,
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
          { raterType: "self", label: "Öz", completed: 1, total: 1 },
          { raterType: "teammate", label: "Akran", completed: 0, total: 2 },
        ],
      },
      {
        userId: "u2",
        userName: "Ali",
        completed: 2,
        total: 2,
        lastRemindedAt: null,
        byRaterType: [{ raterType: "teammate", label: "Akran", completed: 2, total: 2 }],
      },
    ],
  },
  {
    teamId: 2,
    teamName: "Meşe",
    completion: RATE,
    participants: [
      {
        userId: "u3",
        userName: "Çağla",
        completed: 0,
        total: 2,
        lastRemindedAt: null,
        byRaterType: [{ raterType: "mentor", label: "Mentor → Üye", completed: 0, total: 2 }],
      },
    ],
  },
];

describe("sumCompletionByRaterType", () => {
  it("sums each relation over all people, in RATER_TYPES order", () => {
    expect(sumCompletionByRaterType(GROUPS)).toEqual([
      { raterType: "self", label: "Öz", completed: 1, total: 1 },
      { raterType: "teammate", label: "Akran", completed: 2, total: 4 },
      { raterType: "mentor", label: "Mentor → Üye", completed: 0, total: 2 },
    ]);
  });

  it("returns an empty list without people", () => {
    expect(sumCompletionByRaterType([])).toEqual([]);
  });
});

describe("listPendingPeople", () => {
  it("lists people with open tasks, most open first, then by Turkish name order", () => {
    expect(listPendingPeople(GROUPS)).toEqual([
      { userId: "u3", userName: "Çağla", teamName: "Meşe", remaining: 2, canRemind: false },
      { userId: "u1", userName: "Zeynep", teamName: "Çınar", remaining: 2, canRemind: true },
    ]);
  });

  it("stops at the limit", () => {
    expect(listPendingPeople(GROUPS, 1)).toHaveLength(1);
    expect(listPendingPeople(GROUPS, 0)).toEqual([]);
  });
});

describe("buildCompletionActivity", () => {
  // 18 Dec 2026, 10:00 in Turkey.
  const NOW = new Date("2026-12-18T07:00:00Z");

  it("counts completed tasks per Turkey day for the last seven days", () => {
    const activity = buildCompletionActivity(
      [
        { raterId: "a", raterTeamId: 1, status: "completed", completedAt: "2026-12-18T06:00:00Z" },
        { raterId: "b", raterTeamId: 1, status: "completed", completedAt: "2026-12-17T22:30:00Z" }, // 18 Dec in Turkey
        { raterId: "c", raterTeamId: 1, status: "completed", completedAt: "2026-12-12T09:00:00Z" },
        { raterId: "d", raterTeamId: 1, status: "completed", completedAt: "2026-12-11T09:00:00Z" }, // too old
        { raterId: "e", raterTeamId: 1, status: "draft", completedAt: null },
        { raterId: "f", raterTeamId: 1, status: "completed", completedAt: null },
      ],
      { status: "active", endsAt: "2026-12-21T15:00:00Z" },
      NOW,
    );
    expect(activity.lastSevenDays.map((day) => day.date)).toEqual([
      "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18",
    ]);
    expect(activity.lastSevenDays.map((day) => day.count)).toEqual([1, 0, 0, 0, 0, 0, 2]);
    expect(activity.daysLeft).toBe(3);
  });

  it("has no days left for a closed period or one without an end", () => {
    expect(buildCompletionActivity([], { status: "closed", endsAt: "2026-12-21T15:00:00Z" }, NOW).daysLeft).toBeNull();
    expect(buildCompletionActivity([], { status: "active" }, NOW).daysLeft).toBeNull();
    expect(buildCompletionActivity([], { status: "active", endsAt: "2026-12-10T15:00:00Z" }, NOW).daysLeft).toBe(0);
  });
});
