import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  buildAssignedEvaluations,
  deriveEvaluationTaskStatus,
  formatEvaluationDeadline,
  loadAssignedEvaluations,
  type RawAssignmentRow,
} from "./assigned-evaluations";

function makeRow(overrides: Partial<RawAssignmentRow> = {}): RawAssignmentRow {
  return {
    id: "asgn-1",
    raterId: "user-1",
    rateeId: "user-2",
    rateeName: "Ayşe Yılmaz",
    raterType: "teammate",
    status: "pending",
    removedAt: null,
    hasDraftResponses: false,
    periodId: "period-1",
    periodTitle: "Sprint 12",
    periodStatus: "active",
    periodEndsAt: "2026-12-20T15:00:00.000Z",
    ...overrides,
  };
}

describe("deriveEvaluationTaskStatus", () => {
  it("maps completed assignments to submitted (Gönderildi)", () => {
    expect(deriveEvaluationTaskStatus("completed", false)).toBe("submitted");
    expect(deriveEvaluationTaskStatus("completed", true)).toBe("submitted");
  });

  it("maps pending assignments with responses to draft (Taslak)", () => {
    expect(deriveEvaluationTaskStatus("pending", true)).toBe("draft");
  });

  it("maps pending assignments without responses to assigned (Atandı)", () => {
    expect(deriveEvaluationTaskStatus("pending", false)).toBe("assigned");
  });
});

describe("buildAssignedEvaluations", () => {
  it("excludes assignments belonging to other users (AC1)", () => {
    const rows = [
      makeRow({ id: "mine", raterId: "user-1", rateeName: "Benim Görevim" }),
      makeRow({ id: "other", raterId: "user-99", rateeName: "Başkasının Görevi" }),
      makeRow({ id: "unassigned", raterId: null, rateeName: "Sahipsiz" }),
    ];

    const summary = buildAssignedEvaluations(rows, "user-1");

    expect(summary.totalCount).toBe(1);
    expect(summary.items.map((item) => item.id)).toEqual(["mine"]);
  });

  it("excludes assignments from draft periods (AC5)", () => {
    const rows = [
      makeRow({ id: "active-task", periodStatus: "active" }),
      makeRow({ id: "closed-task", periodStatus: "closed" }),
      makeRow({ id: "draft-task", periodStatus: "draft" }),
    ];

    const summary = buildAssignedEvaluations(rows, "user-1");

    expect(summary.totalCount).toBe(2);
    expect(summary.items.map((item) => item.id)).not.toContain("draft-task");
  });

  it("excludes removed assignments and keeps non-removed ones", () => {
    const rows = [
      makeRow({ id: "active-1", removedAt: null, status: "pending" }),
      makeRow({ id: "active-2", removedAt: undefined, status: "completed" }),
      makeRow({
        id: "removed-pending",
        removedAt: "2026-12-06T12:00:00.000Z",
        status: "pending",
      }),
      makeRow({
        id: "removed-completed",
        removedAt: "2026-12-06T13:00:00.000Z",
        status: "completed",
      }),
    ];

    const summary = buildAssignedEvaluations(rows, "user-1");

    expect(summary.totalCount).toBe(2);
    expect(summary.completedCount).toBe(1);
    expect(summary.items.map((item) => item.id)).toEqual(["active-1", "active-2"]);
  });

  it("maps evaluatee name, relation label, deadline, and Turkish statuses (AC2, AC3)", () => {
    const rows = [
      makeRow({
        id: "t-assigned",
        raterType: "self",
        rateeName: "Yusuf Taşçı",
        status: "pending",
        hasDraftResponses: false,
      }),
      makeRow({
        id: "t-draft",
        raterType: "mentor",
        rateeName: "Deniz Kaya",
        status: "pending",
        hasDraftResponses: true,
      }),
      makeRow({
        id: "t-submitted",
        raterType: "program_team",
        rateeName: "Efe Çamlıtepe",
        status: "completed",
        hasDraftResponses: true,
      }),
    ];

    const summary = buildAssignedEvaluations(rows, "user-1");

    const byId = Object.fromEntries(summary.items.map((item) => [item.id, item]));
    expect(byId["t-assigned"]).toMatchObject({
      rateeName: "Yusuf Taşçı",
      relationLabel: "Öz değerlendirme",
      status: "assigned",
      statusLabel: "Atandı",
      periodEndsAt: "2026-12-20T15:00:00.000Z",
    });
    expect(byId["t-draft"]).toMatchObject({
      rateeName: "Deniz Kaya",
      relationLabel: "Mentor",
      status: "draft",
      statusLabel: "Taslak",
    });
    expect(byId["t-submitted"]).toMatchObject({
      rateeName: "Efe Çamlıtepe",
      relationLabel: "Program ekibi",
      status: "submitted",
      statusLabel: "Gönderildi",
    });
  });

  it("computes completed and total counts accurately (AC4)", () => {
    const rows = [
      makeRow({ id: "1", status: "completed" }),
      makeRow({ id: "2", status: "completed" }),
      makeRow({ id: "3", status: "completed" }),
      makeRow({ id: "4", status: "pending", hasDraftResponses: true }),
      makeRow({ id: "5", status: "pending", hasDraftResponses: false }),
      makeRow({ id: "6", status: "pending", hasDraftResponses: false }),
      // Draft period row must not count toward total or completed.
      makeRow({ id: "7", status: "completed", periodStatus: "draft" }),
    ];

    const summary = buildAssignedEvaluations(rows, "user-1");

    expect(summary.completedCount).toBe(3);
    expect(summary.totalCount).toBe(6);
  });

  it("places pending/draft tasks before submitted ones and orders by deadline", () => {
    const rows = [
      makeRow({
        id: "done-early",
        status: "completed",
        periodEndsAt: "2026-12-10T10:00:00.000Z",
      }),
      makeRow({
        id: "todo-late",
        status: "pending",
        periodEndsAt: "2026-12-25T10:00:00.000Z",
      }),
      makeRow({
        id: "todo-early",
        status: "pending",
        periodEndsAt: "2026-12-12T10:00:00.000Z",
      }),
    ];

    const summary = buildAssignedEvaluations(rows, "user-1");

    expect(summary.items.map((item) => item.id)).toEqual([
      "todo-early",
      "todo-late",
      "done-early",
    ]);
  });

  it("falls back cleanly when rateeName or periodTitle is missing", () => {
    const summary = buildAssignedEvaluations(
      [makeRow({ rateeName: null, periodTitle: "   " })],
      "user-1",
    );

    expect(summary.items[0]).toMatchObject({
      rateeName: "Bilinmeyen katılımcı",
      periodTitle: "Değerlendirme dönemi",
    });
  });
});

