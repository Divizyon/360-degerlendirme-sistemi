import { describe, expect, it } from "vitest";

import {
  buildPeriodTimeline,
  countPeriodsByStatus,
  countPeriodsEndingThisMonth,
  formatDayRange,
  formatMonthYear,
  istanbulDay,
  periodDurationDays,
} from "./period-overview";

// 18 Dec 2026, 10:00 in Turkey.
const NOW = new Date("2026-12-18T07:00:00Z");

function period(id: string, startsAt: string, endsAt: string, status: "draft" | "active" | "closed" = "active") {
  return { id, startsAt, endsAt, status };
}

describe("istanbulDay", () => {
  it("uses the Turkey calendar day", () => {
    // 22:30 UTC is already the next day in Turkey.
    expect(istanbulDay("2026-12-17T22:30:00Z")).toBe("2026-12-18");
    expect(istanbulDay("not a date")).toBeNull();
  });
});

describe("countPeriodsByStatus", () => {
  it("counts every status and starts missing ones at 0", () => {
    const counts = countPeriodsByStatus([
      { status: "active" },
      { status: "draft" },
      { status: "draft" },
      { status: "unknown" },
    ]);
    expect(counts).toEqual({ draft: 2, active: 1, closed: 0, approved: 0, published: 0, unknown: 1 });
  });
});

describe("countPeriodsEndingThisMonth", () => {
  it("counts non-draft periods that end in the current Turkey month", () => {
    const periods = [
      period("a", "2026-12-01T06:00:00Z", "2026-12-10T15:00:00Z", "closed"),
      period("b", "2026-12-14T07:00:00Z", "2026-12-21T15:00:00Z", "active"),
      period("c", "2026-12-20T07:00:00Z", "2026-12-28T15:00:00Z", "draft"),
      period("d", "2026-11-01T07:00:00Z", "2026-11-30T21:30:00Z", "closed"), // 1 Dec 00:30 in Turkey
      period("e", "2026-11-01T07:00:00Z", "2026-11-20T15:00:00Z", "closed"),
    ];
    expect(countPeriodsEndingThisMonth(periods, NOW)).toBe(3);
  });
});

describe("periodDurationDays", () => {
  it("counts calendar days between start and end", () => {
    expect(periodDurationDays({ startsAt: "2026-12-14T07:00:00Z", endsAt: "2026-12-21T15:00:00Z" })).toBe(7);
    expect(periodDurationDays({ startsAt: "2026-12-14T07:00:00Z", endsAt: "2026-12-14T15:00:00Z" })).toBe(0);
    expect(periodDurationDays({ startsAt: "x", endsAt: "2026-12-14T15:00:00Z" })).toBeNull();
  });
});

describe("buildPeriodTimeline", () => {
  it("builds a 14-day window with today at index 6", () => {
    const timeline = buildPeriodTimeline([], NOW);
    expect(timeline.days).toHaveLength(14);
    expect(timeline.days[0]).toEqual({ date: "2026-12-12", dayOfMonth: 12, isToday: false });
    expect(timeline.days[6]).toEqual({ date: "2026-12-18", dayOfMonth: 18, isToday: true });
    expect(timeline.days[13].date).toBe("2026-12-25");
    expect(timeline.todayIndex).toBe(6);
  });

  it("keeps overlapping periods, clipped to the window, in input order", () => {
    const inside = period("inside", "2026-12-14T07:00:00Z", "2026-12-21T15:00:00Z");
    const leftClipped = period("left", "2026-12-01T07:00:00Z", "2026-12-13T15:00:00Z", "closed");
    const rightClipped = period("right", "2026-12-24T07:00:00Z", "2027-01-10T15:00:00Z", "draft");
    const before = period("before", "2026-11-01T07:00:00Z", "2026-12-11T15:00:00Z", "closed");
    const after = period("after", "2026-12-26T07:00:00Z", "2026-12-30T15:00:00Z", "draft");
    const invalid = period("invalid", "x", "2026-12-20T15:00:00Z");

    const { rows } = buildPeriodTimeline([inside, leftClipped, rightClipped, before, after, invalid], NOW);

    expect(rows.map((row) => [row.period.id, row.startIndex, row.endIndex])).toEqual([
      ["inside", 2, 9],
      ["left", 0, 1],
      ["right", 12, 13],
    ]);
  });

  it("treats an end before the start as a one-day bar", () => {
    const { rows } = buildPeriodTimeline([period("odd", "2026-12-18T07:00:00Z", "2026-12-15T07:00:00Z")], NOW);
    expect(rows[0]).toMatchObject({ startIndex: 6, endIndex: 6 });
  });
});

describe("formatMonthYear / formatDayRange", () => {
  it("writes Turkish month names", () => {
    expect(formatMonthYear(NOW)).toBe("Aralık 2026");
    expect(formatDayRange("2026-12-12", "2026-12-25")).toBe("12 – 25 Aralık 2026");
    expect(formatDayRange("2026-12-28", "2027-01-10")).toBe("28 Aralık 2026 – 10 Ocak 2027");
  });
});
