import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./my-results-data", () => ({
  // Yayımlanma sırası: Sprint 1 daha sonra yayımlandı.
  getMyResultPeriodsData: vi.fn(async () => ({ ok: true, data: [{ id: "s1", title: "Sprint 1" }, { id: "s2", title: "Sprint 2" }] })),
}));
const endDates = vi.hoisted(() => vi.fn());
vi.mock("./my-progress-data", () => ({ loadPeriodEndDates: endDates }));
vi.mock("./my-period-scores-data", () => ({
  getMyOverallScoresData: vi.fn(async (id: string) => ({ ok: true, data: { status: "scored", score: id === "s1" ? 3.2 : 3.5 } })),
}));

import { getMyScoreTrendData } from "./my-score-trend-data";

describe("getMyScoreTrendData", () => {
  it("follows the order of the sprints, not of publication", async () => {
    endDates.mockResolvedValue([
      { id: "s1", endsAt: "2026-11-30T20:59:00Z" },
      { id: "s2", endsAt: "2026-12-14T20:59:00Z" },
    ]);
    const result = await getMyScoreTrendData();
    expect(result.ok && result.data.points.map(({ title, change }) => [title, change])).toEqual([
      ["Sprint 1", null],
      ["Sprint 2", 0.3],
    ]);
    expect(result.ok && result.data.latestPeriodId).toBe("s2");
  });

  it("returns a message instead of a wrong order when the dates cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    endDates.mockRejectedValue(new Error("db"));
    expect((await getMyScoreTrendData()).ok).toBe(false);
  });
});
