import { describe, expect, it } from "vitest";

import type { AssignedEvaluationItem, EvaluationTaskStatus } from "./assigned-evaluations";
import {
  buildStatusTabs,
  filterCurrentTasks,
  selectStatusFilter,
  statusFilterHref,
  statusFilterQuery,
} from "./current-status-filter";
import { pastPeriodHref, type PastPeriod } from "./past-periods";

function task(id: string, status: EvaluationTaskStatus): AssignedEvaluationItem {
  return {
    id,
    rateeName: `Kişi ${id}`,
    relation: "teammate",
    relationLabel: "Akran",
    periodId: "p9",
    periodTitle: "Sprint 9",
    periodStatus: "active",
    periodEndsAt: "2026-12-21T15:00:00Z",
    periodStartsAt: null,
    completedAt: null,
    status,
    statusLabel: status,
    progress: null,
  } as AssignedEvaluationItem;
}

const items = [task("a", "submitted"), task("b", "assigned"), task("c", "draft"), task("d", "assigned")];

describe("buildStatusTabs", () => {
  it("counts each status, with Tümü first", () => {
    expect(buildStatusTabs(items)).toEqual([
      { filter: "all", label: "Tümü", count: 4 },
      { filter: "assigned", label: "Bekliyor", count: 2 },
      { filter: "draft", label: "Devam ediyor", count: 1 },
      { filter: "submitted", label: "Tamamlandı", count: 1 },
    ]);
  });

  it("adds Süresi geçti only when such a task exists", () => {
    expect(buildStatusTabs(items).some((tab) => tab.filter === "not_completed")).toBe(false);
    expect(buildStatusTabs([...items, task("e", "not_completed")]).at(-1)).toEqual({
      filter: "not_completed",
      label: "Süresi geçti",
      count: 1,
    });
  });
});

describe("selectStatusFilter", () => {
  const tabs = buildStatusTabs(items);

  it("reads the Turkish URL value", () => {
    expect(selectStatusFilter(tabs, "bekliyor")).toBe("assigned");
    expect(selectStatusFilter(tabs, "devam-ediyor")).toBe("draft");
    expect(selectStatusFilter(tabs, "tamamlandi")).toBe("submitted");
  });

  it("falls back to Tümü for a missing, broken, repeated or hidden value", () => {
    expect(selectStatusFilter(tabs, null)).toBe("all");
    expect(selectStatusFilter(tabs, "xyz")).toBe("all");
    expect(selectStatusFilter(tabs, ["bekliyor", "tamamlandi"])).toBe("all");
    // No expired task, so its tab is not shown and cannot be selected.
    expect(selectStatusFilter(tabs, "suresi-gecti")).toBe("all");
  });
});

describe("filterCurrentTasks", () => {
  it("puts open tasks first in Tümü, keeping order within a status", () => {
    const all = [...items, task("e", "not_completed")];
    expect(filterCurrentTasks(all, "all").map((item) => item.id)).toEqual(["b", "d", "c", "a", "e"]);
  });

  it("keeps only the chosen status", () => {
    expect(filterCurrentTasks(items, "assigned").map((item) => item.id)).toEqual(["b", "d"]);
    expect(filterCurrentTasks(items, "not_completed")).toEqual([]);
  });
});

describe("links keep both selections", () => {
  it("builds status links with the past period kept", () => {
    expect(statusFilterHref("all", null)).toBe("/degerlendirmelerim#gorevler");
    expect(statusFilterHref("draft", null)).toBe("/degerlendirmelerim?durum=devam-ediyor#gorevler");
    expect(statusFilterHref("submitted", "p2")).toBe("/degerlendirmelerim?durum=tamamlandi&donem=p2#gorevler");
    expect(statusFilterHref("all", "p2")).toBe("/degerlendirmelerim?donem=p2#gorevler");
  });

  it("keeps the status in past period links", () => {
    const periods = [{ periodId: "p3" }, { periodId: "p2" }] as PastPeriod[];
    expect(pastPeriodHref(periods, "p2", statusFilterQuery("assigned"))).toBe(
      "/degerlendirmelerim?durum=bekliyor&donem=p2#gecmis-donemler",
    );
    expect(pastPeriodHref(periods, "p3", statusFilterQuery("assigned"))).toBe(
      "/degerlendirmelerim?durum=bekliyor#gecmis-donemler",
    );
    // Without a status the link stays as before.
    expect(pastPeriodHref(periods, "p2", statusFilterQuery("all"))).toBe("/degerlendirmelerim?donem=p2#gecmis-donemler");
  });
});
