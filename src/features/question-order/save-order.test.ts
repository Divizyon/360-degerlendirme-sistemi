import { describe, expect, it, vi } from "vitest";

import { moveItem, ORDER_MESSAGES, saveOrder, type PeriodOrderState, type SaveOrderDeps } from "./save-order";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const Q1 = "5eed3000-0000-4000-8000-000000000011";
const Q2 = "5eed3000-0000-4000-8000-000000000012";
const Q3 = "5eed3000-0000-4000-8000-000000000013";

function makeDeps(overrides: Partial<SaveOrderDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canEditQuestions: vi.fn(async () => true),
    getPeriodOrder: vi.fn(
      async (): Promise<PeriodOrderState | null> => ({ status: "draft", questionIds: [Q1, Q2, Q3], maxPosition: 3 }),
    ),
    setPosition: vi.fn(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  } satisfies SaveOrderDeps;
}

describe("saveOrder (AC1)", () => {
  it("parks above the current maximum, then writes 1..n", async () => {
    const deps = makeDeps();
    const result = await saveOrder(PERIOD_ID, { questionIds: [Q3, Q1, Q2] }, deps);

    expect(result).toEqual({ ok: true, data: { questionIds: [Q3, Q1, Q2] } });
    expect(vi.mocked(deps.setPosition).mock.calls).toEqual([
      [PERIOD_ID, Q3, 4],
      [PERIOD_ID, Q1, 5],
      [PERIOD_ID, Q2, 6],
      [PERIOD_ID, Q3, 1],
      [PERIOD_ID, Q1, 2],
      [PERIOD_ID, Q2, 3],
    ]);
  });

  it("refuses a list that is not exactly the period's questions", async () => {
    for (const questionIds of [[Q1, Q2], [Q1, Q2, Q3, "5eed3000-0000-4000-8000-000000000099"]]) {
      const deps = makeDeps();
      expect(await saveOrder(PERIOD_ID, { questionIds }, deps)).toEqual({ ok: false, message: ORDER_MESSAGES.stale });
      expect(deps.setPosition).not.toHaveBeenCalled();
    }
  });

  it("refuses duplicates and bad input", async () => {
    expect(await saveOrder(PERIOD_ID, { questionIds: [Q1, Q1, Q2] }, makeDeps())).toEqual({
      ok: false,
      message: ORDER_MESSAGES.invalid,
    });
    expect(await saveOrder(PERIOD_ID, { questionIds: [] }, makeDeps())).toEqual({
      ok: false,
      message: ORDER_MESSAGES.invalid,
    });
  });

  it("works only in a draft period", async () => {
    const deps = makeDeps({
      getPeriodOrder: vi.fn(async () => ({ status: "active" as const, questionIds: [Q1, Q2, Q3], maxPosition: 3 })),
    });
    expect(await saveOrder(PERIOD_ID, { questionIds: [Q1, Q2, Q3] }, deps)).toEqual({
      ok: false,
      message: ORDER_MESSAGES.periodNotDraft,
    });
  });

  it("checks the session and permission first", async () => {
    const noUser = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await saveOrder(PERIOD_ID, { questionIds: [Q1] }, noUser)).toEqual({
      ok: false,
      message: ORDER_MESSAGES.notSignedIn,
    });
    expect(noUser.getPeriodOrder).not.toHaveBeenCalled();
    expect(
      await saveOrder(PERIOD_ID, { questionIds: [Q1] }, makeDeps({ canEditQuestions: vi.fn(async () => false) })),
    ).toEqual({ ok: false, message: ORDER_MESSAGES.forbidden });
  });

  it("logs a database error and shows a generic message", async () => {
    const deps = makeDeps({
      setPosition: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    expect(await saveOrder(PERIOD_ID, { questionIds: [Q2, Q1, Q3] }, deps)).toEqual({
      ok: false,
      message: ORDER_MESSAGES.saveFailed,
    });
    expect(deps.logError).toHaveBeenCalled();
  });
});

describe("moveItem", () => {
  it("moves an item and leaves the input unchanged", () => {
    const items = ["a", "b", "c", "d"];
    expect(moveItem(items, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(items, 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(moveItem(items, 1, 9)).toEqual(items);
    expect(items).toEqual(["a", "b", "c", "d"]);
  });
});
