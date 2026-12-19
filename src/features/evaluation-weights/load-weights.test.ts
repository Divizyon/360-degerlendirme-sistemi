import { describe, expect, it, vi } from "vitest";

import { loadWeights, type LoadWeightsDeps } from "./load-weights";
import { WEIGHT_MESSAGES } from "./save-weights";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";

function makeDeps(overrides: Partial<LoadWeightsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canReadWeights: vi.fn(async () => true),
    canEditWeights: vi.fn(async () => true),
    getPeriod: vi.fn(
      async (): Promise<unknown> => ({ id: PERIOD_ID, title: "Sprint 3", status: "draft", result_status: null }),
    ),
    listWeights: vi.fn(
      async (): Promise<unknown> => [
        { evaluation_type: "mentor", weight: "50" },
        { evaluation_type: "self", weight: 50 },
      ],
    ),
    listInventoryPeriods: vi.fn(async (): Promise<unknown> => []),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadWeights", () => {
  it("returns the period, the saved weights in type order and editable", async () => {
    expect(await loadWeights(PERIOD_ID, makeDeps())).toEqual({
      ok: true,
      data: {
        period: { id: PERIOD_ID, title: "Sprint 3" },
        saved: [
          { evaluationType: "self", weight: 50, sourcePeriodId: null },
          { evaluationType: "mentor", weight: 50, sourcePeriodId: null },
        ],
        editable: true,
        lockedMessage: null,
        saveRecalculates: false,
        inventoryOptions: { baseline_inventory: [], end_inventory: [] },
      },
    });
  });

  it("stays editable in an active period and says saving recalculates the scores", async () => {
    const deps = makeDeps({
      getPeriod: vi.fn(
        async (): Promise<unknown> => ({ id: PERIOD_ID, title: null, status: "active", result_status: "calculated" }),
      ),
    });
    const result = await loadWeights(PERIOD_ID, deps);
    expect(result.ok && result.data).toMatchObject({ editable: true, lockedMessage: null, saveRecalculates: true });
  });

  it("is read-only once the results are published", async () => {
    const deps = makeDeps({
      getPeriod: vi.fn(
        async (): Promise<unknown> => ({ id: PERIOD_ID, title: null, status: "closed", result_status: "published" }),
      ),
    });
    const result = await loadWeights(PERIOD_ID, deps);
    expect(result.ok && result.data).toMatchObject({
      editable: false,
      lockedMessage: "Sonuçlar yayımlandı, ağırlıklar kilitli.",
    });
  });

  it("is read-only without edit permission", async () => {
    const result = await loadWeights(PERIOD_ID, makeDeps({ canEditWeights: vi.fn(async () => false) }));
    expect(result.ok && result.data.editable).toBe(false);
  });

  it("refuses without a session or read permission", async () => {
    expect(await loadWeights(PERIOD_ID, makeDeps({ getUserId: vi.fn(async () => null) }))).toEqual({
      ok: false,
      message: WEIGHT_MESSAGES.notSignedIn,
    });
    const deps = makeDeps({ canReadWeights: vi.fn(async () => false) });
    expect(await loadWeights(PERIOD_ID, deps)).toEqual({ ok: false, message: WEIGHT_MESSAGES.forbidden });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("reports a missing or invalid period as not found", async () => {
    const notFound = { ok: false, message: WEIGHT_MESSAGES.periodNotFound };
    expect(await loadWeights("abc", makeDeps())).toEqual(notFound);
    expect(await loadWeights(PERIOD_ID, makeDeps({ getPeriod: vi.fn(async () => null) }))).toEqual(notFound);
  });

  it("returns a generic message and logs when the data is broken", async () => {
    const deps = makeDeps({ listWeights: vi.fn(async (): Promise<unknown> => [{ evaluation_type: "x" }]) });
    expect(await loadWeights(PERIOD_ID, deps)).toEqual({ ok: false, message: WEIGHT_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalled();
  });
});

describe("loadWeights inventory sources (Efe rev25b, karar #94)", () => {
  it("lists the team's inventory periods and returns the chosen source", async () => {
    const listInventoryPeriods = vi.fn(
      async (): Promise<unknown> => [
        { id: "inv-b", title: "Başlangıç", source: "baseline_inventory", status: "closed", starts_at: "2026-09-01" },
        { id: "inv-e", title: "Bitiş", source: "end_inventory", status: "active", starts_at: "2026-12-01" },
      ],
    );
    const result = await loadWeights(
      PERIOD_ID,
      makeDeps({
        getPeriod: vi.fn(async (): Promise<unknown> => ({ id: PERIOD_ID, title: "S", status: "closed", result_status: "pending", team_id: 7 })),
        listWeights: vi.fn(async (): Promise<unknown> => [
          { evaluation_type: "baseline_inventory", weight: 100, source_period_id: "inv-b" },
        ]),
        listInventoryPeriods,
      }),
    );
    expect(listInventoryPeriods).toHaveBeenCalledWith(7);
    expect(result.ok && result.data.saved).toEqual([{ evaluationType: "baseline_inventory", weight: 100, sourcePeriodId: "inv-b" }]);
    expect(result.ok && result.data.inventoryOptions).toEqual({
      baseline_inventory: [{ id: "inv-b", label: "Başlangıç" }],
      end_inventory: [{ id: "inv-e", label: "Bitiş (henüz kapanmadı)" }],
    });
  });

  it("does not read inventory periods for a period without a team", async () => {
    const deps = makeDeps();
    await loadWeights(PERIOD_ID, deps);
    expect(deps.listInventoryPeriods).not.toHaveBeenCalled();
  });
});
