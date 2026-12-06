import { describe, expect, it } from "vitest";

import {
  EDITABLE_DB_STATUS,
  isEditablePeriodStatus,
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

  it("maps each status to its Design Rules section 6 badge variant", () => {
    expect(PERIOD_STATUS_BADGE_VARIANTS).toEqual({
      draft: "neutral",
      open: "success",
      closed: "neutral",
      approved: "neutral",
      published: "info",
    });
  });

  it("allows editing and deleting drafts only", () => {
    expect(PERIOD_STATUSES.filter(isEditablePeriodStatus)).toEqual(["draft"]);
    // The database value means the same status.
    expect(toPeriodStatus(EDITABLE_DB_STATUS, "pending")).toBe("draft");
  });

  it("recognises only the five statuses", () => {
    expect(isPeriodStatus("open")).toBe(true);
    expect(isPeriodStatus("active")).toBe(false);
    expect(isPeriodStatus("")).toBe(false);
  });
});
