import { describe, expect, it } from "vitest";

import type { ParticipantCompletionItem } from "./completion";
import { assignmentPersonRole, filterAssignmentRows, toAssignmentRows } from "./team-assignments";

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

const ROWS = toAssignmentRows(PEOPLE);

describe("team assignments (Efe rev39)", () => {
  it("reads the role from the tasks: self = participant, else mentor or program team", () => {
    expect(ROWS.map((row) => [row.userName, row.role])).toEqual([
      ["Zeynep Kaya", "participant"],
      ["Ali Demir", "participant"],
      ["İpek Mentor", "mentor"],
      ["Cem Program", "program_team"],
    ]);
    expect(assignmentPersonRole({ byRaterType: [] })).toBe("participant");
  });

  it("counts assigned, completed, remaining, percent and the per-relation breakdown", () => {
    expect(ROWS[0]).toMatchObject({ assigned: 3, completed: 1, remaining: 2, percent: 33, breakdown: "Öz 1/1 · Akran 0/2" });
    expect(toAssignmentRows([{ ...PEOPLE[0]!, total: 0, completed: 0, byRaterType: [] }])[0]?.percent).toBeNull();
  });

  it("filters by status and by name (Turkish case)", () => {
    const names = (rows: ReturnType<typeof filterAssignmentRows>) => rows.map((row) => row.userName);
    expect(names(filterAssignmentRows(ROWS, { query: "", status: "done", sort: "name" }))).toEqual(["Ali Demir"]);
    expect(names(filterAssignmentRows(ROWS, { query: "", status: "pending", sort: "name" }))).toEqual([
      "Cem Program",
      "İpek Mentor",
      "Zeynep Kaya",
    ]);
    expect(names(filterAssignmentRows(ROWS, { query: " ipek ", status: "all", sort: "name" }))).toEqual(["İpek Mentor"]);
  });

  it("sorts by progress either way, ties by name", () => {
    const names = (sort: "progress-asc" | "progress-desc") =>
      filterAssignmentRows(ROWS, { query: "", status: "all", sort }).map((row) => row.userName);
    expect(names("progress-asc")).toEqual(["Cem Program", "İpek Mentor", "Zeynep Kaya", "Ali Demir"]);
    expect(names("progress-desc")).toEqual(["Ali Demir", "Zeynep Kaya", "İpek Mentor", "Cem Program"]);
  });
});
