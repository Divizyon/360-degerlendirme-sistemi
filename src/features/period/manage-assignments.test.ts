import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { ASSIGNMENT_RULE_MESSAGES } from "./assignment-rules";
import {
  addManualAssignment,
  removeAssignment,
  type AddManualAssignmentDeps,
  type AssignmentForRemoval,
  type PeriodForAssignmentChange,
  type RemoveAssignmentDeps,
} from "./manage-assignments";
import { ASSIGNMENT_MESSAGES } from "./period-messages";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const ASSIGNMENT_ID = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function makePeriod(
  overrides: Partial<PeriodForAssignmentChange> = {},
): PeriodForAssignmentChange {
  return {
    id: PERIOD_ID,
    status: "draft",
    resultStatus: "pending",
    teamId: 12,
    ...overrides,
  };
}

function makeAddDeps(
  overrides: Partial<AddManualAssignmentDeps> = {},
): AddManualAssignmentDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin-1" })),
    getPeriod: vi.fn(async () => makePeriod()),
    listActiveAssignments: vi.fn(async () => []),
    insertManualAssignment: vi.fn(async () => 1),
    logError: vi.fn(),
    ...overrides,
  };
}

function makeAssignment(
  overrides: Partial<AssignmentForRemoval> = {},
): AssignmentForRemoval {
  return {
    id: ASSIGNMENT_ID,
    periodId: PERIOD_ID,
    raterId: USER_A,
    rateeId: USER_B,
    raterType: "teammate",
    status: "pending",
    removedAt: null,
    ...overrides,
  };
}

function makeRemoveDeps(
  overrides: Partial<RemoveAssignmentDeps> = {},
): RemoveAssignmentDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin-1" })),
    getPeriod: vi.fn(async () => makePeriod()),
    getAssignment: vi.fn(async () => makeAssignment()),
    softRemoveAssignment: vi.fn(async () => true),
    logRemovalAudit: vi.fn(async () => undefined),
    now: () => new Date("2026-12-07T10:00:00.000Z"),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("addManualAssignment (US 1.3.3)", () => {
  it("rejects unauthorized users before reading period", async () => {
    const deps = makeAddDeps({
      authorize: vi.fn(async () => ({
        ok: false as const,
        message: AUTH_MESSAGES.forbidden,
      })),
    });

    const result = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_B, raterType: "teammate" },
      deps,
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("AC1: adds an exceptional assignment in draft period for any supported relation", async () => {
    const deps = makeAddDeps();

    const result = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_B, raterType: "program_team" },
      deps,
    );

    expect(result).toEqual({ ok: true, data: { created: 1 } });
    expect(deps.insertManualAssignment).toHaveBeenCalledWith(PERIOD_ID, {
      rater_id: USER_A,
      ratee_id: USER_B,
      rater_type: "program_team",
      rater_team_id: 12,
      ratee_team_id: 12,
      is_manual: true,
    });
  });

  it("AC2: allows self assignment only when rater and ratee are the same person", async () => {
    const deps = makeAddDeps();

    const okSelf = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_A, raterType: "self" },
      deps,
    );
    expect(okSelf).toEqual({ ok: true, data: { created: 1 } });

    const selfAsPeer = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_A, raterType: "teammate" },
      deps,
    );
    expect(selfAsPeer).toEqual({
      ok: false,
      message: ASSIGNMENT_RULE_MESSAGES.selfOnlyAsSelf,
    });

    const differentAsSelf = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_B, raterType: "self" },
      deps,
    );
    expect(differentAsSelf).toEqual({
      ok: false,
      message: ASSIGNMENT_RULE_MESSAGES.selfRequiresSamePerson,
    });
  });

  it("AC3: rejects duplicate active (rater, ratee, raterType) assignment", async () => {
    const deps = makeAddDeps({
      listActiveAssignments: vi.fn(async () => [
        {
          raterId: USER_A,
          rateeId: USER_B,
          raterType: "mentor" as const,
          removedAt: null,
        },
      ]),
    });

    const result = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_B, raterType: "mentor" },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_RULE_MESSAGES.duplicate,
    });
    expect(deps.insertManualAssignment).not.toHaveBeenCalled();
  });

  it("AC5: allows re-adding same (rater, ratee, raterType) in draft when previous row is soft-removed", async () => {
    const deps = makeAddDeps({
      listActiveAssignments: vi.fn(async () => [
        {
          raterId: USER_A,
          rateeId: USER_B,
          raterType: "mentor" as const,
          removedAt: "2026-12-07T09:00:00.000Z",
        },
      ]),
    });

    const result = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_B, raterType: "mentor" },
      deps,
    );

    expect(result).toEqual({ ok: true, data: { created: 1 } });
    expect(deps.insertManualAssignment).toHaveBeenCalledWith(PERIOD_ID, {
      rater_id: USER_A,
      ratee_id: USER_B,
      rater_type: "mentor",
      rater_team_id: 12,
      ratee_team_id: 12,
      is_manual: true,
    });
  });

  it("AC3: returns duplicate error if RPC skips race duplicate (created === 0)", async () => {
    const deps = makeAddDeps({
      insertManualAssignment: vi.fn(async () => 0),
    });

    const result = await addManualAssignment(
      PERIOD_ID,
      { raterId: USER_A, rateeId: USER_B, raterType: "teammate" },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_RULE_MESSAGES.duplicate,
    });
  });

  it.each([
    { status: "active" as const, resultStatus: "pending" as const },
    { status: "closed" as const, resultStatus: "pending" as const },
    { status: "closed" as const, resultStatus: "approved" as const },
    { status: "closed" as const, resultStatus: "published" as const },
  ])(
    "AC5/AC6: rejects adding when period is $status ($resultStatus)",
    async ({ status, resultStatus }) => {
      const deps = makeAddDeps({
        getPeriod: vi.fn(async () => makePeriod({ status, resultStatus })),
      });

      const result = await addManualAssignment(
        PERIOD_ID,
        { raterId: USER_A, rateeId: USER_B, raterType: "teammate" },
        deps,
      );

      expect(result).toEqual({
        ok: false,
        message: ASSIGNMENT_RULE_MESSAGES.addNotAllowed,
      });
      expect(deps.insertManualAssignment).not.toHaveBeenCalled();
    },
  );
});

