import { describe, expect, it } from "vitest";

import {
  buildReminderNotifications,
  formatNotificationDeadline,
  formatNotificationRaterTypes,
  formatPeriodStartedNotification,
  formatReminderNotificationMessage,
  summarizePendingAssignments,
  type RawReminderNotificationRow,
} from "./reminder-notifications";

function makeRow(
  overrides: Partial<RawReminderNotificationRow> & Pick<RawReminderNotificationRow, "id" | "periodId" | "createdAt">,
): RawReminderNotificationRow {
  return {
    periodTitle: "Sprint 14",
    kind: "reminder",
    periodStatus: "active",
    endsAt: null,
    raterTypes: [],
    pendingCount: 0,
    remainingCount: 0,
    readAt: null,
    ...overrides,
  };
}

describe("reminder notifications (US 3.4.5 AC1)", () => {
  it("formats message with period title and remaining count", () => {
    expect(formatReminderNotificationMessage("Sprint 14", 3)).toBe(
      "Sprint 14 dönemi için 3 tamamlanmamış değerlendirme göreviniz bulunuyor.",
    );
  });

  it("excludes zero-remaining rows, keeps reminder fields, and sorts newest first", () => {
    const items = buildReminderNotifications([
      makeRow({
        id: "n-old",
        periodId: "p-1",
        periodTitle: "Sprint 13",
        remainingCount: 1,
        createdAt: "2026-12-06T08:00:00.000Z",
        readAt: null,
      }),
      makeRow({
        id: "n-zero",
        periodId: "p-1",
        periodTitle: "Sprint 13",
        remainingCount: 0,
        createdAt: "2026-12-07T12:00:00.000Z",
        readAt: null,
      }),
      makeRow({
        id: "n-new",
        periodId: "p-2",
        periodTitle: "Sprint 14",
        remainingCount: 4,
        createdAt: "2026-12-07T10:00:00.000Z",
        readAt: "2026-12-07T11:00:00.000Z",
      }),
    ]);

    expect(items.map((item) => item.id)).toEqual(["n-new", "n-old"]);
    expect(items[0]).toMatchObject({
      kind: "reminder",
      title: "Hatırlatma",
      emoji: null,
      remainingCount: 4,
      isRead: true,
      message:
        "Sprint 14 dönemi için 4 tamamlanmamış değerlendirme göreviniz bulunuyor.",
      deadlineText: null,
      actionLabel: "Değerlendirmelerime git",
      href: "/degerlendirmelerim#gorevler",
    });
  });

  it("still shows reminder rows when periodStatus is closed or endsAt has passed", () => {
    const items = buildReminderNotifications(
      [
        makeRow({
          id: "n-closed-period-reminder",
          periodId: "p-closed",
          periodTitle: "Sprint 12",
          kind: "reminder",
          periodStatus: "closed",
          endsAt: "2026-12-01T15:00:00.000Z",
          remainingCount: 2,
          createdAt: "2026-12-07T10:00:00.000Z",
        }),
      ],
      new Date("2026-12-17T12:00:00.000Z"),
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: "n-closed-period-reminder",
      kind: "reminder",
      remainingCount: 2,
      message:
        "Sprint 12 dönemi için 2 tamamlanmamış değerlendirme göreviniz bulunuyor.",
    });
  });
});

