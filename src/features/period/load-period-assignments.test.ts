import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  loadPeriodAssignments,
  MISSING_USER_NAME,
  parseRelationFilter,
  toRawPeriodAssignmentRow,
  type LoadPeriodAssignmentsDeps,
  type PeriodAssignmentHeaderRow,
  type PeriodAssignmentDbRow,
  type RawPeriodAssignmentRow,
} from "./load-period-assignments";
import { ASSIGNMENT_MESSAGES } from "./period-messages";

const PERIOD_ID = "22222222-2222-4222-8222-222222222222";

describe("toRawPeriodAssignmentRow", () => {
  it("maps all database columns to their raw assignment fields", () => {
    const row: PeriodAssignmentDbRow = {
      id: "33333333-3333-4333-8333-333333333333",
      rater_id: "44444444-4444-4444-8444-444444444444",
      ratee_id: "55555555-5555-4555-8555-555555555555",
      rater_type: "teammate",
      status: "completed",
      removed_at: "2026-12-06T10:00:00.000Z",
      first_opened_at: "2026-12-07T10:00:00.000Z",
      completed_at: "2026-12-07T10:30:00.000Z",
    };

    expect(toRawPeriodAssignmentRow(row)).toEqual({
      id: row.id,
      raterId: row.rater_id,
      rateeId: row.ratee_id,
      raterType: row.rater_type,
      status: row.status,
      removedAt: row.removed_at,
      firstOpenedAt: row.first_opened_at,
      completedAt: row.completed_at,
    });
  });

  it("preserves null values in nullable database columns", () => {
    const row: PeriodAssignmentDbRow = {
      id: "33333333-3333-4333-8333-333333333333",
      rater_id: null,
      ratee_id: "55555555-5555-4555-8555-555555555555",
      rater_type: "self",
      status: "draft",
      removed_at: null,
      first_opened_at: null,
      completed_at: null,
    };

    expect(toRawPeriodAssignmentRow(row)).toEqual({
      id: row.id,
      raterId: null,
      rateeId: row.ratee_id,
      raterType: row.rater_type,
      status: row.status,
      removedAt: null,
      firstOpenedAt: null,
      completedAt: null,
    });
  });

  it("keeps prototype relations for the viewing pages (task 031)", () => {
    for (const raterType of ["progress_survey", "lead", "member_to_technical_lead"] as const) {
      const row: PeriodAssignmentDbRow = {
        id: "33333333-3333-4333-8333-333333333333",
        rater_id: null,
        ratee_id: "55555555-5555-4555-8555-555555555555",
        rater_type: raterType,
        status: "pending",
        removed_at: null,
        first_opened_at: null,
        completed_at: null,
      };
      expect(toRawPeriodAssignmentRow(row)?.raterType).toBe(raterType);
    }
  });
});

function createPeriodHeader(
  overrides: Partial<PeriodAssignmentHeaderRow> = {},
): PeriodAssignmentHeaderRow {
  return {
    id: PERIOD_ID,
    source: "system",
    title: null,
    status: "draft",
    resultStatus: "pending",
    teamId: 10,
    teamName: "Squad 02",
    sprintName: "Sprint 3",
    ...overrides,
  };
}

function createSampleAssignments(): RawPeriodAssignmentRow[] {
  return [
    {
      id: "a-1",
      raterId: "u-1",
      rateeId: "u-1",
      raterType: "self",
      status: "pending",
      removedAt: null,
      firstOpenedAt: null,
      completedAt: null,
    },
    {
      id: "a-2",
      raterId: "u-1",
      rateeId: "u-2",
      raterType: "teammate",
      status: "draft",
      removedAt: null,
      firstOpenedAt: null,
      completedAt: null,
    },
    {
      id: "a-3",
      raterId: "m-1",
      rateeId: "u-1",
      raterType: "mentor",
      status: "completed",
      removedAt: null,
      firstOpenedAt: null,
      completedAt: null,
    },
    {
      id: "a-removed",
      raterId: "u-2",
      rateeId: "u-1",
      raterType: "teammate",
      status: "pending",
      removedAt: "2026-12-06T10:00:00Z",
      firstOpenedAt: null,
      completedAt: null,
    },
  ];
}

