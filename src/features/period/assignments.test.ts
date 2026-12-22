import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  buildAssignments,
  toInsertAssignmentRows,
  type Assignment,
  type AssignmentMember,
  type AssignmentRelation,
  type TeamMentors,
} from "./assignments";
import { assignmentSettingsSchema } from "./schemas";

const PERIOD_ID = "period-1";

// Sample data only: ids like "a-01", "a-02"… in team "team-a".
function team(teamId: string, size: number, prefix = teamId): AssignmentMember[] {
  return Array.from({ length: size }, (_, i) => ({
    id: `${prefix}-${String(i + 1).padStart(2, "0")}`,
    teamId,
  }));
}

function byRelation(list: Assignment[], relation: AssignmentRelation) {
  return list.filter((a) => a.relation === relation);
}

function countBy(list: Assignment[], key: "evaluatorId" | "evaluateeId") {
  const counts = new Map<string, number>();
  for (const a of list) counts.set(a[key], (counts.get(a[key]) ?? 0) + 1);
  return counts;
}

function pairs(list: Assignment[]) {
  return list.map((a) => `${a.evaluatorId}>${a.evaluateeId}`).sort();
}

describe("buildAssignments", () => {
  describe("AC1: relations are open by default and can be closed", () => {
    it("produces all four relations when settings are omitted", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: team("a", 3),
        teamMentors: { a: ["mentor-a"] },
      });

      const relations = new Set(result.map((a) => a.relation));
      expect(relations).toEqual(
        new Set(["self", "peer", "mentor_to_member", "member_to_mentor"]),
      );
    });

    it("produces no directorate relations when programTeamIds is omitted or empty", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: [...team("a", 5), ...team("b", 9)],
        teamMentors: { a: ["mentor-a"], b: ["mentor-b"] },
      });

      expect(
        result.filter(
          (a) =>
            a.relation === "directorate_to_member" ||
            a.relation === "member_to_directorate",
        ),
      ).toEqual([]);
    });

    it("produces bidirectional directorate relations for every programTeamId x member", () => {
      const members = team("a", 3);
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members,
        teamMentors: { a: ["mentor-a"] },
        programTeamIds: ["pt-02", "pt-01", "pt-02"],
      });

      expect(pairs(byRelation(result, "directorate_to_member"))).toEqual([
        "pt-01>a-01",
        "pt-01>a-02",
        "pt-01>a-03",
        "pt-02>a-01",
        "pt-02>a-02",
        "pt-02>a-03",
      ]);
      expect(pairs(byRelation(result, "member_to_directorate"))).toEqual([
        "a-01>pt-01",
        "a-01>pt-02",
        "a-02>pt-01",
        "a-02>pt-02",
        "a-03>pt-01",
        "a-03>pt-02",
      ]);
    });

    it("skips self-assignment when a program team user id is also in members", () => {
      const members = team("a", 3);
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members,
        teamMentors: {},
        programTeamIds: ["a-01"],
      });

      const dir = result.filter(
        (a) =>
          a.relation === "directorate_to_member" ||
          a.relation === "member_to_directorate",
      );
      expect(dir.some((a) => a.evaluatorId === a.evaluateeId)).toBe(false);
      expect(dir).toHaveLength(4);
    });

    it.each([
      ["self", { self: false }],
      ["peer", { peer: false }],
      ["mentor_to_member", { mentorToMember: false }],
      ["member_to_mentor", { memberToMentor: false }],
      ["directorate_to_member", { directorateToMember: false }],
      ["member_to_directorate", { memberToDirectorate: false }],
    ] as const)("produces no %s task when that relation is closed", (relation, settings) => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: team("a", 6),
        teamMentors: { a: ["mentor-a"] },
        programTeamIds: ["pt-01"],
        settings,
      });

      expect(byRelation(result, relation)).toHaveLength(0);
      // Other relations are still produced.
      expect(result.length).toBeGreaterThan(0);
    });

    it("produces nothing when every relation is closed", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: team("a", 6),
        teamMentors: { a: ["mentor-a"] },
        programTeamIds: ["pt-01"],
        settings: {
          self: false,
          peer: false,
          mentorToMember: false,
          memberToMentor: false,
          directorateToMember: false,
          memberToDirectorate: false,
        },
      });

      expect(result).toEqual([]);
    });
  });

  describe("AC2: self evaluation", () => {
    it("has every member evaluate themself exactly once", () => {
      const members = [...team("a", 5), ...team("b", 9)];
      const result = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members, teamMentors: {} }),
        "self",
      );

      expect(result).toHaveLength(members.length);
      for (const { id } of members) {
        expect(result).toContainEqual({
          periodId: PERIOD_ID,
          evaluatorId: id,
          evaluateeId: id,
          relation: "self",
        });
      }
    });
  });

  describe("AC3: peer evaluation", () => {
    it("5-person team: everyone evaluates everyone else", () => {
      const members = team("a", 5);
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members, teamMentors: {} }),
        "peer",
      );

      expect(peers).toHaveLength(5 * 4);
      for (const evaluator of members) {
        for (const evaluatee of members) {
          if (evaluator.id === evaluatee.id) continue;
          expect(pairs(peers)).toContain(`${evaluator.id}>${evaluatee.id}`);
        }
      }
    });

    it("team smaller than 5: everyone evaluates everyone else", () => {
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members: team("a", 3), teamMentors: {} }),
        "peer",
      );

      expect(peers).toHaveLength(3 * 2);
    });

    it("9-person team: everyone gives 4 and receives 4", () => {
      const members = team("a", 9);
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members, teamMentors: {} }),
        "peer",
      );

      expect(peers).toHaveLength(9 * 4);
      const given = countBy(peers, "evaluatorId");
      const received = countBy(peers, "evaluateeId");
      for (const { id } of members) {
        expect(given.get(id)).toBe(4);
        expect(received.get(id)).toBe(4);
      }
    });

    it("6-person team (first size above the limit): everyone gives 4 and receives 4", () => {
      const members = team("a", 6);
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members, teamMentors: {} }),
        "peer",
      );

      expect(peers).toHaveLength(6 * 4);
      for (const { id } of members) {
        expect(countBy(peers, "evaluatorId").get(id)).toBe(4);
        expect(countBy(peers, "evaluateeId").get(id)).toBe(4);
      }
    });

    it("large team: distribution is cyclic over members sorted by id", () => {
      // Given out of order on purpose; result must follow id order.
      const members = team("a", 9).reverse();
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members, teamMentors: {} }),
        "peer",
      );

      const firstGives = peers
        .filter((a) => a.evaluatorId === "a-01")
        .map((a) => a.evaluateeId);
      expect(firstGives).toEqual(["a-02", "a-03", "a-04", "a-05"]);

      const lastGives = peers
        .filter((a) => a.evaluatorId === "a-09")
        .map((a) => a.evaluateeId);
      expect(lastGives).toEqual(["a-01", "a-02", "a-03", "a-04"]);
    });

    it("nobody evaluates themself as a peer", () => {
      const members = [...team("a", 2), ...team("b", 5), ...team("c", 9)];
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members, teamMentors: {} }),
        "peer",
      );

      expect(peers.some((a) => a.evaluatorId === a.evaluateeId)).toBe(false);
    });

    it("peers are only assigned within the same team", () => {
      const members = [...team("a", 5), ...team("b", 9)];
      const teamOf = new Map(members.map((m) => [m.id, m.teamId]));
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members, teamMentors: {} }),
        "peer",
      );

      for (const a of peers) {
        expect(teamOf.get(a.evaluatorId)).toBe(teamOf.get(a.evaluateeId));
      }
    });

    it("1-person team: no peer task", () => {
      const peers = byRelation(
        buildAssignments({ periodId: PERIOD_ID, members: team("a", 1), teamMentors: {} }),
        "peer",
      );

      expect(peers).toEqual([]);
    });
  });

  describe("AC4: peer count can be changed per period", () => {
    it("peerCount 3 in a 9-person team: everyone gives 3 and receives 3", () => {
      const members = team("a", 9);
      const peers = byRelation(
        buildAssignments({
          periodId: PERIOD_ID,
          members,
          teamMentors: {},
          settings: { peerCount: 3 },
        }),
        "peer",
      );

      expect(peers).toHaveLength(9 * 3);
      for (const { id } of members) {
        expect(countBy(peers, "evaluatorId").get(id)).toBe(3);
        expect(countBy(peers, "evaluateeId").get(id)).toBe(3);
      }
    });

    it("peerCount 8 in a 9-person team: everyone evaluates everyone else", () => {
      const peers = byRelation(
        buildAssignments({
          periodId: PERIOD_ID,
          members: team("a", 9),
          teamMentors: {},
          settings: { peerCount: 8 },
        }),
        "peer",
      );

      expect(peers).toHaveLength(9 * 8);
    });

    it("peerCount 3 in a 5-person team: everyone still evaluates everyone else", () => {
      const members = team("a", 5);
      const peers = byRelation(
        buildAssignments({
          periodId: PERIOD_ID,
          members,
          teamMentors: {},
          settings: { peerCount: 3 },
        }),
        "peer",
      );

      expect(peers).toHaveLength(5 * 4);
      for (const { id } of members) {
        expect(countBy(peers, "evaluatorId").get(id)).toBe(4);
        expect(countBy(peers, "evaluateeId").get(id)).toBe(4);
      }
    });

    it("peerCount 3 in a 3-person team: everyone still evaluates everyone else", () => {
      const peers = byRelation(
        buildAssignments({
          periodId: PERIOD_ID,
          members: team("a", 3),
          teamMentors: {},
          settings: { peerCount: 3 },
        }),
        "peer",
      );

      expect(peers).toHaveLength(3 * 2);
    });

    it("peerCount 3 in a 6-person team: cyclic, everyone gives 3 and receives 3", () => {
      const members = team("a", 6);
      const peers = byRelation(
        buildAssignments({
          periodId: PERIOD_ID,
          members,
          teamMentors: {},
          settings: { peerCount: 3 },
        }),
        "peer",
      );

      expect(peers).toHaveLength(6 * 3);
      for (const { id } of members) {
        expect(countBy(peers, "evaluatorId").get(id)).toBe(3);
        expect(countBy(peers, "evaluateeId").get(id)).toBe(3);
      }
    });

    it.each([5, 12])(
      "peerCount %s in a 6-person team (>= team size - 1): everyone evaluates everyone else",
      (peerCount) => {
        const peers = byRelation(
          buildAssignments({
            periodId: PERIOD_ID,
            members: team("a", 6),
            teamMentors: {},
            settings: { peerCount },
          }),
          "peer",
        );

        expect(peers).toHaveLength(6 * 5);
      },
    );

    it("defaults peerCount to 4", () => {
      expect(assignmentSettingsSchema.parse({}).peerCount).toBe(4);
    });

    // Efe (21 Ara) "sınır koymayalım": 1 and 2 are valid (database limit 1..20).
    it("accepts peerCount 1 and 2", () => {
      expect(assignmentSettingsSchema.parse({ peerCount: 1 }).peerCount).toBe(1);
      expect(assignmentSettingsSchema.parse({ peerCount: 2 }).peerCount).toBe(2);
    });

    it.each([
      [0, "Akran sayısı en az 1 olmalıdır."],
      [-2, "Akran sayısı en az 1 olmalıdır."],
      [21, "Akran sayısı en fazla 20 olabilir."],
      [3.5, "Akran sayısı tam sayı olmalıdır."],
    ])("rejects peerCount %s with a Turkish message", (peerCount, message) => {
      const parsed = assignmentSettingsSchema.safeParse({ peerCount });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.flatten().fieldErrors.peerCount).toEqual([message]);
      }
    });

    it("buildAssignments throws on invalid settings", () => {
      expect(() =>
        buildAssignments({
          periodId: PERIOD_ID,
          members: team("a", 5),
          teamMentors: {},
          settings: { peerCount: 0 },
        }),
      ).toThrow(ZodError);
    });
  });

  describe("AC5: mentor relations", () => {
    it("team mentor evaluates every member and every member evaluates the mentor", () => {
      const members = team("a", 6);
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members,
        teamMentors: { a: ["mentor-a"] },
      });

      const mentorToMember = byRelation(result, "mentor_to_member");
      const memberToMentor = byRelation(result, "member_to_mentor");
      expect(pairs(mentorToMember)).toEqual(
        members.map((m) => `mentor-a>${m.id}`).sort(),
      );
      expect(pairs(memberToMentor)).toEqual(
        members.map((m) => `${m.id}>mentor-a`).sort(),
      );
    });

    it("each team uses its own mentor", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: [...team("a", 2), ...team("b", 2)],
        teamMentors: { a: ["mentor-a"], b: ["mentor-b"] },
      });

      expect(pairs(byRelation(result, "mentor_to_member"))).toEqual([
        "mentor-a>a-01",
        "mentor-a>a-02",
        "mentor-b>b-01",
        "mentor-b>b-02",
      ]);
    });

    it("team without a mentor gets no mentor tasks, other relations still produced", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: [...team("a", 3), ...team("b", 3)],
        teamMentors: { a: ["mentor-a"], b: [] },
      });

      const mentorTasks = result.filter(
        (a) => a.relation === "mentor_to_member" || a.relation === "member_to_mentor",
      );
      expect(mentorTasks.every((a) => !a.evaluatorId.startsWith("b-"))).toBe(true);
      expect(mentorTasks.every((a) => !a.evaluateeId.startsWith("b-"))).toBe(true);
      expect(mentorTasks).toHaveLength(3 * 2);

      expect(byRelation(result, "self").filter((a) => a.evaluatorId.startsWith("b-")))
        .toHaveLength(3);
      expect(byRelation(result, "peer").filter((a) => a.evaluatorId.startsWith("b-")))
        .toHaveLength(3 * 2);
    });

    it("team missing from the mentor map is treated as having no mentor", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: team("a", 3),
        teamMentors: {},
      });

      expect(byRelation(result, "mentor_to_member")).toEqual([]);
      expect(byRelation(result, "member_to_mentor")).toEqual([]);
    });
  });

  describe("AC6: each task has period, evaluator, evaluatee, relation; no duplicates", () => {
    it("every task carries the period id and all fields", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: team("a", 9),
        teamMentors: { a: ["mentor-a"] },
      });

      for (const a of result) {
        expect(Object.keys(a).sort()).toEqual(
          ["evaluateeId", "evaluatorId", "periodId", "relation"],
        );
        expect(a.periodId).toBe(PERIOD_ID);
      }
    });

    it("never produces the same (evaluator, evaluatee, relation) twice", () => {
      const result = buildAssignments({
        periodId: PERIOD_ID,
        members: [...team("a", 2), ...team("b", 5), ...team("c", 9), ...team("d", 12)],
        teamMentors: { a: ["mentor-a"], b: ["mentor-b"], c: ["mentor-c"], d: ["mentor-d"] },
      });

      const keys = result.map((a) => `${a.evaluatorId}|${a.evaluateeId}|${a.relation}`);
      expect(new Set(keys).size).toBe(keys.length);
    });

    it("throws a descriptive error when a member is listed twice", () => {
      const members = team("a", 9);
      expect(() =>
        buildAssignments({
          periodId: PERIOD_ID,
          members: [...members, members[3]],
          teamMentors: { a: ["mentor-a"] },
        }),
      ).toThrow("Üye listesinde aynı kişi birden fazla kez geçiyor (id: a-04)");
    });

    it("throws when the same member appears in two teams", () => {
      expect(() =>
        buildAssignments({
          periodId: PERIOD_ID,
          members: [
            { id: "x-01", teamId: "a" },
            { id: "x-01", teamId: "b" },
          ],
          teamMentors: {},
        }),
      ).toThrow("(id: x-01)");
    });

    it("same input gives the same output (deterministic)", () => {
      const input = {
        periodId: PERIOD_ID,
        members: [...team("a", 9), ...team("b", 4)],
        teamMentors: { a: ["mentor-a"] },
      };

      expect(buildAssignments(input)).toEqual(buildAssignments(input));
    });

    it("toInsertAssignmentRows maps all 6 relations including program team directions", () => {
      const generated = buildAssignments({
        periodId: PERIOD_ID,
        members: team("a", 2),
        teamMentors: { a: ["mentor-a"] },
        programTeamIds: ["pt-01"],
      });

      const rows = toInsertAssignmentRows(generated, 42);
      const types = new Set(rows.map((r) => r.rater_type));
      expect(types).toEqual(
        new Set([
          "self",
          "teammate",
          "mentor",
          "member_to_mentor",
          "program_team",
          "member_to_program_team",
        ]),
      );
      expect(rows.every((r) => r.rater_team_id === 42 && r.ratee_team_id === 42)).toBe(true);
    });
  });
});