describe("removeAssignment (US 1.3.3)", () => {
  it("rejects unauthorized users", async () => {
    const deps = makeRemoveDeps({
      authorize: vi.fn(async () => ({
        ok: false as const,
        message: AUTH_MESSAGES.forbidden,
      })),
    });

    const result = await removeAssignment(PERIOD_ID, ASSIGNMENT_ID, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.softRemoveAssignment).not.toHaveBeenCalled();
  });

  it("AC4: soft-removes assignment in draft period without writing audit_log", async () => {
    const deps = makeRemoveDeps();

    const result = await removeAssignment(PERIOD_ID, ASSIGNMENT_ID, deps);

    expect(result).toEqual({ ok: true, data: undefined });
    expect(deps.softRemoveAssignment).toHaveBeenCalledWith(
      PERIOD_ID,
      ASSIGNMENT_ID,
      "admin-1",
      "2026-12-07T10:00:00.000Z",
    );
    expect(deps.logRemovalAudit).not.toHaveBeenCalled();
  });

  it("AC5: soft-removes assignment in active period and writes audit_log entry", async () => {
    const deps = makeRemoveDeps({
      getPeriod: vi.fn(async () => makePeriod({ status: "active" })),
      getAssignment: vi.fn(async () => makeAssignment({ status: "draft" })),
    });

    const result = await removeAssignment(PERIOD_ID, ASSIGNMENT_ID, deps);

    expect(result).toEqual({ ok: true, data: undefined });
    expect(deps.softRemoveAssignment).toHaveBeenCalledWith(
      PERIOD_ID,
      ASSIGNMENT_ID,
      "admin-1",
      "2026-12-07T10:00:00.000Z",
    );
    expect(deps.logRemovalAudit).toHaveBeenCalledWith({
      actorId: "admin-1",
      periodId: PERIOD_ID,
      assignmentId: ASSIGNMENT_ID,
      oldValue: {
        rater_id: USER_A,
        ratee_id: USER_B,
        rater_type: "teammate",
        status: "draft",
      },
    });
  });

  it("returns assignmentNotFound if concurrent removal already updated the row", async () => {
    const deps = makeRemoveDeps({
      softRemoveAssignment: vi.fn(async () => false),
    });

    const result = await removeAssignment(PERIOD_ID, ASSIGNMENT_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.assignmentNotFound,
    });
    expect(deps.logRemovalAudit).not.toHaveBeenCalled();
  });

  it.each([
    { status: "closed" as const, resultStatus: "pending" as const },
    { status: "closed" as const, resultStatus: "approved" as const },
    { status: "closed" as const, resultStatus: "published" as const },
  ])(
    "AC6: blocks removal when period is $status ($resultStatus)",
    async ({ status, resultStatus }) => {
      const deps = makeRemoveDeps({
        getPeriod: vi.fn(async () => makePeriod({ status, resultStatus })),
      });

      const result = await removeAssignment(PERIOD_ID, ASSIGNMENT_ID, deps);

      expect(result).toEqual({
        ok: false,
        message: ASSIGNMENT_RULE_MESSAGES.removeNotAllowed,
      });
      expect(deps.softRemoveAssignment).not.toHaveBeenCalled();
    },
  );

  it("returns assignmentNotFound when assignment is missing or already removed", async () => {
    const deps = makeRemoveDeps({
      getAssignment: vi.fn(async () =>
        makeAssignment({ removedAt: "2026-12-07T09:00:00.000Z" }),
      ),
    });

    const result = await removeAssignment(PERIOD_ID, ASSIGNMENT_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: ASSIGNMENT_MESSAGES.assignmentNotFound,
    });
    expect(deps.softRemoveAssignment).not.toHaveBeenCalled();
  });
});