describe("period start notifications (US 8.1.1 AC2)", () => {
  it("formats 1, 2, and 3+ rater types in RATER_TYPES order without duplicates", () => {
    expect(formatNotificationRaterTypes(["self"])).toBe("kendin");
    expect(formatNotificationRaterTypes(["self", "teammate"])).toBe(
      "kendin ve ekip arkadaşların",
    );
    expect(
      formatNotificationRaterTypes(["self", "teammate", "member_to_mentor"]),
    ).toBe("kendin, ekip arkadaşların ve mentorun");
    expect(
      formatNotificationRaterTypes([
        "member_to_program_team",
        "self",
        "teammate",
        "self",
      ]),
    ).toBe("kendin, ekip arkadaşların ve program ekibi");
  });

  it("formats mentor and program team phrases", () => {
    expect(formatNotificationRaterTypes(["mentor"])).toBe("ekibindeki üyeler");
    expect(formatNotificationRaterTypes(["program_team"])).toBe("üyeler");
    expect(formatNotificationRaterTypes(["member_to_program_team"])).toBe(
      "program ekibi",
    );
  });

  it("formats deadline in Europe/Istanbul without leading zero on day", () => {
    expect(formatNotificationDeadline("2026-12-23T15:00:00.000Z")).toBe(
      "Son gün: 23 Aralık, 18:00",
    );
    expect(formatNotificationDeadline("2026-12-05T15:00:00.000Z")).toBe(
      "Son gün: 5 Aralık, 18:00",
    );
    expect(formatNotificationDeadline(null)).toBeNull();
  });

  it("formats period started notification with target copy and empty-title fallback", () => {
    expect(
      formatPeriodStartedNotification({
        periodTitle: "Sprint 5",
        raterTypes: ["self", "teammate", "member_to_mentor"],
        pendingCount: 4,
        endsAt: "2026-12-23T15:00:00.000Z",
      }),
    ).toEqual({
      title: "Sprint 5 dönemi başladı",
      emoji: "🚀",
      message:
        "4 değerlendirme seni bekliyor: kendin, ekip arkadaşların ve mentorun.",
      deadlineText: "Son gün: 23 Aralık, 18:00",
      actionLabel: "Değerlendirmelere başla",
    });

    expect(
      formatPeriodStartedNotification({
        periodTitle: "   ",
        raterTypes: ["mentor"],
        pendingCount: 2,
        endsAt: null,
      }),
    ).toMatchObject({
      title: "Yeni dönem başladı",
      deadlineText: null,
    });

    expect(
      formatPeriodStartedNotification({
        periodTitle: null,
        raterTypes: ["program_team"],
        pendingCount: 1,
        endsAt: null,
      }).title,
    ).toBe("Yeni dönem başladı");
  });

  it("uses role-specific body copy for mentor-only and program-team-only notifications", () => {
    expect(
      formatPeriodStartedNotification({
        periodTitle: "Sprint 5",
        raterTypes: ["mentor"],
        pendingCount: 3,
        endsAt: null,
      }).message,
    ).toBe("Ekibindeki 3 üyeyi değerlendirmen gerekiyor.");

    expect(
      formatPeriodStartedNotification({
        periodTitle: "Sprint 5",
        raterTypes: ["program_team"],
        pendingCount: 2,
        endsAt: null,
      }).message,
    ).toBe("2 üyeyi değerlendirmen gerekiyor.");

    expect(
      formatPeriodStartedNotification({
        periodTitle: "Sprint 5",
        raterTypes: ["self", "teammate"],
        pendingCount: 3,
        endsAt: null,
      }).message,
    ).toBe("3 değerlendirme seni bekliyor: kendin ve ekip arkadaşların.");

    expect(
      formatPeriodStartedNotification({
        periodTitle: "Sprint 5",
        raterTypes: ["mentor", "self"],
        pendingCount: 2,
        endsAt: null,
      }).message,
    ).toBe("2 değerlendirme seni bekliyor: kendin ve ekibindeki üyeler.");
  });

  it("shows period_started even when remainingCount is null", () => {
    const now = new Date("2026-12-17T12:00:00.000Z");
    const items = buildReminderNotifications(
      [
        makeRow({
          id: "n-start",
          periodId: "p-5",
          periodTitle: "Sprint 5",
          kind: "period_started",
          periodStatus: "active",
          endsAt: "2026-12-23T15:00:00.000Z",
          raterTypes: ["self", "teammate", "member_to_mentor"],
          pendingCount: 4,
          remainingCount: null,
          createdAt: "2026-12-17T10:00:00.000Z",
        }),
      ],
      now,
    );

    expect(items).toEqual([
      {
        id: "n-start",
        periodId: "p-5",
        periodTitle: "Sprint 5",
        kind: "period_started",
        title: "Sprint 5 dönemi başladı",
        emoji: "🚀",
        remainingCount: 4,
        message:
          "4 değerlendirme seni bekliyor: kendin, ekip arkadaşların ve mentorun.",
        deadlineText: "Son gün: 23 Aralık, 18:00",
        actionLabel: "Değerlendirmelere başla",
        href: "/degerlendirmelerim#gorevler",
        createdAt: "2026-12-17T10:00:00.000Z",
        isRead: false,
      },
    ]);
  });

  it("hides period_started when endsAt has passed and shows when future or null", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const items = buildReminderNotifications(
      [
        makeRow({
          id: "expired",
          periodId: "p-1",
          kind: "period_started",
          periodStatus: "active",
          endsAt: "2026-12-20T11:59:59.000Z",
          raterTypes: ["self"],
          pendingCount: 1,
          remainingCount: null,
          createdAt: "2026-12-17T10:00:00.000Z",
        }),
        makeRow({
          id: "future",
          periodId: "p-2",
          kind: "period_started",
          periodStatus: "active",
          endsAt: "2026-12-20T12:00:01.000Z",
          raterTypes: ["self"],
          pendingCount: 1,
          remainingCount: null,
          createdAt: "2026-12-17T11:00:00.000Z",
        }),
        makeRow({
          id: "no-deadline",
          periodId: "p-3",
          kind: "period_started",
          periodStatus: "active",
          endsAt: null,
          raterTypes: ["teammate"],
          pendingCount: 2,
          remainingCount: null,
          createdAt: "2026-12-17T09:00:00.000Z",
        }),
      ],
      now,
    );

    expect(items.map((item) => item.id)).toEqual(["future", "no-deadline"]);
  });

  it("summarizes only pending and draft assignments with known rater types per period", () => {
    const summary = summarizePendingAssignments([
      { periodId: "p-1", raterType: "teammate", status: "completed" },
      { periodId: "p-1", raterType: "member_to_mentor", status: "not_completed" },
      { periodId: "p-1", raterType: "self", status: "pending" },
      { periodId: "p-1", raterType: "self", status: "draft" },
      { periodId: "p-1", raterType: "unknown_type", status: "pending" },
      { periodId: "p-2", raterType: "mentor", status: "draft" },
      { periodId: "p-2", raterType: "program_team", status: "pending" },
      { periodId: "p-3", raterType: "self", status: "completed" },
    ]);

    expect(summary.get("p-1")).toEqual({
      raterTypes: ["self"],
      pendingCount: 2,
    });
    expect(summary.get("p-2")).toEqual({
      raterTypes: ["mentor", "program_team"],
      pendingCount: 2,
    });
    expect(summary.has("p-3")).toBe(false);
  });

  it("hides period_started when period is not active, raterTypes is empty, or pendingCount is 0", () => {
    const items = buildReminderNotifications([
      makeRow({
        id: "closed-period",
        periodId: "p-1",
        kind: "period_started",
        periodStatus: "closed",
        raterTypes: ["self"],
        pendingCount: 1,
        remainingCount: null,
        createdAt: "2026-12-17T10:00:00.000Z",
      }),
      makeRow({
        id: "draft-period",
        periodId: "p-2",
        kind: "period_started",
        periodStatus: "draft",
        raterTypes: ["self"],
        pendingCount: 1,
        remainingCount: null,
        createdAt: "2026-12-17T10:00:00.000Z",
      }),
      makeRow({
        id: "null-status",
        periodId: "p-3",
        kind: "period_started",
        periodStatus: null,
        raterTypes: ["self"],
        pendingCount: 1,
        remainingCount: null,
        createdAt: "2026-12-17T10:00:00.000Z",
      }),
      makeRow({
        id: "no-types",
        periodId: "p-4",
        kind: "period_started",
        periodStatus: "active",
        raterTypes: [],
        pendingCount: 2,
        remainingCount: null,
        createdAt: "2026-12-17T10:00:00.000Z",
      }),
      makeRow({
        id: "all-done",
        periodId: "p-5",
        kind: "period_started",
        periodStatus: "active",
        raterTypes: ["self"],
        pendingCount: 0,
        remainingCount: null,
        createdAt: "2026-12-17T10:00:00.000Z",
      }),
    ]);

    expect(items).toEqual([]);
  });

  it("sorts mixed reminder and period_started notifications newest first", () => {
    const items = buildReminderNotifications([
      makeRow({
        id: "start-old",
        periodId: "p-1",
        periodTitle: "Sprint 4",
        kind: "period_started",
        periodStatus: "active",
        raterTypes: ["self"],
        pendingCount: 1,
        remainingCount: null,
        createdAt: "2026-12-10T09:00:00.000Z",
      }),
      makeRow({
        id: "reminder-mid",
        periodId: "p-1",
        periodTitle: "Sprint 4",
        kind: "reminder",
        remainingCount: 2,
        createdAt: "2026-12-12T09:00:00.000Z",
      }),
      makeRow({
        id: "start-new",
        periodId: "p-2",
        periodTitle: "Sprint 5",
        kind: "period_started",
        periodStatus: "active",
        raterTypes: ["mentor"],
        pendingCount: 3,
        remainingCount: null,
        createdAt: "2026-12-17T09:00:00.000Z",
      }),
    ]);

    expect(items.map((item) => item.id)).toEqual([
      "start-new",
      "reminder-mid",
      "start-old",
    ]);
  });
});
