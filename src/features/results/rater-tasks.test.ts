import { describe, expect, it } from "vitest";

import { groupRaterTasks, personDetailRelations, type RaterTask } from "./rater-tasks";

const PERSON = {
  userId: "u1",
  byRaterType: [
    { raterType: "self" as const, label: "Öz", completed: 1, total: 1 },
    { raterType: "teammate" as const, label: "Akran", completed: 1, total: 3 },
    { raterType: "member_to_mentor" as const, label: "Üye → Mentor", completed: 0, total: 1 },
  ],
};

const TASKS: RaterTask[] = [
  { rateeId: "u1", rateeName: "Zeynep Kaya", raterType: "self", status: "completed" },
  { rateeId: "u3", rateeName: "Ece Arslan", raterType: "teammate", status: "completed" },
  { rateeId: "u2", rateeName: "Ali Demir", raterType: "teammate", status: "pending" },
  { rateeId: "u4", rateeName: "Can Şahin", raterType: "teammate", status: "draft" },
  { rateeId: "m1", rateeName: "Burak Aydın", raterType: "member_to_mentor", status: "pending" },
];

const OPEN = { status: "active" as const, endsAt: "2027-01-10T20:59:00Z" };
const BEFORE_END = new Date("2026-12-20T10:00:00Z");

describe("person detail relations (Efe rev43)", () => {
  it("lists each relation with counts and percent, in RATER_TYPES order", () => {
    const relations = personDetailRelations(PERSON, TASKS, {}, OPEN, BEFORE_END);
    expect(relations.map((relation) => [relation.label, relation.assigned, relation.completed, relation.remaining, relation.percent])).toEqual([
      ["Öz", 1, 1, 0, 100],
      ["Akran", 3, 1, 2, 33],
      ["Üye → Mentor", 1, 0, 1, 0],
    ]);
  });

  it("lists whom they evaluate (not for Öz): open tasks first, then by name, with the squad role", () => {
    const relations = personDetailRelations(PERSON, TASKS, { u2: "qa", u3: "tech_lead" }, OPEN, BEFORE_END);
    expect(relations[0]?.ratees).toEqual([]);
    expect(relations[1]?.ratees).toEqual([
      { rateeId: "u2", rateeName: "Ali Demir", squadRole: "qa", status: "pending" },
      { rateeId: "u4", rateeName: "Can Şahin", squadRole: null, status: "draft" },
      { rateeId: "u3", rateeName: "Ece Arslan", squadRole: "tech_lead", status: "completed" },
    ]);
    expect(relations[2]?.ratees.map((ratee) => ratee.rateeName)).toEqual(["Burak Aydın"]);
  });

  it("shows open tasks as overdue once the period end has passed", () => {
    const relations = personDetailRelations(PERSON, TASKS, {}, OPEN, new Date("2027-01-11T00:00:00Z"));
    expect(relations[1]?.ratees.map((ratee) => ratee.status)).toEqual(["not_completed", "not_completed", "completed"]);
  });

  it("still gives the counts when the tasks could not be read", () => {
    const relations = personDetailRelations(PERSON, [], {}, OPEN, BEFORE_END);
    expect(relations.map((relation) => relation.assigned)).toEqual([1, 3, 1]);
    expect(relations.every((relation) => relation.ratees.length === 0)).toBe(true);
  });

  it("groups task rows by rater and skips rows without a rater or with an unknown relation", () => {
    expect(
      groupRaterTasks(
        [
          { raterId: "u1", rateeId: "u2", raterType: "teammate", status: "pending" },
          { raterId: null, rateeId: "u2", raterType: "teammate", status: "pending" },
          { raterId: "u1", rateeId: "u9", raterType: "unknown", status: "pending" },
          { raterId: "u1", rateeId: "u7", raterType: "teammate", status: "completed" },
        ],
        { u2: "Ali Demir" },
      ),
    ).toEqual({
      u1: [
        { rateeId: "u2", rateeName: "Ali Demir", raterType: "teammate", status: "pending" },
        { rateeId: "u7", rateeName: "Bilinmeyen kişi", raterType: "teammate", status: "completed" },
      ],
    });
  });
});
