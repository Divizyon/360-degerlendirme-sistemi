import { describe, expect, it } from "vitest";

import { PARTICIPANT_RATER_TYPES } from "@/lib/rater-types";

import {
  buildReminderNotifications,
  formatNotificationDeadline,
  formatNotificationPeriodTitle,
  formatNotificationRaterTypes,
  formatPeriodStartedNotification,
  formatReminderNotification,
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

describe("reminder notifications (US 3.4.5 AC1, US 8.2.1)", () => {
  it("formats normal-day reminder with hourglass emoji, deadline, and deterministic rotating templates", () => {
    const endsAt = "2026-12-23T15:00:00.000Z";
    const day1Morning = new Date("2026-12-17T06:00:00.000Z");
    const day1Evening = new Date("2026-12-17T18:00:00.000Z");
    const day2 = new Date("2026-12-18T10:00:00.000Z");
    const day3 = new Date("2026-12-19T10:00:00.000Z");
    const day4 = new Date("2026-12-20T10:00:00.000Z");
    const day5 = new Date("2026-12-21T10:00:00.000Z");

    const first = formatReminderNotification({
      periodTitle: "Sprint 5",
      raterTypes: ["self", "teammate"],
      pendingCount: 3,
      endsAt,
      now: day1Morning,
    });
    const firstSameDay = formatReminderNotification({
      periodTitle: "Sprint 5",
      raterTypes: ["self", "teammate"],
      pendingCount: 3,
      endsAt,
      now: day1Evening,
    });

    expect(first).toEqual(firstSameDay);
    expect(first).toMatchObject({
      emoji: "⏳",
      title: "Sprint 5 için hatırlatma",
      deadlineText: "Son gün: 23 Aralık, 18:00",
      actionLabel: "Değerlendirmelere devam et",
    });

    const cycleMessages = [day1Morning, day2, day3, day4].map(
      (now) =>
        formatReminderNotification({
          periodTitle: "Sprint 5",
          raterTypes: ["self", "teammate"],
          pendingCount: 3,
          endsAt,
          now,
        }).message,
    );

    expect(new Set(cycleMessages)).toEqual(
      new Set([
        "Hâlâ 3 değerlendirme seni bekliyor: kendin ve ekip arkadaşların.",
        "Unutma, 3 değerlendirmen kaldı: kendin ve ekip arkadaşların.",
        "Az kaldı! 3 değerlendirme daha: kendin ve ekip arkadaşların.",
        "Bir göz atmaya ne dersin? 3 değerlendirme seni bekliyor: kendin ve ekip arkadaşların.",
      ]),
    );
    expect(
      formatReminderNotification({
        periodTitle: "Sprint 5",
        raterTypes: ["self", "teammate"],
        pendingCount: 3,
        endsAt,
        now: day5,
      }).message,
    ).toBe(cycleMessages[0]);

    expect(
      formatReminderNotification({
        periodTitle: "  ",
        raterTypes: ["self"],
        pendingCount: 1,
        endsAt: null,
        now: day1Morning,
      }),
    ).toMatchObject({
      emoji: "⏳",
      title: "Hatırlatma",
      deadlineText: null,
    });
  });

  it("formats due-today reminder with alarm emoji, hour-only deadline, and Istanbul midnight boundary", () => {
    const endsAt = "2026-12-23T15:00:00.000Z"; // 23 Aralık 18:00 Istanbul

    // 22 Aralık 23:30 Istanbul -> normal gün
    const beforeIstanbulMidnight = new Date("2026-12-22T20:30:00.000Z");
    expect(
      formatReminderNotification({
        periodTitle: "Sprint 5",
        raterTypes: ["self"],
        pendingCount: 2,
        endsAt,
        now: beforeIstanbulMidnight,
      }),
    ).toMatchObject({
      emoji: "⏳",
      title: "Sprint 5 için hatırlatma",
      deadlineText: "Son gün: 23 Aralık, 18:00",
    });

    // 23 Aralık 00:30 Istanbul -> son gün
    const afterIstanbulMidnight = new Date("2026-12-22T21:30:00.000Z");
    const dueTodayResult = formatReminderNotification({
      periodTitle: "Sprint 5",
      raterTypes: ["self"],
      pendingCount: 2,
      endsAt,
      now: afterIstanbulMidnight,
    });

    expect(dueTodayResult).toMatchObject({
      emoji: "⏰",
      title: "Sprint 5 için bugün son gün",
      deadlineText: "Son saat: 18:00",
      actionLabel: "Değerlendirmelere devam et",
    });

    // Ardışık iki son gün tarihinde her iki son gün kalıbı da döner
    const altDueDay = formatReminderNotification({
      periodTitle: "Sprint 5",
      raterTypes: ["self"],
      pendingCount: 2,
      endsAt: "2026-12-24T15:00:00.000Z",
      now: new Date("2026-12-24T10:00:00.000Z"),
    });
    expect(new Set([dueTodayResult.message, altDueDay.message])).toEqual(
      new Set([
        "Son saatler! 2 değerlendirme seni bekliyor: kendin.",
        "Bugün son gün, 2 değerlendirmen kaldı: kendin.",
      ]),
    );

    expect(
      formatReminderNotification({
        periodTitle: null,
        raterTypes: ["self"],
        pendingCount: 1,
        endsAt,
        now: afterIstanbulMidnight,
      }).title,
    ).toBe("Bugün son gün");
  });

  it("formats reminder messages grammatically for 1, 2, and 3+ participant types", () => {
    const endsAt = "2026-12-23T15:00:00.000Z";
    const now = new Date("2026-12-17T06:00:00.000Z");

    const one = formatReminderNotification({
      periodTitle: "Sprint 5",
      raterTypes: ["self"],
      pendingCount: 1,
      endsAt,
      now,
    }).message;
    const two = formatReminderNotification({
      periodTitle: "Sprint 5",
      raterTypes: ["teammate", "member_to_mentor"],
      pendingCount: 2,
      endsAt,
      now,
    }).message;
    const four = formatReminderNotification({
      periodTitle: "Sprint 5",
      raterTypes: PARTICIPANT_RATER_TYPES,
      pendingCount: 5,
      endsAt,
      now,
    }).message;

    expect(one).toMatch(/^.+: kendin\.$/);
    expect(two).toMatch(/^.+: ekip arkadaşların ve mentorun\.$/);
    expect(four).toMatch(
      /^.+: kendin, ekip arkadaşların, mentorun ve program ekibi\.$/,
    );
  });

  it("excludes mentor and program_team assignments from participant reminders", () => {
    const summary = summarizePendingAssignments(
      [
        { periodId: "p-1", raterType: "mentor", status: "pending" },
        { periodId: "p-1", raterType: "program_team", status: "draft" },
        { periodId: "p-1", raterType: "self", status: "pending" },
        { periodId: "p-2", raterType: "mentor", status: "pending" },
        { periodId: "p-2", raterType: "program_team", status: "pending" },
      ],
      PARTICIPANT_RATER_TYPES,
    );

    expect(summary.get("p-1")).toEqual({ raterTypes: ["self"], pendingCount: 1 });
    expect(summary.has("p-2")).toBe(false);

    const now = new Date("2026-12-17T10:00:00.000Z");
    const items = buildReminderNotifications(
      [
        makeRow({
          id: "mentor-only",
          periodId: "p-mentor",
          kind: "reminder",
          periodStatus: "active",
          raterTypes: ["mentor"],
          pendingCount: 3,
          remainingCount: 3,
          createdAt: "2026-12-17T09:00:00.000Z",
        }),
        makeRow({
          id: "program-team-only",
          periodId: "p-pt",
          kind: "reminder",
          periodStatus: "active",
          raterTypes: ["program_team"],
          pendingCount: 2,
          remainingCount: 2,
          createdAt: "2026-12-17T09:00:00.000Z",
        }),
        makeRow({
          id: "mixed",
          periodId: "p-mixed",
          periodTitle: "Sprint 5",
          kind: "reminder",
          periodStatus: "active",
          raterTypes: ["mentor", "self"],
          pendingCount: 1,
          remainingCount: 99,
          createdAt: "2026-12-17T09:00:00.000Z",
        }),
      ],
      now,
    );

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe("mixed");
    expect(items[0].message).toContain(": kendin.");
    expect(items[0].message).not.toContain("ekibindeki üyeler");
  });

  it("hides reminder when period is not active, pendingCount is 0, or endsAt passed, and ignores remainingCount", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const items = buildReminderNotifications(
      [
        makeRow({
          id: "closed-period",
          periodId: "p-1",
          kind: "reminder",
          periodStatus: "closed",
          endsAt: "2026-12-25T15:00:00.000Z",
          raterTypes: ["self"],
          pendingCount: 2,
          remainingCount: 2,
          createdAt: "2026-12-17T10:00:00.000Z",
        }),
        makeRow({
          id: "draft-period",
          periodId: "p-2",
          kind: "reminder",
          periodStatus: "draft",
          raterTypes: ["self"],
          pendingCount: 2,
          remainingCount: 2,
          createdAt: "2026-12-17T10:00:00.000Z",
        }),
        makeRow({
          id: "no-pending",
          periodId: "p-3",
          kind: "reminder",
          periodStatus: "active",
          raterTypes: ["self"],
          pendingCount: 0,
          remainingCount: 4,
          createdAt: "2026-12-17T10:00:00.000Z",
        }),
        makeRow({
          id: "past-deadline",
          periodId: "p-4",
          kind: "reminder",
          periodStatus: "active",
          endsAt: "2026-12-20T11:59:59.000Z",
          raterTypes: ["self"],
          pendingCount: 2,
          remainingCount: 2,
          createdAt: "2026-12-17T10:00:00.000Z",
        }),
        makeRow({
          id: "live-count-wins",
          periodId: "p-5",
          periodTitle: "Sprint 14",
          kind: "reminder",
          periodStatus: "active",
          endsAt: "2026-12-23T15:00:00.000Z",
          raterTypes: ["self"],
          pendingCount: 2,
          remainingCount: 0,
          createdAt: "2026-12-17T10:00:00.000Z",
          readAt: "2026-12-17T11:00:00.000Z",
        }),
      ],
      now,
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: "live-count-wins",
      kind: "reminder",
      emoji: "⏳",
      title: "Sprint 14 için hatırlatma",
      remainingCount: 2,
      isRead: true,
      deadlineText: "Son gün: 23 Aralık, 18:00",
      actionLabel: "Değerlendirmelere devam et",
      href: "/degerlendirmelerim#gorevler",
    });
  });

  it("sorts reminder rows newest first", () => {
    const now = new Date("2026-12-17T12:00:00.000Z");
    const items = buildReminderNotifications(
      [
        makeRow({
          id: "n-old",
          periodId: "p-1",
          periodTitle: "Sprint 13",
          raterTypes: ["self"],
          pendingCount: 1,
          createdAt: "2026-12-06T08:00:00.000Z",
        }),
        makeRow({
          id: "n-new",
          periodId: "p-2",
          periodTitle: "Sprint 14",
          raterTypes: ["teammate"],
          pendingCount: 4,
          createdAt: "2026-12-07T10:00:00.000Z",
        }),
      ],
      now,
    );

    expect(items.map((item) => item.id)).toEqual(["n-new", "n-old"]);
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
      { periodId: "p-1", raterType: "progress_survey", status: "pending" },
      { periodId: "p-1", raterType: "member_to_lead", status: "draft" },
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
    const items = buildReminderNotifications(
      [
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
          periodStatus: "active",
          raterTypes: ["self"],
          pendingCount: 2,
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
      ],
      new Date("2026-12-18T12:00:00.000Z"),
    );

    expect(items.map((item) => item.id)).toEqual([
      "start-new",
      "reminder-mid",
      "start-old",
    ]);
  });

  it("formats notification period titles from explicit title or sprint and team (B-29)", () => {
    expect(
      formatNotificationPeriodTitle("  Özel Dönem  ", "Seed Sprint 3", "Divizyon Günlüğü"),
    ).toBe("Özel Dönem");
    expect(
      formatNotificationPeriodTitle(null, "Seed Sprint 3", "Divizyon Günlüğü"),
    ).toBe("Seed Sprint 3 – Divizyon Günlüğü");
    expect(
      formatNotificationPeriodTitle("   ", "Seed Sprint 3", "Divizyon Günlüğü"),
    ).toBe("Seed Sprint 3 – Divizyon Günlüğü");
    expect(formatNotificationPeriodTitle(null, "Seed Sprint 3", null)).toBe(
      "Seed Sprint 3",
    );
    expect(formatNotificationPeriodTitle(null, null, "Divizyon Günlüğü")).toBe(
      "Divizyon Günlüğü",
    );
    expect(formatNotificationPeriodTitle("  ", " ", null)).toBe("Değerlendirme dönemi");
  });

  it("includes resolved sprint and team title in period_started, reminder, and due-today headings (B-29)", () => {
    const resolvedTitle = formatNotificationPeriodTitle(
      null,
      "Seed Sprint 3",
      "Divizyon Günlüğü",
    );
    const fallbackTitle = formatNotificationPeriodTitle(null, null, null);

    expect(
      formatPeriodStartedNotification({
        periodTitle: resolvedTitle,
        raterTypes: ["self", "teammate"],
        pendingCount: 2,
        endsAt: "2026-12-23T15:00:00.000Z",
      }).title,
    ).toBe("Seed Sprint 3 – Divizyon Günlüğü dönemi başladı");

    expect(
      formatReminderNotification({
        periodTitle: resolvedTitle,
        raterTypes: ["self"],
        pendingCount: 1,
        endsAt: "2026-12-23T15:00:00.000Z",
        now: new Date("2026-12-18T10:00:00.000Z"),
      }).title,
    ).toBe("Seed Sprint 3 – Divizyon Günlüğü için hatırlatma");

    expect(
      formatReminderNotification({
        periodTitle: resolvedTitle,
        raterTypes: ["self"],
        pendingCount: 1,
        endsAt: "2026-12-23T15:00:00.000Z",
        now: new Date("2026-12-23T10:00:00.000Z"),
      }).title,
    ).toBe("Seed Sprint 3 – Divizyon Günlüğü için bugün son gün");

    expect(
      formatReminderNotification({
        periodTitle: fallbackTitle,
        raterTypes: ["self"],
        pendingCount: 1,
        endsAt: "2026-12-23T15:00:00.000Z",
        now: new Date("2026-12-18T10:00:00.000Z"),
      }).title,
    ).toBe("Değerlendirme dönemi için hatırlatma");
  });
});

describe("a period that ends at midnight", () => {
  it("is due on the day before, at 23:59", () => {
    const text = formatReminderNotification({
      periodTitle: "SPR-01",
      raterTypes: ["teammate"],
      pendingCount: 1,
      endsAt: "2026-12-31T21:00:00Z",
      now: new Date("2026-12-31T09:00:00Z"),
    });
    expect(text.title).toBe("SPR-01 için bugün son gün");
    expect(text.deadlineText).toBe("Son saat: 23:59");
    expect(formatNotificationDeadline("2026-12-31T21:00:00Z")).toBe("Son gün: 31 Aralık, 23:59");
  });
});
