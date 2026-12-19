import { describe, expect, it, vi } from "vitest";

import { INVENTORY_SOURCE_MESSAGES } from "./inventory-sources";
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

    expect(result).toEqual({ ok: true, data: { recalculation: "none" } });
    expect(deps.replaceWeights).toHaveBeenCalledWith(PERIOD_ID, [
      { period_id: PERIOD_ID, evaluation_type: "self", weight: 20, source_period_id: null },
      { period_id: PERIOD_ID, evaluation_type: "teammate", weight: 30, source_period_id: null },
      { period_id: PERIOD_ID, evaluation_type: "mentor", weight: 50, source_period_id: null },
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

  it("saves in an open or closed period while the results are not published", async () => {
    const deps = makeDeps({ getPeriodResultStatus: vi.fn(async () => ({ resultStatus: "calculated" })) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({ ok: true, data: { recalculation: "none" } });
    expect(deps.replaceWeights).toHaveBeenCalled();
  });

  it("saves technical and inventory weights (karar #91)", async () => {
    const input = {
      weights: [
        { evaluationType: "technical", weight: 40 },
        { evaluationType: "end_inventory", weight: 60, sourcePeriodId: "33333333-3333-4333-8333-333333333333" },
      ],
    };
    const options = { baseline_inventory: [], end_inventory: [{ id: "33333333-3333-4333-8333-333333333333", label: "Bitiş" }] };
    const deps = makeDeps({ listInventoryOptions: vi.fn(async () => options) });
    expect(await saveWeights(PERIOD_ID, input, deps)).toEqual({ ok: true, data: { recalculation: "none" } });
    expect(deps.replaceWeights).toHaveBeenCalled();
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

describe("saveWeights → recalculation (Efe rev25b)", () => {
  it("recalculates the period after saving and says so", async () => {
    const recalculate = vi.fn(async () => ({ ok: true as const, data: { recalculated: true } }));
    const deps = makeDeps({ recalculate });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({ ok: true, data: { recalculation: "done" } });
    expect(recalculate).toHaveBeenCalledWith(PERIOD_ID);
    // Weights are written first, then the scores follow them.
    expect(vi.mocked(deps.replaceWeights).mock.invocationCallOrder[0]).toBeLessThan(recalculate.mock.invocationCallOrder[0]);
  });

  it("reports 'none' when nothing was computed yet (draft/active period)", async () => {
    const deps = makeDeps({ recalculate: vi.fn(async () => ({ ok: true as const, data: { recalculated: false } })) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, deps)).toEqual({ ok: true, data: { recalculation: "none" } });
  });

  it("keeps the saved weights but reports a failed recalculation", async () => {
    const failing = makeDeps({ recalculate: vi.fn(async () => ({ ok: false as const, message: "x" })) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, failing)).toEqual({ ok: true, data: { recalculation: "failed" } });
    const throwing = makeDeps({ recalculate: vi.fn(async () => Promise.reject(new Error("db"))) });
    expect(await saveWeights(PERIOD_ID, VALID_INPUT, throwing)).toEqual({ ok: true, data: { recalculation: "failed" } });
    expect(throwing.logError).toHaveBeenCalled();
  });

  it("does not recalculate when the results are published (save is refused)", async () => {
    const recalculate = vi.fn();
    const deps = makeDeps({ recalculate, getPeriodResultStatus: vi.fn(async () => ({ resultStatus: "published" })) });
    expect((await saveWeights(PERIOD_ID, VALID_INPUT, deps)).ok).toBe(false);
    expect(recalculate).not.toHaveBeenCalled();
  });
});

describe("saveWeights inventory source (karar #94)", () => {
  const INV = "22222222-2222-4222-8222-222222222222";
  const input = {
    weights: [
      { evaluationType: "teammate", weight: 80 },
      { evaluationType: "baseline_inventory", weight: 20, sourcePeriodId: INV },
    ],
  };
  const options = { baseline_inventory: [{ id: INV, label: "Başlangıç" }], end_inventory: [] };

  it("saves the chosen inventory period with the weight", async () => {
    const deps = makeDeps({ listInventoryOptions: vi.fn(async () => options) });
    expect((await saveWeights(PERIOD_ID, input, deps)).ok).toBe(true);
    expect(deps.replaceWeights).toHaveBeenCalledWith(PERIOD_ID, [
      { period_id: PERIOD_ID, evaluation_type: "teammate", weight: 80, source_period_id: null },
      { period_id: PERIOD_ID, evaluation_type: "baseline_inventory", weight: 20, source_period_id: INV },
    ]);
  });

  it("refuses a period that is not one of the team's inventory periods of that kind", async () => {
    const deps = makeDeps({
      listInventoryOptions: vi.fn(async () => ({ baseline_inventory: [], end_inventory: [{ id: INV, label: "Bitiş" }] })),
    });
    expect(await saveWeights(PERIOD_ID, input, deps)).toEqual({ ok: false, message: INVENTORY_SOURCE_MESSAGES.invalid });
    expect(deps.replaceWeights).not.toHaveBeenCalled();
  });

  it("refuses a source on a non-inventory type", async () => {
    const deps = makeDeps({ listInventoryOptions: vi.fn(async () => options) });
    const bad = { weights: [{ evaluationType: "teammate", weight: 100, sourcePeriodId: INV }] };
    expect(await saveWeights(PERIOD_ID, bad, deps)).toEqual({ ok: false, message: INVENTORY_SOURCE_MESSAGES.onlyInventory });
  });

  it("refuses an inventory weight without a source period (test finding)", async () => {
    const deps = makeDeps();
    const none = { weights: [{ evaluationType: "end_inventory", weight: 100, sourcePeriodId: null }] };
    expect(await saveWeights(PERIOD_ID, none, deps)).toEqual({ ok: false, message: INVENTORY_SOURCE_MESSAGES.required });
    expect(deps.replaceWeights).not.toHaveBeenCalled();
  });
});
