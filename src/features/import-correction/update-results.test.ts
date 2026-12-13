import { describe, expect, it, vi } from "vitest";

import { RESULT_MESSAGES } from "@/features/results/messages";

import { CORRECT_MESSAGES } from "./messages";
import {
  retryResultsUpdate,
  type RetryResultsUpdateDeps,
  UPDATE_RESULTS_MESSAGES,
  updateResultsAfterCorrection,
  type UpdateResultsDeps,
} from "./update-results";

const RESPONSE_ID = "11111111-1111-4111-8111-111111111111";
const PERIOD_ID = "33333333-3333-4333-8333-333333333333";
const RATEE_ID = "44444444-4444-4444-8444-444444444444";
const UPDATED = { ok: true as const, data: { recalculated: true as const, participantCount: 1, updatedAt: "2026-12-09T09:00:00.000Z" } };

function makeDeps(overrides: Partial<RetryResultsUpdateDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canCorrect: vi.fn(async () => true),
    findTarget: vi.fn<UpdateResultsDeps["findTarget"]>(async () => ({ periodId: PERIOD_ID, participantId: RATEE_ID })),
    recalculate: vi.fn<UpdateResultsDeps["recalculate"]>(async () => UPDATED),
    logError: vi.fn(),
    ...overrides,
  } satisfies RetryResultsUpdateDeps;
}

describe("updateResultsAfterCorrection", () => {
  it("recalculates only the corrected response's participant (AC4)", async () => {
    const deps = makeDeps();

    expect(await updateResultsAfterCorrection(RESPONSE_ID, deps)).toEqual({ status: "updated" });
    expect(deps.findTarget).toHaveBeenCalledWith(RESPONSE_ID);
    expect(deps.recalculate).toHaveBeenCalledWith({ periodId: PERIOD_ID, participantIds: [RATEE_ID] });
  });

  it("needs nothing when the period's results were never computed", async () => {
    const deps = makeDeps({ recalculate: vi.fn(async () => ({ ok: true as const, data: { recalculated: false as const } })) });

    expect(await updateResultsAfterCorrection(RESPONSE_ID, deps)).toEqual({ status: "not-needed" });
  });

  it("needs nothing while the period is still open (results are computed only after closing)", async () => {
    const deps = makeDeps({
      recalculate: vi.fn(async () => ({ ok: false as const, message: RESULT_MESSAGES.periodNotClosed })),
    });

    expect(await updateResultsAfterCorrection(RESPONSE_ID, deps)).toEqual({ status: "not-needed" });
  });

  it("reports the recalculation's own message when it fails", async () => {
    const deps = makeDeps({
      recalculate: vi.fn(async () => ({ ok: false as const, message: RESULT_MESSAGES.recalculateFailed })),
    });

    expect(await updateResultsAfterCorrection(RESPONSE_ID, deps)).toEqual({
      status: "failed",
      message: RESULT_MESSAGES.recalculateFailed,
    });
  });

  it("touches no result when the response is not in this import", async () => {
    const deps = makeDeps({ findTarget: vi.fn(async () => null) });

    expect(await updateResultsAfterCorrection(RESPONSE_ID, deps)).toEqual({
      status: "failed",
      message: UPDATE_RESULTS_MESSAGES.targetNotFound,
    });
    expect(deps.recalculate).not.toHaveBeenCalled();
  });

  it("hides thrown errors and logs them", async () => {
    const deps = makeDeps({ findTarget: vi.fn(async () => Promise.reject(new Error("network"))) });

    expect(await updateResultsAfterCorrection(RESPONSE_ID, deps)).toEqual({
      status: "failed",
      message: UPDATE_RESULTS_MESSAGES.failed,
    });
    expect(deps.logError).toHaveBeenCalledOnce();
  });
});

describe("retryResultsUpdate", () => {
  it("recalculates again for the given response", async () => {
    const deps = makeDeps();

    expect(await retryResultsUpdate({ responseId: RESPONSE_ID }, deps)).toEqual({ ok: true, data: { status: "updated" } });
    expect(deps.recalculate).toHaveBeenCalledOnce();
  });

  it("refuses without a session, before anything else", async () => {
    const deps = makeDeps({ getUserId: vi.fn(async () => null) });

    expect(await retryResultsUpdate({ responseId: RESPONSE_ID }, deps)).toEqual({
      ok: false,
      message: CORRECT_MESSAGES.notSignedIn,
    });
    expect(deps.canCorrect).not.toHaveBeenCalled();
    expect(deps.findTarget).not.toHaveBeenCalled();
  });

  it("refuses without imports:update", async () => {
    const deps = makeDeps({ canCorrect: vi.fn(async () => false) });

    expect(await retryResultsUpdate({ responseId: RESPONSE_ID }, deps)).toEqual({
      ok: false,
      message: CORRECT_MESSAGES.forbidden,
    });
    expect(deps.findTarget).not.toHaveBeenCalled();
  });

  it("refuses a malformed response id", async () => {
    const deps = makeDeps();

    expect(await retryResultsUpdate({ responseId: "x" }, deps)).toEqual({
      ok: false,
      message: UPDATE_RESULTS_MESSAGES.targetNotFound,
    });
    expect(deps.findTarget).not.toHaveBeenCalled();
  });

  it("hides a failing permission check and logs it", async () => {
    const deps = makeDeps({ canCorrect: vi.fn(async () => Promise.reject(new Error("network"))) });

    expect(await retryResultsUpdate({ responseId: RESPONSE_ID }, deps)).toEqual({
      ok: false,
      message: UPDATE_RESULTS_MESSAGES.failed,
    });
    expect(deps.logError).toHaveBeenCalledOnce();
  });
});
