import { describe, expect, it } from "vitest";

import {
  countDeletionImpact,
  countDeletionImpactByPeriod,
  deletionWarningText,
  isDeleteBlocked,
  isDeleteConfirmationMatch,
  needsStrongDeleteConfirmation,
} from "./delete-period-impact";

describe("countDeletionImpact", () => {
  it("counts every task and the sent or started ones as answered", () => {
    expect(
      countDeletionImpact([
        { status: "completed" },
        { status: "draft" },
        { status: "pending" },
        { status: "not_completed" },
      ]),
    ).toEqual({ assignmentCount: 4, answeredCount: 2 });
    expect(countDeletionImpact([])).toEqual({ assignmentCount: 0, answeredCount: 0 });
  });

  it("groups by period", () => {
    expect(
      countDeletionImpactByPeriod([
        { periodId: "a", status: "completed" },
        { periodId: "a", status: "pending" },
        { periodId: "b", status: "draft" },
      ]),
    ).toEqual({ a: { assignmentCount: 2, answeredCount: 1 }, b: { assignmentCount: 1, answeredCount: 1 } });
  });
});

describe("needsStrongDeleteConfirmation", () => {
  it("is off for a draft only", () => {
    expect(needsStrongDeleteConfirmation("draft")).toBe(false);
    for (const status of ["active", "closed", "approved", "published"]) {
      expect(needsStrongDeleteConfirmation(status)).toBe(true);
    }
  });
});

describe("deletionWarningText", () => {
  it("names the real counts", () => {
    expect(deletionWarningText({ assignmentCount: 118, answeredCount: 40 })).toBe(
      "Bu dönem başlamış. Silinirse 118 atama ve 40 yanıtlı form kalıcı olarak gider; geri alınamaz.",
    );
  });
});

describe("isDeleteBlocked", () => {
  it("keeps the strong delete disabled until the name is typed", () => {
    const confirm = { name: "Divizyon Günlüğü" };
    expect(isDeleteBlocked(confirm, "")).toBe(true);
    expect(isDeleteBlocked(confirm, "Divizyon Günlü")).toBe(true);
    expect(isDeleteBlocked(confirm, "Divizyon Günlüğü")).toBe(false);
  });

  it("never blocks a draft's simple dialog", () => {
    expect(isDeleteBlocked(undefined, "")).toBe(false);
  });
});

describe("isDeleteConfirmationMatch", () => {
  it("needs the exact name, ignoring extra spaces", () => {
    expect(isDeleteConfirmationMatch("", "Divizyon Günlüğü")).toBe(false);
    expect(isDeleteConfirmationMatch("Divizyon", "Divizyon Günlüğü")).toBe(false);
    expect(isDeleteConfirmationMatch("divizyon günlüğü", "Divizyon Günlüğü")).toBe(false);
    expect(isDeleteConfirmationMatch("  Divizyon   Günlüğü ", "Divizyon Günlüğü")).toBe(true);
    expect(isDeleteConfirmationMatch("", "  ")).toBe(false);
  });
});
