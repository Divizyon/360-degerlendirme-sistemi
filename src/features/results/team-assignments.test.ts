import { describe, expect, it } from "vitest";

import type { ParticipantCompletionItem } from "./completion";
import { SQUAD_ROLES } from "./squad-roles";
import { assignmentPersonRole, filterAssignmentRows, squadRolesIn, toAssignmentRows } from "./team-assignments";

const PEOPLE: ParticipantCompletionItem[] = [
  {
    userId: "u1",
    userName: "Zeynep Kaya",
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
    userName: "Ali Demir",
    completed: 2,
    total: 2,
    lastRemindedAt: null,
    byRaterType: [
      { raterType: "self", label: "Öz", completed: 1, total: 1 },
      { raterType: "teammate", label: "Akran", completed: 1, total: 1 },
    ],
  },
  {
    userId: "m1",
    userName: "İpek Mentor",
    completed: 1,
    total: 4,
    lastRemindedAt: null,
    byRaterType: [{ raterType: "mentor", label: "Mentor → Üye", completed: 1, total: 4 }],
  },
  {
    userId: "p1",
    userName: "Cem Program",
    completed: 0,
    total: 4,
    lastRemindedAt: null,
    byRaterType: [{ raterType: "program_team", label: "Program ekibi → Üye", completed: 0, total: 4 }],
  },
];

const ILKAY: ParticipantCompletionItem = {
  userId: "u3",
  userName: "İlkay Şen",
  completed: 1,
  total: 2,
  lastRemindedAt: null,
  byRaterType: [
    { raterType: "self", label: "Öz", completed: 1, total: 1 },
    { raterType: "member_to_mentor", label: "Üye → Mentor", completed: 0, total: 1 },
  ],
};

const ROWS = toAssignmentRows([...PEOPLE, ILKAY]);

describe("team assignments (Efe rev39, rev40, rev46)", () => {
  it("reads the role from the tasks: self = participant, else mentor or program team", () => {
    expect(PEOPLE.map((person) => [person.userName, assignmentPersonRole(person)])).toEqual([
      ["Zeynep Kaya", "participant"],
      ["Ali Demir", "participant"],
      ["İpek Mentor", "mentor"],
      ["Cem Program", "program_team"],
    ]);
    expect(assignmentPersonRole({ byRaterType: [] })).toBe("participant");
  });

  it("lists only participants: mentor and program team rows are left out (rev40)", () => {
    expect(ROWS.map((row) => row.userName)).toEqual(["Zeynep Kaya", "Ali Demir", "İlkay Şen"]);
  });

  it("counts assigned, completed, remaining and percent", () => {
    expect(ROWS[0]).toMatchObject({ assigned: 3, completed: 1, remaining: 2, percent: 33 });
    expect(toAssignmentRows([{ ...PEOPLE[0]!, total: 0, completed: 0, byRaterType: [] }])[0]?.percent).toBeNull();
  });

  it("filters by status", () => {
    const names = (rows: ReturnType<typeof filterAssignmentRows>) => rows.map((row) => row.userName);
    expect(names(filterAssignmentRows(ROWS, { status: "done" }))).toEqual(["Ali Demir"]);
    expect(names(filterAssignmentRows(ROWS, { status: "pending" }))).toEqual(["Zeynep Kaya", "İlkay Şen"]);
  });

  it("adds the squad role when known and filters by it (rev41)", () => {
    const rows = toAssignmentRows([...PEOPLE, ILKAY], { u1: "tech_lead", u3: "qa", m1: "devops" });
    expect(rows.map((row) => [row.userName, row.squadRole])).toEqual([
      ["Zeynep Kaya", "tech_lead"],
      ["Ali Demir", null],
      ["İlkay Şen", "qa"],
    ]);
    expect(squadRolesIn(rows, SQUAD_ROLES)).toEqual(["tech_lead", "qa"]);
    expect(
      filterAssignmentRows(rows, { status: "all", squadRole: "qa" }).map((row) => row.userName),
    ).toEqual(["İlkay Şen"]);
  });

  it("has no roles and no role filter when the column is missing", () => {
    expect(ROWS.every((row) => row.squadRole === null)).toBe(true);
    expect(squadRolesIn(ROWS, SQUAD_ROLES)).toEqual([]);
  });

  it("always sorts least progress first, ties by name (Efe rev46)", () => {
    const ayse = { ...ROWS[0]!, userId: "u9", userName: "Ayşe Yılmaz" };
    const noTasks = { ...ROWS[0]!, userId: "u8", userName: "Zafer Ak", assigned: 0, completed: 0, remaining: 0, percent: null };
    expect(filterAssignmentRows([...ROWS, ayse, noTasks], { status: "all" }).map((row) => row.userName)).toEqual([
      "Zafer Ak",
      "Ayşe Yılmaz",
      "Zeynep Kaya",
      "İlkay Şen",
      "Ali Demir",
    ]);
  });
});
