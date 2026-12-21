import { describe, expect, it } from "vitest";

import { groupPeriodsBySprint, summarizeStatusCounts } from "./group-periods";
import type { PeriodListItem } from "./load-period-list";

function makePeriod(overrides: Partial<PeriodListItem> = {}): PeriodListItem {
  return {
    id: "p-1",
    sprintId: 1,
    sprintName: "Sprint 1",
    teamName: "Ekip A",
    teamId: 10,
    startsAt: "2026-12-07T06:00:00Z",
    endsAt: "2026-12-11T15:00:00Z",
    originalEndsAt: "2026-12-11T15:00:00Z",
    source: "system",
    status: "published",
    ...overrides,
  };
}

describe("groupPeriodsBySprint", () => {
  it("groups by sprintId, sorts cards newest first, and sorts teams inside with Turkish locale", () => {
    const periods = [
      makePeriod({ id: "s1-z", sprintId: 1, sprintName: "Sprint 1", teamName: "Şahin", startsAt: "2026-12-07T06:00:00Z" }),
      makePeriod({ id: "s1-c", sprintId: 1, sprintName: "Sprint 1", teamName: "Çınar", startsAt: "2026-12-07T06:00:00Z" }),
      makePeriod({ id: "s1-a", sprintId: 1, sprintName: "Sprint 1", teamName: "Atlas", startsAt: "2026-12-08T06:00:00Z" }),
      makePeriod({ id: "s2-a", sprintId: 2, sprintName: "Sprint 2", teamName: "Ekip A", startsAt: "2026-12-14T06:00:00Z", endsAt: "2026-12-18T15:00:00Z", status: "closed" }),
      makePeriod({ id: "s3-a", sprintId: 3, sprintName: "Sprint 3", teamName: "Ekip A", startsAt: "2026-12-20T06:00:00Z", endsAt: "2026-12-22T20:59:00Z", status: "active" }),
    ];

    const grouped = groupPeriodsBySprint(periods);

    expect(grouped.sprintGroups.map((g) => g.sprintId)).toEqual([3, 2, 1]);
    expect(grouped.sprintGroups[2]!.periods.map((p) => p.teamName)).toEqual([
      "Atlas",
      "Çınar",
      "Şahin",
    ]);
    expect(grouped.standalonePeriods).toEqual([]);
  });

  it("separates standalone periods (sprintId null) and sorts them newest first", () => {
    const periods = [
      makePeriod({ id: "s1", sprintId: 1, sprintName: "Sprint 1" }),
      makePeriod({
        id: "inv-base",
        sprintId: null,
        teamId: null,
        teamName: "—",
        sprintName: "Başlangıç envanteri",
        source: "baseline_inventory",
        status: "published",
        startsAt: "2026-11-30T06:00:00Z",
        endsAt: "2026-12-01T15:00:00Z",
      }),
      makePeriod({
        id: "inv-end",
        sprintId: null,
        teamId: null,
        teamName: "—",
        sprintName: "Bitiş envanteri",
        source: "end_inventory",
        status: "active",
        startsAt: "2026-12-20T06:00:00Z",
        endsAt: "2026-12-22T20:59:00Z",
      }),
    ];

    const grouped = groupPeriodsBySprint(periods);

    expect(grouped.sprintGroups).toHaveLength(1);
    expect(grouped.standalonePeriods.map((p) => p.id)).toEqual(["inv-end", "inv-base"]);
    expect(grouped.standaloneStatusCounts).toEqual([
      { status: "published", count: 1 },
      { status: "active", count: 1 },
    ]);
  });

  it("computes earliest start, latest end, and weighted completion excluding drafts", () => {
    const periods = [
      makePeriod({
        id: "a",
        sprintId: 10,
        sprintName: "Sprint 10",
        teamName: "Ekip A",
        startsAt: "2026-12-07T06:00:00Z",
        endsAt: "2026-12-11T15:00:00Z",
        status: "published",
      }),
      makePeriod({
        id: "b",
        sprintId: 10,
        sprintName: "Sprint 10",
        teamName: "Ekip B",
        startsAt: "2026-12-08T06:00:00Z",
        endsAt: "2026-12-13T15:00:00Z",
        status: "active",
      }),
      makePeriod({
        id: "c",
        sprintId: 10,
        sprintName: "Sprint 10",
        teamName: "Ekip C",
        startsAt: "2026-12-06T06:00:00Z",
        endsAt: "2026-12-12T15:00:00Z",
        status: "draft",
      }),
    ];

    const grouped = groupPeriodsBySprint(periods, {
      a: { assigned: 8, completed: 8 },
      b: { assigned: 2, completed: 0 },
      c: { assigned: 100, completed: 0 }, // draft must be excluded
    });

    const card = grouped.sprintGroups[0]!;
    expect(card.earliestStartsAt).toBe("2026-12-06T06:00:00Z");
    expect(card.latestStartsAt).toBe("2026-12-08T06:00:00Z");
    expect(card.latestEndsAt).toBe("2026-12-13T15:00:00Z");
    // (8 + 0) / (8 + 2) = 80%
    expect(card.completionPercent).toBe(80);
    expect(card.statusCounts).toEqual([
      { status: "published", count: 1 },
      { status: "active", count: 1 },
      { status: "draft", count: 1 },
    ]);
  });

  it("returns null completionPercent when tasks are empty or only drafts exist", () => {
    const draftOnly = [makePeriod({ id: "d", sprintId: 4, status: "draft" })];
    expect(
      groupPeriodsBySprint(draftOnly, { d: { assigned: 10, completed: 5 } }).sprintGroups[0]!
        .completionPercent,
    ).toBeNull();

    const noTasks = [makePeriod({ id: "a", sprintId: 5, status: "active" })];
    expect(
      groupPeriodsBySprint(noTasks, { a: { assigned: 0, completed: 0 } }).sprintGroups[0]!
        .completionPercent,
    ).toBeNull();
    expect(groupPeriodsBySprint(noTasks, undefined).sprintGroups[0]!.completionPercent).toBeNull();
  });

  it("omits empty groups when called on already filtered periods", () => {
    const filtered = [makePeriod({ id: "only-s2", sprintId: 2, sprintName: "Sprint 2" })];
    const grouped = groupPeriodsBySprint(filtered);

    expect(grouped.sprintGroups).toHaveLength(1);
    expect(grouped.sprintGroups[0]!.sprintId).toBe(2);
    expect(grouped.standalonePeriods).toHaveLength(0);
    expect(summarizeStatusCounts([])).toEqual([]);
  });
});
