import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ActionResult } from "@/lib/action-result";

import type { MyPeriodResultView, MyResultPeriodListItem } from "./load-my-results";

const mocks = vi.hoisted(() => ({
  getMyResultPeriodsData: vi.fn<() => Promise<ActionResult<MyResultPeriodListItem[]>>>(),
  getMyPeriodResultsData: vi.fn<(periodId: string) => Promise<ActionResult<MyPeriodResultView>>>(),
  rpc: vi.fn(),
  from: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("./my-results-data", () => ({
  getMyResultPeriodsData: mocks.getMyResultPeriodsData,
  getMyPeriodResultsData: mocks.getMyPeriodResultsData,
}));

// Supabase is faked: rpc() serves get_my_baseline_competency_scores, from() the
// competency names. check() passes the data through like the real helper.
vi.mock("./supabase-deps", () => ({
  lazyClient: () => async () => ({
    schema: () => ({ rpc: mocks.rpc, from: mocks.from }),
  }),
  check: ({ data, error }: { data: unknown; error: unknown }) => {
    if (error) throw new Error("database error");
    return data;
  },
  logTo: () => mocks.logError,
}));

import { BASELINE_INVENTORY_TITLE } from "./my-baseline-inventory";
import { getMyProgressData } from "./my-progress-data";

const BASELINE_ID = "00000000-0000-4000-8000-0000000000aa";

function competencyQuery(rows: { id: string; name: string }[]) {
  return { select: () => ({ in: async () => ({ data: rows, error: null }) }) };
}

function periodEndQuery(rows: { id: string; ends_at: string }[] | null) {
  return {
    select: () => ({
      in: async () => (rows ? { data: rows, error: null } : { data: null, error: { message: "boom" } }),
    }),
  };
}


const PERIODS: MyResultPeriodListItem[] = [
  { id: "00000000-0000-4000-8000-000000000006", title: "Dönem 6" },
  { id: "00000000-0000-4000-8000-000000000005", title: "Dönem 5" },
  { id: "00000000-0000-4000-8000-000000000004", title: "Dönem 4" },
  { id: "00000000-0000-4000-8000-000000000003", title: "Dönem 3" },
  { id: "00000000-0000-4000-8000-000000000002", title: "Dönem 2" },
  { id: "00000000-0000-4000-8000-000000000001", title: "Dönem 1" },
];

const PERIOD_ENDS = PERIODS.map(({ id }, index) => ({
  id,
  ends_at: `2026-0${PERIODS.length - index}-15T20:59:00Z`,
}));

function periodView(id: string): MyPeriodResultView {
  return { period: { id, title: id }, competencies: [] };
}

describe("getMyProgressData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMyResultPeriodsData.mockResolvedValue({ ok: true, data: PERIODS });
    mocks.getMyPeriodResultsData.mockImplementation(async (periodId) => ({
      ok: true,
      data: periodView(periodId),
    }));
    // No inventory scores unless a test says otherwise.
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    // Period end dates follow the list order (Dönem 6 newest) unless a test says otherwise.
    mocks.from.mockImplementation((table: string) =>
      table === "periods" ? periodEndQuery(PERIOD_ENDS) : competencyQuery([]),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("drops invalid, unlisted, and duplicate ids, sorts selected periods oldest first, and defaults an invalid relation to self", async () => {
    const result = await getMyProgressData(
      [
        PERIODS[0]!.id,
        "not-a-period-id",
        PERIODS[2]!.id,
        "00000000-0000-4000-8000-000000000099",
        PERIODS[2]!.id,
        PERIODS[1]!.id,
      ],
      "not-a-relation",
    );

    if (!result.ok) throw new Error(result.message);
    expect(result.data.selectedIds).toEqual([PERIODS[2]!.id, PERIODS[1]!.id, PERIODS[0]!.id]);
    expect(result.data.relation).toBe("self");
    expect(result.data.progress?.periods.map(({ id }) => id)).toEqual(result.data.selectedIds);
    expect(mocks.getMyResultPeriodsData).toHaveBeenCalledOnce();
    expect(mocks.getMyPeriodResultsData.mock.calls.map(([id]) => id)).toEqual(result.data.selectedIds);
  });

  it("warns for more than five selected periods without loading period results", async () => {
    const result = await getMyProgressData(PERIODS.map(({ id }) => id), "self");

    if (!result.ok) throw new Error(result.message);
    expect(result.data.tooManySelected).toBe(true);
    expect(result.data.progress).toBeNull();
    expect(mocks.getMyPeriodResultsData).toHaveBeenCalledTimes(0);
    expect(mocks.getMyPeriodResultsData.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it("loads the selected participant result periods through the existing loaders only", async () => {
    const selectedIds = [PERIODS[4]!.id, PERIODS[1]!.id];
    const result = await getMyProgressData(selectedIds, "self");

    if (!result.ok) throw new Error(result.message);
    expect(result.data.selectedIds).toEqual([PERIODS[4]!.id, PERIODS[1]!.id]);
    expect(mocks.getMyResultPeriodsData).toHaveBeenCalledOnce();
    expect(mocks.getMyPeriodResultsData).toHaveBeenCalledTimes(2);
    // The page data layer has no all-participant score RPC; it delegates to the
    // signed-in user's published-period loaders rather than get_period_scores.
    expect(result.data.progress).toBeDefined();
  });

  describe("Başlangıç Envanteri (AC1)", () => {
    beforeEach(() => {
      mocks.rpc.mockResolvedValue({
        data: [
          { period_id: BASELINE_ID, competency_id: "c1", avg_score: 2.5 },
          { period_id: BASELINE_ID, competency_id: "c2", avg_score: null },
        ],
        error: null,
      });
      mocks.from.mockImplementation((table: string) =>
        table === "periods" ? periodEndQuery(PERIOD_ENDS) : competencyQuery([{ id: "c1", name: "İletişim" }]),
      );
    });

    it("lists the inventory once, as the oldest choice", async () => {
      mocks.getMyResultPeriodsData.mockResolvedValue({
        ok: true,
        data: [...PERIODS, { id: BASELINE_ID, title: "Envanter dönemi" }],
      });
      const result = await getMyProgressData([], "self");

      if (!result.ok) throw new Error(result.message);
      expect(mocks.rpc).toHaveBeenCalledWith("get_my_baseline_competency_scores");
      expect(result.data.periods.filter(({ id }) => id === BASELINE_ID)).toEqual([
        { id: BASELINE_ID, title: BASELINE_INVENTORY_TITLE },
      ]);
      expect(result.data.periods.at(-1)?.id).toBe(BASELINE_ID);
    });

    it("compares the inventory with a period without loading it as a result period", async () => {
      const result = await getMyProgressData([PERIODS[0]!.id, BASELINE_ID], "teammate");

      if (!result.ok) throw new Error(result.message);
      expect(result.data.selectedIds).toEqual([BASELINE_ID, PERIODS[0]!.id]);
      expect(result.data.progress?.periods[0]).toEqual({ id: BASELINE_ID, title: BASELINE_INVENTORY_TITLE });
      expect(result.data.progress?.rows.map((row) => row.competencyName)).toEqual(["İletişim"]);
      expect(mocks.getMyPeriodResultsData.mock.calls.map(([id]) => id)).toEqual([PERIODS[0]!.id]);
    });

    it("still shows the result periods when the inventory cannot be read", async () => {
      mocks.rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
      const result = await getMyProgressData([], "self");

      if (!result.ok) throw new Error(result.message);
      expect(result.data.periods).toEqual(PERIODS);
      expect(mocks.logError).toHaveBeenCalledOnce();
    });

    it("fails the page when the inventory competency names cannot be read", async () => {
      mocks.from.mockImplementation((table: string) =>
        table === "periods"
          ? periodEndQuery(PERIOD_ENDS)
          : { select: () => ({ in: async () => ({ data: null, error: { message: "boom" } }) }) },
      );
      const result = await getMyProgressData([PERIODS[0]!.id, BASELINE_ID], "self");

      expect(result.ok).toBe(false);
    });
  });

  describe("period order (B-20)", () => {
    it("orders the chosen periods by period end, not by publication", async () => {
      // Dönem 3 was re-published after a correction, so the shared list puts it first.
      mocks.getMyResultPeriodsData.mockResolvedValue({
        ok: true,
        data: [PERIODS[3]!, ...PERIODS.filter((_, index) => index !== 3)],
      });
      const result = await getMyProgressData([PERIODS[3]!.id, PERIODS[1]!.id, PERIODS[5]!.id], "self");

      if (!result.ok) throw new Error(result.message);
      expect(result.data.periods.map(({ id }) => id)).toEqual(PERIODS.map(({ id }) => id));
      expect(result.data.selectedIds).toEqual([PERIODS[5]!.id, PERIODS[3]!.id, PERIODS[1]!.id]);
      expect(result.data.progress?.periods.map(({ id }) => id)).toEqual(result.data.selectedIds);
    });

    it("fails the page when the period end dates cannot be read", async () => {
      mocks.from.mockImplementation((table: string) =>
        table === "periods" ? periodEndQuery(null) : competencyQuery([]),
      );
      const result = await getMyProgressData([PERIODS[0]!.id, PERIODS[1]!.id], "self");

      expect(result.ok).toBe(false);
      expect(mocks.getMyPeriodResultsData).not.toHaveBeenCalled();
    });
  });
});
