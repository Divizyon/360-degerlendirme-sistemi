import { describe, expect, it } from "vitest";

import {
  ASSIGNMENT_STATUS_META,
  assignmentStatusLabel,
  derivePeriodDisplayStatus,
  getPeriodStatusMeta,
  isPeriodDisplayStatus,
  PERIOD_DISPLAY_STATUSES,
  PERIOD_STATUS_META,
} from "./status-labels";
import { SYSTEM_MESSAGES } from "./system-messages";

describe("PERIOD_STATUS_META", () => {
  it("defines label and badge variant for all 5 period lifecycle statuses", () => {
    expect(PERIOD_DISPLAY_STATUSES).toEqual([
      "draft",
      "active",
      "closed",
      "approved",
      "published",
    ]);

    expect(PERIOD_STATUS_META).toEqual({
      draft: { label: "Taslak", variant: "neutral" },
      active: { label: "Açık", variant: "success" },
      closed: {
        label: "Kapandı",
        variant: "neutral",
        className:
          "bg-[color-mix(in_srgb,var(--text-secondary)_12%,var(--bg-page))] text-[var(--text-secondary)]",
      },
      approved: { label: "Onaylandı", variant: "warning" },
      published: { label: "Yayımlandı", variant: "info" },
    });
  });

  it("gives closed a distinct tone from draft while keeping other statuses unchanged", () => {
    const draft = getPeriodStatusMeta("draft");
    const closed = getPeriodStatusMeta("closed");

    expect(closed.className).toBeDefined();
    expect(draft.className).toBeUndefined();
    expect(closed.className).not.toBe(draft.className);
    expect(getPeriodStatusMeta("active").className).toBeUndefined();
    expect(getPeriodStatusMeta("approved").className).toBeUndefined();
    expect(getPeriodStatusMeta("published").className).toBeUndefined();
  });

  it("returns matching metadata via getPeriodStatusMeta", () => {
    expect(getPeriodStatusMeta("approved")).toEqual({
      label: "Onaylandı",
      variant: "warning",
    });
    expect(getPeriodStatusMeta("published")).toEqual({
      label: "Yayımlandı",
      variant: "info",
    });
  });
});

describe("derivePeriodDisplayStatus", () => {
  it("keeps draft and active regardless of result_status", () => {
    expect(derivePeriodDisplayStatus("draft", "pending")).toBe("draft");
    expect(derivePeriodDisplayStatus("active", "pending")).toBe("active");
    expect(derivePeriodDisplayStatus("draft", "approved")).toBe("draft");
  });

  it("maps closed periods using result_status", () => {
    expect(derivePeriodDisplayStatus("closed", "pending")).toBe("closed");
    expect(derivePeriodDisplayStatus("closed", "approved")).toBe("approved");
    expect(derivePeriodDisplayStatus("closed", "published")).toBe("published");
  });
});

describe("isPeriodDisplayStatus", () => {
  it("accepts known statuses and rejects unknown values", () => {
    for (const status of PERIOD_DISPLAY_STATUSES) {
      expect(isPeriodDisplayStatus(status)).toBe(true);
    }
    expect(isPeriodDisplayStatus("unknown")).toBe(false);
    expect(isPeriodDisplayStatus("")).toBe(false);
  });
});

describe("SYSTEM_MESSAGES", () => {
  it("exposes exact Turkish system state messages", () => {
    expect(SYSTEM_MESSAGES.noEvaluation).toBe("Değerlendirme yok");
    expect(SYSTEM_MESSAGES.insufficientResponses).toBe("Yeterli yanıt yok");
    expect(SYSTEM_MESSAGES.noAssignments).toBe("Atama yok");
    expect(SYSTEM_MESSAGES.resultsVisibleWhenPublished).toBe(
      "Sonuçlar dönem yayımlanınca görünür.",
    );
  });
});

describe("ASSIGNMENT_STATUS_META (Tasarım Uyum 10)", () => {
  it("keeps the DB values and shows the PO's names and badge colors (AC1, AC2)", () => {
    expect(ASSIGNMENT_STATUS_META).toEqual({
      pending: { label: "Bekliyor", variant: "neutral" },
      draft: { label: "Devam ediyor", variant: "warning" },
      completed: { label: "Tamamlandı", variant: "success" },
      not_completed: { label: "Süresi geçti", variant: "error" },
    });
  });
});

describe("assignmentStatusLabel", () => {
  it("adds answered/total questions to a task in progress (AC3)", () => {
    expect(assignmentStatusLabel("draft", { answered: 3, total: 8 })).toBe("Devam ediyor (3/8 soru)");
  });

  it("shows the name alone when progress is unknown or the task is not in progress", () => {
    expect(assignmentStatusLabel("draft")).toBe("Devam ediyor");
    expect(assignmentStatusLabel("draft", { answered: 0, total: 0 })).toBe("Devam ediyor");
    expect(assignmentStatusLabel("pending", { answered: 0, total: 8 })).toBe("Bekliyor");
    expect(assignmentStatusLabel("completed", { answered: 8, total: 8 })).toBe("Tamamlandı");
    expect(assignmentStatusLabel("not_completed")).toBe("Süresi geçti");
  });

  it("keeps the answered count between 0 and the total", () => {
    expect(assignmentStatusLabel("draft", { answered: 9, total: 8 })).toBe("Devam ediyor (8/8 soru)");
    expect(assignmentStatusLabel("draft", { answered: -1, total: 8 })).toBe("Devam ediyor (0/8 soru)");
  });
});
