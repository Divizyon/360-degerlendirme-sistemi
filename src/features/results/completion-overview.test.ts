import { describe, expect, it } from "vitest";

import type { ParticipantTeamGroup } from "./completion";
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
      { userId: "u3", userName: "Çağla", teamName: "Meşe", remaining: 2 },
      { userId: "u1", userName: "Zeynep", teamName: "Çınar", remaining: 2 },
    ]);
  });

  it("stops at the limit", () => {
    expect(listPendingPeople(GROUPS, 1)).toHaveLength(1);
    expect(listPendingPeople(GROUPS, 0)).toEqual([]);
  });
});
