import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ActionResult } from "@/lib/action-result";

import type { MyPeriodResultView, MyResultPeriodListItem } from "./load-my-results";

const mocks = vi.hoisted(() => ({
  getMyResultPeriodsData: vi.fn<() => Promise<ActionResult<MyResultPeriodListItem[]>>>(),
  getMyPeriodResultsData: vi.fn<(periodId: string) => Promise<ActionResult<MyPeriodResultView>>>(),
}));

vi.mock("server-only", () => ({}));

vi.mock("./my-results-data", () => ({
  getMyResultPeriodsData: mocks.getMyResultPeriodsData,
  getMyPeriodResultsData: mocks.getMyPeriodResultsData,
}));

import { getMyProgressData } from "./my-progress-data";

const PERIODS: MyResultPeriodListItem[] = [
  { id: "00000000-0000-4000-8000-000000000006", title: "Dönem 6" },
  { id: "00000000-0000-4000-8000-000000000005", title: "Dönem 5" },
  { id: "00000000-0000-4000-8000-000000000004", title: "Dönem 4" },
  { id: "00000000-0000-4000-8000-000000000003", title: "Dönem 3" },
  { id: "00000000-0000-4000-8000-000000000002", title: "Dönem 2" },
  { id: "00000000-0000-4000-8000-000000000001", title: "Dönem 1" },
];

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
});
