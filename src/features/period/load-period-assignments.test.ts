import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  loadPeriodAssignments,
  MISSING_USER_NAME,
  parseRelationFilter,
  type LoadPeriodAssignmentsDeps,
  type PeriodAssignmentHeaderRow,
  type RawPeriodAssignmentRow,
} from "./load-period-assignments";
import { ASSIGNMENT_MESSAGES } from "./period-messages";

const PERIOD_ID = "22222222-2222-4222-8222-222222222222";

function createPeriodHeader(
  overrides: Partial<PeriodAssignmentHeaderRow> = {},
): PeriodAssignmentHeaderRow {
  return {
    id: PERIOD_ID,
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
    },
    {
      id: "a-2",
      raterId: "u-1",
      rateeId: "u-2",
      raterType: "teammate",
      status: "draft",
      removedAt: null,
    },
    {
      id: "a-3",
      raterId: "m-1",
      rateeId: "u-1",
      raterType: "mentor",
      status: "completed",
      removedAt: null,
    },
    {
      id: "a-removed",
      raterId: "u-2",
      rateeId: "u-1",
      raterType: "teammate",
      status: "pending",
      removedAt: "2026-12-06T10:00:00Z",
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
  });
});
