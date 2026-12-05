import { describe, expect, it } from "vitest";

import {
  isPeriodStatus,
  PERIOD_STATUS_BADGE_VARIANTS,
  PERIOD_STATUS_LABELS,
  PERIOD_STATUSES,
  periodStatusFilter,
  toPeriodStatus,
} from "./period-status";

describe("toPeriodStatus", () => {
  it.each([
    ["draft", "pending", "draft"],
    ["active", "pending", "open"],
    ["closed", "pending", "closed"],
    ["closed", "approved", "approved"],
    ["closed", "published", "published"],
  ] as const)("%s + %s -> %s", (status, resultStatus, expected) => {
    expect(toPeriodStatus(status, resultStatus)).toBe(expected);
  });

  it.each([
    ["active", "approved"],
    ["draft", "published"],
    ["archived", "pending"],
    ["closed", "unknown"],
  ])("throws for an unexpected combination: %s + %s", (status, resultStatus) => {
    expect(() => toPeriodStatus(status, resultStatus)).toThrow();
  });
});

describe("periodStatusFilter", () => {
  it("maps every status back to the database columns", () => {
    expect(periodStatusFilter("draft")).toEqual({ status: "draft" });
    expect(periodStatusFilter("open")).toEqual({ status: "active" });
    expect(periodStatusFilter("closed")).toEqual({
      status: "closed",
      result_status: "pending",
    });
    expect(periodStatusFilter("approved")).toEqual({
      status: "closed",
      result_status: "approved",
    });
    expect(periodStatusFilter("published")).toEqual({
      status: "closed",
      result_status: "published",
    });
  });

  it("round-trips through toPeriodStatus", () => {
    for (const periodStatus of PERIOD_STATUSES) {
      const { status, result_status } = periodStatusFilter(periodStatus);
      expect(toPeriodStatus(status, result_status ?? "pending")).toBe(periodStatus);
    }
  });
});

describe("labels and badges", () => {
  it("has Turkish labels for every status", () => {
    expect(PERIOD_STATUS_LABELS).toEqual({
      draft: "Taslak",
      open: "Açık",
      closed: "Kapandı",
      approved: "Onaylandı",
      published: "Yayımlandı",
    });
  });

  it("uses only existing, non-link badge variants until colors are decided", () => {
    expect(PERIOD_STATUS_BADGE_VARIANTS).toEqual({
      draft: "outline",
      open: "default",
      closed: "secondary",
      approved: "outline",
      published: "secondary",
    });
    for (const status of PERIOD_STATUSES) {
      // "link" looks clickable, "ghost" is too faint.
      expect(["link", "ghost"]).not.toContain(PERIOD_STATUS_BADGE_VARIANTS[status]);
    }
  });

  it("recognises only the five statuses", () => {
    expect(isPeriodStatus("open")).toBe(true);
    expect(isPeriodStatus("active")).toBe(false);
    expect(isPeriodStatus("")).toBe(false);
  });
});
