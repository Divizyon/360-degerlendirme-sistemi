import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  REOPEN_MESSAGES,
  reopenAssignment,
  type ReopenAssignmentDeps,
} from "./reopen-assignment";

const ASSIGNMENT_ID = "00000000-0000-4000-8000-000000000101";
const PERIOD_ID = "00000000-0000-4000-8000-000000000201";
const NOW = new Date("2026-12-07T12:00:00.000Z");

function fakeDeps(overrides: Partial<ReopenAssignmentDeps> = {}) {
  return {
    authorize: vi.fn<ReopenAssignmentDeps["authorize"]>(async () => ({
      ok: true,
      userId: "user-1",
    })),
    fetchAssignment: vi.fn<ReopenAssignmentDeps["fetchAssignment"]>(async () => ({
      id: ASSIGNMENT_ID,
      period_id: PERIOD_ID,
      rater_id: "rater-1",
      status: "completed",
      removed_at: null,
    })),
    fetchPeriod: vi.fn<ReopenAssignmentDeps["fetchPeriod"]>(async () => ({
      status: "active",
      ends_at: "2026-12-08T12:00:00.000Z",
    })),
    reopenAssignment: vi.fn<ReopenAssignmentDeps["reopenAssignment"]>(async () => undefined),
    now: vi.fn(() => NOW),
    logError: vi.fn<ReopenAssignmentDeps["logError"]>(),
    ...overrides,
  } satisfies ReopenAssignmentDeps;
}