function createDeps(
  overrides: Partial<LoadPeriodAssignmentsDeps> = {},
): LoadPeriodAssignmentsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin-1" })),
    getPeriod: vi.fn(async () => createPeriodHeader()),
    listAssignments: vi.fn(async () => createSampleAssignments()),
    listUsersByIds: vi.fn(async () => [
      { id: "u-1", name: "Ada", surname: "Yılmaz" },
      { id: "u-2", name: "Deniz", surname: "Kaya" },
      { id: "m-1", name: "Mert", surname: "Demir" },
    ]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("parseRelationFilter", () => {
  it("accepts valid database rater_type values and rejects others", () => {
    expect(parseRelationFilter("teammate")).toBe("teammate");
    expect(parseRelationFilter(["mentor", "self"])).toBe("mentor");
    expect(parseRelationFilter("peer")).toBeNull();
    expect(parseRelationFilter("")).toBeNull();
    expect(parseRelationFilter(undefined)).toBeNull();
  });
});

describe("loadPeriodAssignments", () => {
  function prototypeRow(id: string, raterType: RawPeriodAssignmentRow["raterType"], status: RawPeriodAssignmentRow["status"]): RawPeriodAssignmentRow {
    return { id, raterId: "u-1", rateeId: "u-2", raterType, status, removedAt: null, firstOpenedAt: null, completedAt: null };
  }

  it("keeps prototype relations by default, outside the six relation counts (task 031)", async () => {
    const deps = createDeps({
      listAssignments: vi.fn(async () => [
        ...createSampleAssignments(),
        prototypeRow("p-1", "progress_survey", "completed"),
        prototypeRow("p-2", "member_to_lead", "pending"),
        prototypeRow("p-3", "technical_lead", "draft"),
      ]),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.totalCount).toBe(6);
    expect(result.data.assignments.map((item) => item.raterType)).toEqual([
      "self",
      "teammate",
      "mentor",
      "progress_survey",
      "member_to_lead",
      "technical_lead",
    ]);
    expect(result.data.countsByRelation).toEqual({
      self: 1,
      teammate: 1,
      mentor: 1,
      member_to_mentor: 0,
      program_team: 0,
      member_to_program_team: 0,
    });
  });

  it("leaves prototype relations out when asked (assignment management page)", async () => {
    const deps = createDeps({
      listAssignments: vi.fn(async () => [
        ...createSampleAssignments(),
        prototypeRow("p-1", "progress_survey", "completed"),
      ]),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps, {
      includePrototypeRelations: false,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.totalCount).toBe(3);
    expect(result.data.assignments.map((item) => item.id)).toEqual(["a-1", "a-2", "a-3"]);
  });

  it("rejects unauthorized users", async () => {
    const deps = createDeps({
      authorize: vi.fn(async () => ({
        ok: false as const,
        message: AUTH_MESSAGES.forbidden,
      })),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("rejects invalid period id and missing period", async () => {
    const deps = createDeps({ getPeriod: vi.fn(async () => null) });

    expect(await loadPeriodAssignments("bad-id", undefined, deps)).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.periodNotFound,
    });
    expect(await loadPeriodAssignments(PERIOD_ID, undefined, deps)).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.periodNotFound,
    });
  });

  it("excludes removed_at rows from both list and counts", async () => {
    const deps = createDeps();

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.totalCount).toBe(3);
    expect(result.data.countsByRelation).toEqual({
      self: 1,
      teammate: 1,
      mentor: 1,
      member_to_mentor: 0,
      program_team: 0,
      member_to_program_team: 0,
    });
    expect(result.data.assignments.map((item) => item.id)).toEqual([
      "a-1",
      "a-2",
      "a-3",
    ]);
    expect(result.data.period.title).toBe("Sprint 3 – Squad 02");
    expect(result.data.canGenerate).toBe(true);
  });

  it("does not offer default assignments for an import period (US 2.2.1)", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () => createPeriodHeader({ source: "peer_import", teamId: null })),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.canGenerate).toBe(false);
  });

  it("filters rows by relation while preserving overall counts", async () => {
    const deps = createDeps();

    const result = await loadPeriodAssignments(PERIOD_ID, "teammate", deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.selectedRelation).toBe("teammate");
    expect(result.data.totalCount).toBe(3);
    expect(result.data.assignments).toHaveLength(1);
    expect(result.data.assignments[0]).toMatchObject({
      id: "a-2",
      raterName: "Ada Yılmaz",
      rateeName: "Deniz Kaya",
      raterType: "teammate",
      status: "draft",
    });
  });

  it("disables generation when period is not draft and derives published status", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriodHeader({
          title: "Özel Dönem",
          status: "closed",
          resultStatus: "published",
        }),
      ),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.canGenerate).toBe(false);
    expect(result.data.period.title).toBe("Özel Dönem");
    expect(result.data.period.displayStatus).toBe("published");
  });

  it("falls back cleanly when user names are missing or raterId is null", async () => {
    const deps = createDeps({
      listAssignments: vi.fn(async (): Promise<RawPeriodAssignmentRow[]> => [
        {
          id: "a-null",
          raterId: null,
          rateeId: "missing-user",
          raterType: "self",
          status: "pending",
          removedAt: null,
          firstOpenedAt: null,
          completedAt: null,
        },
      ]),
      listUsersByIds: vi.fn(async () => []),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.assignments[0]).toMatchObject({
      raterName: "—",
      rateeName: MISSING_USER_NAME,
    });
  });

  it("calculates duration only for completed rows with both timestamps", async () => {
    const timestampedRow = {
      firstOpenedAt: "2026-12-07T10:00:00.000Z",
      completedAt: "2026-12-07T11:30:00.000Z",
    };
    const deps = createDeps({
      listAssignments: vi.fn(async (): Promise<RawPeriodAssignmentRow[]> => [
        {
          id: "completed",
          raterId: "u-1",
          rateeId: "u-2",
          raterType: "teammate",
          status: "completed",
          removedAt: null,
          ...timestampedRow,
        },
        {
          id: "pending",
          raterId: "u-1",
          rateeId: "u-2",
          raterType: "teammate",
          status: "pending",
          removedAt: null,
          ...timestampedRow,
        },
        {
          id: "draft",
          raterId: "u-1",
          rateeId: "u-2",
          raterType: "teammate",
          status: "draft",
          removedAt: null,
          ...timestampedRow,
        },
        {
          id: "not-completed",
          raterId: "u-1",
          rateeId: "u-2",
          raterType: "teammate",
          status: "not_completed",
          removedAt: null,
          ...timestampedRow,
        },
        {
          id: "legacy-completed",
          raterId: "u-1",
          rateeId: "u-2",
          raterType: "teammate",
          status: "completed",
          removedAt: null,
          firstOpenedAt: null,
          completedAt: "2026-12-07T11:30:00.000Z",
        },
      ]),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.assignments.map(({ id, durationMs }) => ({ id, durationMs }))).toEqual([
      { id: "completed", durationMs: 90 * 60_000 },
      { id: "pending", durationMs: null },
      { id: "draft", durationMs: null },
      { id: "not-completed", durationMs: null },
      { id: "legacy-completed", durationMs: null },
    ]);
  });

  it("logs unexpected errors and returns a generic Turkish message", async () => {
    const deps = createDeps({
      listAssignments: vi.fn(async () => {
        throw new Error("query failed");
      }),
    });

    const result = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.loadFailed,
    });
    expect(deps.logError).toHaveBeenCalledTimes(1);
  });

  it("filters programTeamPeople by program_team role ids and enables canRemove in draft/active", async () => {
    const deps = createDeps({
      listActiveUsers: vi.fn(async () => [
        { id: "u-1", name: "Ada", surname: "Yılmaz" },
        { id: "pt-1", name: "Ece", surname: "Aydın" },
      ]),
      listProgramTeamUserIds: vi.fn(async () => ["pt-1"]),
    });

    const draftResult = await loadPeriodAssignments(PERIOD_ID, undefined, deps);

    expect(draftResult.ok).toBe(true);
    if (!draftResult.ok) return;

    expect(draftResult.data.canAdd).toBe(true);
    expect(draftResult.data.canRemove).toBe(true);
    expect(draftResult.data.people).toHaveLength(2);
    expect(draftResult.data.programTeamPeople).toEqual([
      { id: "pt-1", name: "Ece Aydın" },
    ]);

    const activeDeps = createDeps({
      getPeriod: vi.fn(async () => createPeriodHeader({ status: "active" })),
    });
    const activeResult = await loadPeriodAssignments(PERIOD_ID, undefined, activeDeps);
    expect(activeResult.ok).toBe(true);
    if (!activeResult.ok) return;
    expect(activeResult.data.canAdd).toBe(false);
    expect(activeResult.data.canRemove).toBe(true);
    expect(activeResult.data.assignmentSettings).toMatchObject({
      isLocked: true,
      editHref: null,
    });
  });

  it("shows unfinished tasks as Süresi geçti after the end time of an open period (Tasarım Uyum 10 AC4)", async () => {
    const endsAt = "2026-12-16T21:00:00.000Z";
    const load = (now: string) =>
      loadPeriodAssignments(
        PERIOD_ID,
        undefined,
        createDeps({
          getPeriod: vi.fn(async () => createPeriodHeader({ status: "active", endsAt })),
          now: () => new Date(now),
        }),
      );

    const after = await load("2026-12-17T09:00:00.000Z");
    expect(after.ok).toBe(true);
    if (!after.ok) return;
    expect(
      after.data.assignments.map(({ id, status, displayStatus }) => ({ id, status, displayStatus })),
    ).toEqual(
      expect.arrayContaining([
        { id: "a-1", status: "pending", displayStatus: "not_completed" },
        { id: "a-2", status: "draft", displayStatus: "not_completed" },
        { id: "a-3", status: "completed", displayStatus: "completed" },
      ]),
    );

    const before = await load("2026-12-16T20:00:00.000Z");
    expect(before.ok).toBe(true);
    if (!before.ok) return;
    expect(before.data.assignments.map((item) => item.displayStatus)).not.toContain("not_completed");
  });

  it("loads assignmentSettings summary for system periods and null for import periods", async () => {
    const systemDeps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriodHeader({
          peerCount: 5,
          assignmentRaterTypes: ["self", "mentor", "program_team"],
        }),
      ),
    });

    const systemResult = await loadPeriodAssignments(PERIOD_ID, undefined, systemDeps);
    expect(systemResult.ok).toBe(true);
    if (systemResult.ok) {
      expect(systemResult.data.assignmentSettings).toEqual({
        relationGroups: ["self", "mentor", "program_team"],
        peerCount: 5,
        isLocked: false,
        editHref: `/donemler/${PERIOD_ID}/duzenle`,
      });
    }

    const importDeps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriodHeader({ source: "peer_import", teamId: null }),
      ),
    });
    const importResult = await loadPeriodAssignments(PERIOD_ID, undefined, importDeps);
    expect(importResult.ok).toBe(true);
    if (importResult.ok) {
      expect(importResult.data.assignmentSettings).toBeNull();
      expect(importResult.data.smallTeamPeerWarning).toBeNull();
    }
  });

  // Efe (21 Ara): warn when the period's peer count (default 4) is larger than the other members.
  it("shows smallTeamPeerWarning only when peer is open and the peer count does not fit the team", async () => {
    const smallDeps = createDeps({
      countTeamMembers: vi.fn(async () => 3),
    });
    const smallResult = await loadPeriodAssignments(PERIOD_ID, undefined, smallDeps);
    expect(smallResult.ok).toBe(true);
    if (smallResult.ok) {
      expect(smallResult.data.smallTeamPeerWarning).toBe(
        "Bu ekipte 3 aktif üye var; kişi başına 4 ekip arkadaşı sağlanamaz. Bu ekipte herkes herkesi değerlendirir.",
      );
    }

    const largeDeps = createDeps({
      countTeamMembers: vi.fn(async () => 5),
    });
    const largeResult = await loadPeriodAssignments(PERIOD_ID, undefined, largeDeps);
    expect(largeResult.ok).toBe(true);
    if (largeResult.ok) {
      expect(largeResult.data.smallTeamPeerWarning).toBeNull();
    }

    const noPeerCount = vi.fn(async () => 2);
    const noPeerDeps = createDeps({
      getPeriod: vi.fn(async () =>
        createPeriodHeader({ assignmentRaterTypes: ["self"] }),
      ),
      countTeamMembers: noPeerCount,
    });
    const noPeerResult = await loadPeriodAssignments(PERIOD_ID, undefined, noPeerDeps);
    expect(noPeerResult.ok).toBe(true);
    if (noPeerResult.ok) {
      expect(noPeerResult.data.smallTeamPeerWarning).toBeNull();
    }
    expect(noPeerCount).not.toHaveBeenCalled();
  });
});
