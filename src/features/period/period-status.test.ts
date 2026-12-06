import { describe, expect, it } from "vitest";

import { PERIOD_DISPLAY_STATUSES, PERIOD_STATUS_META } from "@/lib/status-labels";

import {
  EDITABLE_DB_STATUS,
  getPeriodListStatusMeta,
  isEditablePeriodStatus,
  isValidPeriodStatusCombination,
  periodStatusFilter,
  toPeriodListStatus,
  UNKNOWN_PERIOD_STATUS,
} from "./period-status";

const VALID = [
  ["draft", "pending", "draft"],
  ["active", "pending", "active"],
  ["closed", "pending", "closed"],
  ["closed", "approved", "approved"],
  ["closed", "published", "published"],
] as const;

const INVALID = [
  ["draft", "approved"],
  ["draft", "published"],
  ["active", "approved"],
  ["active", "published"],
  ["archived", "pending"],
  ["closed", "unknown"],
  ["open", "pending"],
  ["", ""],
] as const;

describe("isValidPeriodStatusCombination", () => {
  it.each(VALID)("allows %s + %s", (status, resultStatus) => {
    expect(isValidPeriodStatusCombination(status, resultStatus)).toBe(true);
  });

  it.each(INVALID)("rejects %j + %j", (status, resultStatus) => {
    expect(isValidPeriodStatusCombination(status, resultStatus)).toBe(false);
  });
});

describe("toPeriodListStatus", () => {
  it.each(VALID)("%s + %s -> %s", (status, resultStatus, expected) => {
    expect(toPeriodListStatus(status, resultStatus)).toBe(expected);
  });

  it.each(INVALID)("%j + %j -> unknown (does not throw)", (status, resultStatus) => {
    expect(toPeriodListStatus(status, resultStatus)).toBe(UNKNOWN_PERIOD_STATUS);
  });
});

describe("getPeriodListStatusMeta", () => {
  it("uses the shared label and badge for every shared status", () => {
    for (const status of PERIOD_DISPLAY_STATUSES) {
      expect(getPeriodListStatusMeta(status)).toEqual(PERIOD_STATUS_META[status]);
    }
  });

  it("shows unknown as a neutral 'Bilinmiyor' badge", () => {
    expect(getPeriodListStatusMeta(UNKNOWN_PERIOD_STATUS)).toEqual({
      label: "Bilinmiyor",
      variant: "neutral",
    });
  });
});

describe("periodStatusFilter", () => {
  it("maps every status back to the database columns", () => {
    expect(periodStatusFilter("draft")).toEqual({ status: "draft" });
    expect(periodStatusFilter("active")).toEqual({ status: "active" });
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

  it("round-trips through toPeriodListStatus", () => {
    for (const periodStatus of PERIOD_DISPLAY_STATUSES) {
      const { status, result_status } = periodStatusFilter(periodStatus);
      expect(toPeriodListStatus(status, result_status ?? "pending")).toBe(periodStatus);
    }
  });
});

describe("isEditablePeriodStatus", () => {
  it("allows editing and deleting drafts only", () => {
    const statuses = [...PERIOD_DISPLAY_STATUSES, UNKNOWN_PERIOD_STATUS] as const;
    expect(statuses.filter(isEditablePeriodStatus)).toEqual(["draft"]);
  });

  it("never allows it for an unknown status (bad data)", () => {
    expect(isEditablePeriodStatus(UNKNOWN_PERIOD_STATUS)).toBe(false);
  });

  it("means the same status as the database value the queries filter on", () => {
    expect(toPeriodListStatus(EDITABLE_DB_STATUS, "pending")).toBe("draft");
  });
});
