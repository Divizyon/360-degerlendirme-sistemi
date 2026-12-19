import { describe, expect, it, vi } from "vitest";

import { WEIGHT_RULE_MESSAGES } from "./rules";
import { saveWeights, type SaveWeightsDeps, WEIGHT_MESSAGES } from "./save-weights";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const VALID_INPUT = {
  weights: [
    { evaluationType: "self", weight: 20 },
    { evaluationType: "teammate", weight: 30 },
    { evaluationType: "mentor", weight: 50 },
  ],
};

function makeDeps(overrides: Partial<SaveWeightsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canEditWeights: vi.fn(async () => true),
    getPeriodResultStatus: vi.fn(async (): Promise<{ resultStatus: string | null } | null> => ({ resultStatus: null })),
    replaceWeights: vi.fn<SaveWeightsDeps["replaceWeights"]>(async () => {}),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("saveWeights", () => {
  it("saves the weights before publishing", async () => {
    const deps = makeDeps();
    const result = await saveWeights(PERIOD_ID, VALID_INPUT, deps);

    expect(result).toEqual({ ok: true, data: undefined });
    expect(deps.replaceWeights).toHaveBeenCalledWith(PERIOD_ID, [
      { period_id: PERIOD_ID, evaluation_type: "self", weight: 20 },
      { period_id: PERIOD_ID, evaluation_type: "teammate", weight: 30 },
      { period_id: PERIOD_ID, evaluation_type: "mentor", weight: 50 },
    ]);
  });

  it("refuses without a session, before anything else", async () => {
    const deps = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({
      ok: false,
      message: WEIGHT_MESSAGES.notSignedIn,
    });
    expect(deps.canEditWeights).not.toHaveBeenCalled();
    expect(deps.replaceWeights).not.toHaveBeenCalled();
  });

  it("refuses without permission", async () => {
    const deps = makeDeps({ canEditWeights: vi.fn(async () => false) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({
      ok: false,
      message: WEIGHT_MESSAGES.forbidden,
    });
    expect(deps.getPeriodResultStatus).not.toHaveBeenCalled();
  });

  it("treats an invalid period id as not found", async () => {
    const deps = makeDeps();
    expect(await saveWeights("abc", VALID_INPUT, deps)).toEqual({
      ok: false,
      message: WEIGHT_MESSAGES.periodNotFound,
    });
    expect(deps.getPeriodResultStatus).not.toHaveBeenCalled();
  });

  it("refuses when the total is not 100", async () => {
    const deps = makeDeps();
    const result = await saveWeights(
      PERIOD_ID,
      { weights: [{ evaluationType: "self", weight: 40 }] },
      deps,
    );
    expect(result.ok).toBe(false);
    expect(deps.replaceWeights).not.toHaveBeenCalled();
  });

  it("refuses when the period does not exist", async () => {
    const deps = makeDeps({ getPeriodResultStatus: vi.fn(async () => null) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({
      ok: false,
      message: WEIGHT_MESSAGES.periodNotFound,
    });
  });

  it("saves in an open or closed period while the results are not published (karar #90)", async () => {
    const deps = makeDeps({ getPeriodResultStatus: vi.fn(async () => ({ resultStatus: "calculated" })) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.replaceWeights).toHaveBeenCalled();
  });

  it("saves technical and inventory weights (karar #91)", async () => {
    const deps = makeDeps();
    const input = {
      weights: [
        { evaluationType: "technical", weight: 40 },
        { evaluationType: "end_inventory", weight: 60 },
      ],
    };
    expect(await saveWeights(PERIOD_ID, input, deps)).toEqual({ ok: true, data: undefined });
  });

  it("refuses once the results are published", async () => {
    const deps = makeDeps({ getPeriodResultStatus: vi.fn(async () => ({ resultStatus: "published" })) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({
      ok: false,
      message: WEIGHT_RULE_MESSAGES.locked,
    });
    expect(deps.replaceWeights).not.toHaveBeenCalled();
  });

  it("returns a generic message and logs when the database fails", async () => {
    const error = new Error("db down");
    const deps = makeDeps({ replaceWeights: vi.fn(async () => Promise.reject(error)) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({
      ok: false,
      message: WEIGHT_MESSAGES.saveFailed,
    });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});