describe("reopenAssignment", () => {
  it("returns the authorization message and does not call other dependencies", async () => {
    const deps = fakeDeps({
      authorize: vi.fn<ReopenAssignmentDeps["authorize"]>(async () => ({
        ok: false,
        message: AUTH_MESSAGES.forbidden,
      })),
    });

    await expect(reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps))
      .resolves.toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.fetchAssignment).not.toHaveBeenCalled();
    expect(deps.fetchPeriod).not.toHaveBeenCalled();
    expect(deps.reopenAssignment).not.toHaveBeenCalled();
  });

  it("returns not found for an invalid UUID without fetching the assignment", async () => {
    const deps = fakeDeps();

    await expect(reopenAssignment({ assignmentId: "bad-id", reason: "Düzeltme" }, deps))
      .resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.notFound });
    expect(deps.fetchAssignment).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, REOPEN_MESSAGES.reasonRequired],
    ["", REOPEN_MESSAGES.reasonRequired],
    ["   \t\n", REOPEN_MESSAGES.reasonRequired],
  ])("requires a non-empty reason (%s)", async (reason, message) => {
    const deps = fakeDeps();

    const result = await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason }, deps);

    expect(result).toEqual({
      ok: false,
      message,
      fieldErrors: { reason: [message] },
    });
    expect(deps.fetchAssignment).not.toHaveBeenCalled();
  });

  it("accepts a 500-character reason and rejects a 501-character reason", async () => {
    const acceptedDeps = fakeDeps();
    const accepted = "a".repeat(500);

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: accepted }, acceptedDeps),
    ).resolves.toEqual({ ok: true, data: { periodId: PERIOD_ID } });
    expect(acceptedDeps.reopenAssignment).toHaveBeenCalledWith(ASSIGNMENT_ID, accepted);

    const rejectedDeps = fakeDeps();
    const result = await reopenAssignment(
      { assignmentId: ASSIGNMENT_ID, reason: "a".repeat(501) },
      rejectedDeps,
    );
    expect(result).toEqual({
      ok: false,
      message: REOPEN_MESSAGES.reasonTooLong,
      fieldErrors: { reason: [REOPEN_MESSAGES.reasonTooLong] },
    });
    expect(rejectedDeps.fetchAssignment).not.toHaveBeenCalled();
  });

  it("counts each emoji as one character", async () => {
    const deps = fakeDeps();

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "🙂".repeat(500) }, deps),
    ).resolves.toEqual({ ok: true, data: { periodId: PERIOD_ID } });
    expect(deps.reopenAssignment).toHaveBeenCalledWith(ASSIGNMENT_ID, "🙂".repeat(500));
  });

  it("trims the reason before sending it to the RPC", async () => {
    const deps = fakeDeps();

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "  düzeltme nedeni  " }, deps),
    ).resolves.toEqual({ ok: true, data: { periodId: PERIOD_ID } });
    expect(deps.reopenAssignment).toHaveBeenCalledExactlyOnceWith(ASSIGNMENT_ID, "düzeltme nedeni");
  });

  it("returns not found when the assignment is missing or removed", async () => {
    const missingDeps = fakeDeps({
      fetchAssignment: vi.fn(async () => null),
    });
    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, missingDeps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.notFound });

    const removedDeps = fakeDeps({
      fetchAssignment: vi.fn<ReopenAssignmentDeps["fetchAssignment"]>(async () => ({
        id: ASSIGNMENT_ID,
        period_id: PERIOD_ID,
        rater_id: "rater-1",
        status: "completed",
        removed_at: "2026-12-01T00:00:00.000Z",
      })),
    });
    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, removedDeps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.notFound });
    expect(removedDeps.fetchPeriod).not.toHaveBeenCalled();
    expect(removedDeps.reopenAssignment).not.toHaveBeenCalled();
  });

  it("does not allow a user to reopen their own completed form", async () => {
    const deps = fakeDeps({
      fetchAssignment: vi.fn<ReopenAssignmentDeps["fetchAssignment"]>(async () => ({
        id: ASSIGNMENT_ID,
        period_id: PERIOD_ID,
        rater_id: "user-1",
        status: "completed",
        removed_at: null,
      })),
    });

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.ownForm });
    expect(deps.fetchPeriod).not.toHaveBeenCalled();
    expect(deps.reopenAssignment).not.toHaveBeenCalled();
  });

  it("checks own-form access before rejecting an incomplete assignment", async () => {
    const deps = fakeDeps({
      fetchAssignment: vi.fn<ReopenAssignmentDeps["fetchAssignment"]>(async () => ({
        id: ASSIGNMENT_ID,
        period_id: PERIOD_ID,
        rater_id: "user-1",
        status: "draft",
        removed_at: null,
      })),
    });

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.ownForm });
    expect(deps.fetchPeriod).not.toHaveBeenCalled();
    expect(deps.reopenAssignment).not.toHaveBeenCalled();
  });

  it.each(["pending", "draft", "not_completed"] as const)(
    "rejects a %s assignment without calling the RPC",
    async (status) => {
      const deps = fakeDeps({
        fetchAssignment: vi.fn(async () => ({
          id: ASSIGNMENT_ID,
          period_id: PERIOD_ID,
          rater_id: "rater-1",
          status,
          removed_at: null,
        })),
      });

      await expect(
        reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps),
      ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.notCompleted });
      expect(deps.fetchPeriod).not.toHaveBeenCalled();
      expect(deps.reopenAssignment).not.toHaveBeenCalled();
    },
  );

  it("returns not found when the period is missing", async () => {
    const deps = fakeDeps({ fetchPeriod: vi.fn(async () => null) });

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.notFound });
    expect(deps.reopenAssignment).not.toHaveBeenCalled();
  });

  it.each(["draft", "closed"] as const)("rejects a %s period", async (status) => {
    const deps = fakeDeps({
      fetchPeriod: vi.fn<ReopenAssignmentDeps["fetchPeriod"]>(async () => ({
        status,
        ends_at: "2026-12-08T12:00:00.000Z",
      })),
    });

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.periodNotActive });
    expect(deps.reopenAssignment).not.toHaveBeenCalled();
  });

  it("rejects an active period after its end time and a malformed end time", async () => {
    const endedDeps = fakeDeps({
      fetchPeriod: vi.fn<ReopenAssignmentDeps["fetchPeriod"]>(async () => ({
        status: "active",
        ends_at: "2026-12-07T11:59:59.999Z",
      })),
    });
    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, endedDeps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.periodEnded });

    const malformedDeps = fakeDeps({
      fetchPeriod: vi.fn<ReopenAssignmentDeps["fetchPeriod"]>(async () => ({
        status: "active",
        ends_at: "not-a-date",
      })),
    });
    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, malformedDeps),
    ).resolves.toEqual({ ok: false, message: REOPEN_MESSAGES.periodEnded });
    expect(endedDeps.reopenAssignment).not.toHaveBeenCalled();
    expect(malformedDeps.reopenAssignment).not.toHaveBeenCalled();
  });

  it("allows reopening exactly at the period end time", async () => {
    const deps = fakeDeps({
      fetchPeriod: vi.fn<ReopenAssignmentDeps["fetchPeriod"]>(async () => ({
        status: "active",
        ends_at: NOW.toISOString(),
      })),
    });

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps),
    ).resolves.toEqual({ ok: true, data: { periodId: PERIOD_ID } });
    expect(deps.reopenAssignment).toHaveBeenCalledExactlyOnceWith(ASSIGNMENT_ID, "Düzeltme");
  });

  it("calls the RPC once on success and returns the period id", async () => {
    const deps = fakeDeps();

    await expect(
      reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" }, deps),
    ).resolves.toEqual({ ok: true, data: { periodId: PERIOD_ID } });
    expect(deps.reopenAssignment).toHaveBeenCalledExactlyOnceWith(ASSIGNMENT_ID, "Düzeltme");
  });

  it("hides RPC errors from the result and logs the technical error", async () => {
    const error = new Error("database connection details");
    const deps = fakeDeps({
      reopenAssignment: vi.fn(async () => {
        throw error;
      }),
    });

    const result = await reopenAssignment(
      { assignmentId: ASSIGNMENT_ID, reason: "Düzeltme" },
      deps,
    );

    expect(result).toEqual({ ok: false, message: REOPEN_MESSAGES.failed });
    expect(result).not.toHaveProperty("message", expect.stringContaining("database"));
    expect(deps.logError).toHaveBeenCalledExactlyOnceWith(error);
  });
});