describe("buildAssignments with several mentors (US 6.2.1)", () => {
  const mentorTasks = (list: Assignment[]) =>
    list.filter((a) => a.relation === "mentor_to_member" || a.relation === "member_to_mentor");

  it("2 mentors × 6 members: every mentor gets both directions with every member", () => {
    const result = buildAssignments({
      periodId: PERIOD_ID,
      members: team("a", 6),
      teamMentors: { a: ["mentor-2", "mentor-1"] },
    });

    expect(byRelation(result, "mentor_to_member")).toHaveLength(12);
    expect(byRelation(result, "member_to_mentor")).toHaveLength(12);
    for (const mentorId of ["mentor-1", "mentor-2"]) {
      expect(result.filter((a) => a.relation === "mentor_to_member" && a.evaluatorId === mentorId)).toHaveLength(6);
      expect(result.filter((a) => a.relation === "member_to_mentor" && a.evaluateeId === mentorId)).toHaveLength(6);
    }
    // Mentors in id order: mentor-1's tasks come first.
    expect(mentorTasks(result)[0]).toMatchObject({ evaluatorId: "mentor-1", relation: "mentor_to_member" });
    expect(mentorTasks(result).at(-1)).toMatchObject({ evaluateeId: "mentor-2", relation: "member_to_mentor" });

    const keys = result.map((a) => `${a.evaluatorId}|${a.evaluateeId}|${a.relation}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("a mentor listed twice produces no duplicate", () => {
    const result = buildAssignments({
      periodId: PERIOD_ID,
      members: team("a", 3),
      teamMentors: { a: ["mentor-1", "mentor-1"] },
    });

    expect(mentorTasks(result)).toHaveLength(3 * 2);
  });

  it("a team with no mentor (missing or empty list) gets no mentor tasks", () => {
    const cases: TeamMentors[] = [{}, { a: [] }];
    for (const teamMentors of cases) {
      const result = buildAssignments({ periodId: PERIOD_ID, members: team("a", 4), teamMentors });
      expect(mentorTasks(result)).toEqual([]);
      expect(byRelation(result, "self")).toHaveLength(4);
    }
  });

  it("one mentor: the same assignments, in the same order, as before", () => {
    const result = buildAssignments({
      periodId: PERIOD_ID,
      members: team("a", 2),
      teamMentors: { a: ["mentor-a"] },
    });

    expect(mentorTasks(result).map((a) => [a.evaluatorId, a.evaluateeId, a.relation])).toEqual([
      ["mentor-a", "a-01", "mentor_to_member"],
      ["a-01", "mentor-a", "member_to_mentor"],
      ["mentor-a", "a-02", "mentor_to_member"],
      ["a-02", "mentor-a", "member_to_mentor"],
    ]);
  });
});