describe("formatEvaluationDeadline", () => {
  it("formats UTC ISO timestamps in Turkey time (UTC+3)", () => {
    expect(formatEvaluationDeadline("2026-12-20T15:30:00.000Z")).toBe("20.12.2026 18:30");
  });

  it("returns raw string if date is invalid", () => {
    expect(formatEvaluationDeadline("not-a-date")).toBe("not-a-date");
  });
});

describe("loadAssignedEvaluations", () => {
  it("returns notSignedIn when user is signed out", async () => {
    const fetchAssignmentsForRater = vi.fn();

    const result = await loadAssignedEvaluations({
      getCurrentUser: async () => ({ status: "signed-out" }),
      fetchAssignmentsForRater,
    });

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.notSignedIn });
    expect(fetchAssignmentsForRater).not.toHaveBeenCalled();
  });

  it("returns noRole when user has no role in this app", async () => {
    const fetchAssignmentsForRater = vi.fn();

    const result = await loadAssignedEvaluations({
      getCurrentUser: async () => ({ status: "no-role", id: "user-1" }),
      fetchAssignmentsForRater,
    });

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.noRole });
    expect(fetchAssignmentsForRater).not.toHaveBeenCalled();
  });

  it("fetches only for the signed-in user and returns filtered summary", async () => {
    const fetchAssignmentsForRater = vi.fn(async () => [
      makeRow({ id: "a1", raterId: "user-1", status: "completed" }),
      makeRow({ id: "a2", raterId: "user-2", status: "pending" }),
    ]);

    const result = await loadAssignedEvaluations({
      getCurrentUser: async () => ({
        status: "ok",
        user: { id: "user-1", role: "katilimci" },
      }),
      fetchAssignmentsForRater,
    });

    expect(fetchAssignmentsForRater).toHaveBeenCalledWith("user-1");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.completedCount).toBe(1);
      expect(result.data.totalCount).toBe(1);
      expect(result.data.items.map((i) => i.id)).toEqual(["a1"]);
    }
  });

  it("returns a Turkish error message when fetching fails unexpectedly", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await loadAssignedEvaluations({
      getCurrentUser: async () => ({
        status: "ok",
        user: { id: "user-1", role: "katilimci" },
      }),
      fetchAssignmentsForRater: async () => {
        throw new Error("DB down");
      },
    });

    expect(result).toEqual({
      ok: false,
      message: "Değerlendirme görevleri yüklenemedi. Lütfen tekrar deneyin.",
    });
    consoleSpy.mockRestore();
  });
});
