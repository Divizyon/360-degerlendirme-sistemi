import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import type { InsertAssignmentRow } from "./assignments";
import {
  generatePeriodAssignments,
  type GenerateAssignmentsDeps,
  type PeriodForAssignmentGeneration,
  type SquadMemberRow,
} from "./generate-assignments";
import { ASSIGNMENT_MESSAGES } from "./period-messages";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";

function createPeriod(
  overrides: Partial<PeriodForAssignmentGeneration> = {},
): PeriodForAssignmentGeneration {
  return {
    id: PERIOD_ID,
    source: "system",
    status: "draft",
    teamId: 42,
    peerCount: 4,
    assignmentRaterTypes: ["self", "teammate", "mentor", "member_to_mentor"],
    ...overrides,
  };
}

function createMembers(count: number, mentorId?: string): SquadMemberRow[] {
  const rows: SquadMemberRow[] = Array.from({ length: count }, (_, index) => ({
    userId: `member-${String(index + 1).padStart(2, "0")}`,
    memberRole: "uye",
    leftOn: null,
  }));
  if (mentorId) {
    rows.push({ userId: mentorId, memberRole: "mentor", leftOn: null });
  }
  return rows;
}

function createDeps(
  overrides: Partial<GenerateAssignmentsDeps> = {},
): GenerateAssignmentsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin-1" })),
    getPeriod: vi.fn(async () => createPeriod()),
    listSquadMembers: vi.fn(async () => createMembers(3, "mentor-01")),
    listProgramTeamUserIds: vi.fn(async () => []),
    insertAssignments: vi.fn(async (_periodId, rows) => rows.length),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("generatePeriodAssignments", () => {
  it("rejects unauthorized users before reading period or squad data", async () => {
    const deps = createDeps({
      authorize: vi.fn(async () => ({
        ok: false as const,
        message: AUTH_MESSAGES.forbidden,
      })),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.getPeriod).not.toHaveBeenCalled();
    expect(deps.insertAssignments).not.toHaveBeenCalled();
  });

  it("rejects invalid period id and missing period", async () => {
    const deps = createDeps({ getPeriod: vi.fn(async () => null) });

    expect(await generatePeriodAssignments("not-a-uuid", deps)).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.periodNotFound,
    });
    expect(await generatePeriodAssignments(PERIOD_ID, deps)).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.periodNotFound,
    });
  });

  it.each(["active", "closed"] as const)(
    "rejects non-draft period (%s)",
    async (status) => {
      const deps = createDeps({
        getPeriod: vi.fn(async () => createPeriod({ status })),
      });

      const result = await generatePeriodAssignments(PERIOD_ID, deps);

      expect(result).toEqual({
        ok: false,
        message: ASSIGNMENT_MESSAGES.onlyDraftAllowed,
      });
      expect(deps.insertAssignments).not.toHaveBeenCalled();
    },
  );

  it("rejects an import period: its assignments come from the import (US 2.2.1)", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () => createPeriod({ source: "peer_import", teamId: null })),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: ASSIGNMENT_MESSAGES.importPeriod });
    expect(deps.listSquadMembers).not.toHaveBeenCalled();
    expect(deps.insertAssignments).not.toHaveBeenCalled();
  });

  it("rejects period with no linked team (team_id is null)", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () => createPeriod({ teamId: null })),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.missingTeam,
    });
    expect(deps.listSquadMembers).not.toHaveBeenCalled();
  });

  it("rejects when the team has no active uye members", async () => {
    const deps = createDeps({
      listSquadMembers: vi.fn(async () => [
        { userId: "left-1", memberRole: "uye", leftOn: "2026-11-01" },
        { userId: "mentor-01", memberRole: "mentor", leftOn: null },
      ]),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.noTeamMembers,
    });
    expect(deps.insertAssignments).not.toHaveBeenCalled();
  });

  it("maps all 4 relations to database rater_types and sets team ids", async () => {
    let capturedRows: readonly InsertAssignmentRow[] = [];
    const deps = createDeps({
      listSquadMembers: vi.fn(async () => createMembers(3, "mentor-01")),
      insertAssignments: vi.fn(async (_periodId, rows) => {
        capturedRows = rows;
        return rows.length;
      }),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    // 3 self + 6 teammate (3*2) + 3 mentor + 3 member_to_mentor = 15
    expect(result).toEqual({ ok: true, data: { created: 15 } });
    expect(deps.insertAssignments).toHaveBeenCalledTimes(1);

    const byType = (type: InsertAssignmentRow["rater_type"]) =>
      capturedRows.filter((row) => row.rater_type === type);

    expect(byType("self")).toHaveLength(3);
    expect(byType("teammate")).toHaveLength(6);
    expect(byType("mentor")).toHaveLength(3);
    expect(byType("member_to_mentor")).toHaveLength(3);

    for (const row of capturedRows) {
      expect(row.rater_team_id).toBe(42);
      expect(row.ratee_team_id).toBe(42);
    }

    // No duplicate (rater_id, ratee_id, rater_type) triples.
    const keys = capturedRows.map(
      (row) => `${row.rater_id}|${row.ratee_id}|${row.rater_type}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("generates program_team and member_to_program_team assignments when open in assignment_rater_types", async () => {
    let capturedRows: readonly InsertAssignmentRow[] = [];
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({
          assignmentRaterTypes: [
            "self",
            "program_team",
            "member_to_program_team",
          ],
        }),
      ),
      listSquadMembers: vi.fn(async () => createMembers(3, "mentor-01")),
      listProgramTeamUserIds: vi.fn(async () => ["pt-01", "pt-02"]),
      insertAssignments: vi.fn(async (_periodId, rows) => {
        capturedRows = rows;
        return rows.length;
      }),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    // 3 self + (2 * 3) program_team + (3 * 2) member_to_program_team = 15
    expect(result).toEqual({ ok: true, data: { created: 15 } });
    expect(
      capturedRows.filter((row) => row.rater_type === "program_team"),
    ).toHaveLength(6);
    expect(
      capturedRows.filter((row) => row.rater_type === "member_to_program_team"),
    ).toHaveLength(6);
    expect(
      capturedRows.filter((row) => row.rater_type === "self"),
    ).toHaveLength(3);
  });

  it("does not query program team users when both program_team directions are closed", async () => {
    const listProgramTeamUserIds = vi.fn(async () => ["pt-01"]);
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({
          assignmentRaterTypes: ["self"],
        }),
      ),
      listSquadMembers: vi.fn(async () => createMembers(3)),
      listProgramTeamUserIds,
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({ ok: true, data: { created: 3 } });
    expect(listProgramTeamUserIds).not.toHaveBeenCalled();
  });

  it("returns ok with warning when program_team is open but no active program_ekibi users exist", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({
          assignmentRaterTypes: ["self", "program_team", "member_to_program_team"],
        }),
      ),
      listSquadMembers: vi.fn(async () => createMembers(3)),
      listProgramTeamUserIds: vi.fn(async () => []),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: {
        created: 3,
        warning: ASSIGNMENT_MESSAGES.noProgramTeamUsers,
      },
    });
  });

  it("returns created: 0 with warning when only program_team is open and no active program_ekibi users exist", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({
          assignmentRaterTypes: ["program_team", "member_to_program_team"],
        }),
      ),
      listSquadMembers: vi.fn(async () => createMembers(3)),
      listProgramTeamUserIds: vi.fn(async () => []),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: {
        created: 0,
        warning: ASSIGNMENT_MESSAGES.noProgramTeamUsers,
      },
    });
    expect(deps.insertAssignments).not.toHaveBeenCalled();
  });


  it("assigns every active mentor of the team (US 6.2.1)", async () => {
    let capturedRows: readonly InsertAssignmentRow[] = [];
    const deps = createDeps({
      listSquadMembers: vi.fn(async () => [
        ...createMembers(3, "mentor-02"),
        { userId: "mentor-01", memberRole: "mentor", leftOn: null },
        { userId: "mentor-left", memberRole: "mentor", leftOn: "2026-11-01" },
      ]),
      insertAssignments: vi.fn(async (_periodId, rows) => {
        capturedRows = rows;
        return rows.length;
      }),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    // 3 self + 6 teammate + 2×3 mentor + 2×3 member_to_mentor = 21; the mentor who left gets nothing.
    expect(result).toEqual({ ok: true, data: { created: 21 } });
    const mentorRows = capturedRows.filter((row) => row.rater_type === "mentor");
    const toMentorRows = capturedRows.filter((row) => row.rater_type === "member_to_mentor");
    expect(mentorRows).toHaveLength(6);
    expect(toMentorRows).toHaveLength(6);
    expect(new Set(mentorRows.map((row) => row.rater_id))).toEqual(new Set(["mentor-01", "mentor-02"]));
    expect(new Set(toMentorRows.map((row) => row.ratee_id))).toEqual(new Set(["mentor-01", "mentor-02"]));
    expect(capturedRows.some((row) => row.rater_id === "mentor-left" || row.ratee_id === "mentor-left")).toBe(false);
    expect(capturedRows.every((row) => row.rater_team_id === 42 && row.ratee_team_id === 42)).toBe(true);

    const keys = capturedRows.map((row) => `${row.rater_id}|${row.ratee_id}|${row.rater_type}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("still produces self and teammate assignments when team has no mentor", async () => {
    let capturedRows: readonly InsertAssignmentRow[] = [];
    const deps = createDeps({
      listSquadMembers: vi.fn(async () => createMembers(3)),
      insertAssignments: vi.fn(async (_periodId, rows) => {
        capturedRows = rows;
        return rows.length;
      }),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    // 3 self + 6 teammate, 0 mentor tasks
    expect(result).toEqual({ ok: true, data: { created: 9 } });
    expect(
      capturedRows.filter(
        (row) =>
          row.rater_type === "mentor" || row.rater_type === "member_to_mentor",
      ),
    ).toHaveLength(0);
  });

  it("uses peer_count from the period for large teams", async () => {
    let capturedRows: readonly InsertAssignmentRow[] = [];
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({
          peerCount: 3,
          assignmentRaterTypes: ["teammate"],
        }),
      ),
      listSquadMembers: vi.fn(async () => createMembers(6)),
      insertAssignments: vi.fn(async (_periodId, rows) => {
        capturedRows = rows;
        return rows.length;
      }),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({ ok: true, data: { created: 18 } });
    expect(capturedRows.every((row) => row.rater_type === "teammate")).toBe(
      true,
    );
  });

  it("returns an explicit Turkish message when peer is open and legacy peer_count < 3", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({
          peerCount: 2,
          assignmentRaterTypes: ["self", "teammate"],
        }),
      ),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.peerCountTooLow,
    });
    expect(deps.listSquadMembers).not.toHaveBeenCalled();
    expect(deps.insertAssignments).not.toHaveBeenCalled();
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("ignores legacy peer_count < 3 when peer relation is closed", async () => {
    let capturedRows: readonly InsertAssignmentRow[] = [];
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({
          peerCount: 1,
          assignmentRaterTypes: ["self"],
        }),
      ),
      listSquadMembers: vi.fn(async () => createMembers(3)),
      insertAssignments: vi.fn(async (_periodId, rows) => {
        capturedRows = rows;
        return rows.length;
      }),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({ ok: true, data: { created: 3 } });
    expect(capturedRows.every((row) => row.rater_type === "self")).toBe(true);
  });

  it("returns the inserted count from RPC when duplicates are skipped", async () => {
    const deps = createDeps({
      insertAssignments: vi.fn(async () => 0),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({ ok: true, data: { created: 0 } });
  });

  describe("re-creating removed assignments (draft period)", () => {
    // Fake of deg360.insert_assignments: the unique index only counts active rows
    // (`removed_at is null`), so a removed row does not block a new insert.
    function createFakeAssignmentTable() {
      const active = new Set<string>();
      const key = (row: InsertAssignmentRow) =>
        `${row.rater_id}|${row.ratee_id}|${row.rater_type}`;
      const insertAssignments = vi.fn(
        async (_periodId: string, rows: readonly InsertAssignmentRow[]) => {
          let inserted = 0;
          for (const row of rows) {
            if (active.has(key(row))) continue;
            active.add(key(row));
            inserted++;
          }
          return inserted;
        },
      );
      return { active, key, insertAssignments };
    }

    it("re-creates only the removed assignments and keeps the rest", async () => {
      // 7 members: peer pairs come from the id-sorted ring, not all-to-all.
      const table = createFakeAssignmentTable();
      const deps = createDeps({
        listSquadMembers: vi.fn(async () => createMembers(7, "mentor-01")),
        insertAssignments: table.insertAssignments,
      });

      const first = await generatePeriodAssignments(PERIOD_ID, deps);
      expect(first.ok).toBe(true);
      const firstRows = table.insertAssignments.mock.calls[0][1];
      const total = firstRows.length;
      expect(first).toEqual({ ok: true, data: { created: total } });

      // Program team removes one peer and one mentor assignment.
      const removedPeer = firstRows.find((row) => row.rater_type === "teammate")!;
      const removedMentor = firstRows.find((row) => row.rater_type === "mentor")!;
      table.active.delete(table.key(removedPeer));
      table.active.delete(table.key(removedMentor));

      const second = await generatePeriodAssignments(PERIOD_ID, deps);

      expect(second).toEqual({ ok: true, data: { created: 2 } });
      // Same input gives the same rows (deterministic peer choice), so nothing new appears.
      const secondRows = table.insertAssignments.mock.calls[1][1];
      expect(secondRows).toEqual(firstRows);
      expect(table.active.size).toBe(total);
      expect(table.active.has(table.key(removedPeer))).toBe(true);
      expect(table.active.has(table.key(removedMentor))).toBe(true);
    });

    it("re-created assignments follow the current team, not the old one", async () => {
      const table = createFakeAssignmentTable();
      let squad = createMembers(3, "mentor-01");
      const deps = createDeps({
        listSquadMembers: vi.fn(async () => squad),
        insertAssignments: table.insertAssignments,
      });

      await generatePeriodAssignments(PERIOD_ID, deps);
      const firstRows = table.insertAssignments.mock.calls[0][1];

      // member-03's self assignment is removed, then member-03 leaves the team.
      const removedSelf = firstRows.find(
        (row) => row.rater_type === "self" && row.rater_id === "member-03",
      )!;
      table.active.delete(table.key(removedSelf));
      squad = squad.map((row) =>
        row.userId === "member-03" ? { ...row, leftOn: "2026-12-14" } : row,
      );

      const second = await generatePeriodAssignments(PERIOD_ID, deps);

      expect(second).toEqual({ ok: true, data: { created: 0 } });
      const secondRows = table.insertAssignments.mock.calls[1][1];
      expect(
        secondRows.some((row) => row.rater_id === "member-03" || row.ratee_id === "member-03"),
      ).toBe(false);
      expect(table.active.has(table.key(removedSelf))).toBe(false);
    });

    it("does not re-create anything once the period is no longer draft", async () => {
      const deps = createDeps({
        getPeriod: vi.fn(async () => createPeriod({ status: "active" })),
      });

      const result = await generatePeriodAssignments(PERIOD_ID, deps);

      expect(result).toEqual({ ok: false, message: ASSIGNMENT_MESSAGES.onlyDraftAllowed });
      expect(deps.insertAssignments).not.toHaveBeenCalled();
    });
  });

  it("returns created: 0 without calling RPC when no relations are open", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriod({ assignmentRaterTypes: [] }),
      ),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({ ok: true, data: { created: 0 } });
    expect(deps.insertAssignments).not.toHaveBeenCalled();
  });

  it("logs unexpected errors and returns a generic Turkish message", async () => {
    const deps = createDeps({
      insertAssignments: vi.fn(async () => {
        throw new Error("db connection lost");
      }),
    });

    const result = await generatePeriodAssignments(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.generateFailed,
    });
    expect(deps.logError).toHaveBeenCalledTimes(1);
  });
});
