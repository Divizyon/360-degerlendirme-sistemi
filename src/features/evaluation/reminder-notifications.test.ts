import { describe, expect, it } from "vitest";

import {
  buildReminderNotifications,
  formatReminderNotificationMessage,
} from "./reminder-notifications";

describe("reminder notifications (US 3.4.5 AC1)", () => {
  it("formats message with period title and remaining count", () => {
    expect(formatReminderNotificationMessage("Sprint 14", 3)).toBe(
      "Sprint 14 dönemi için 3 tamamlanmamış değerlendirme göreviniz bulunuyor.",
    );
  });

  it("excludes zero-remaining rows and sorts newest first", () => {
    const items = buildReminderNotifications([
      {
        id: "n-old",
        periodId: "p-1",
        periodTitle: "Sprint 13",
        remainingCount: 1,
        createdAt: "2026-12-06T08:00:00.000Z",
        readAt: null,
      },
      {
        id: "n-zero",
        periodId: "p-1",
        periodTitle: "Sprint 13",
        remainingCount: 0,
        createdAt: "2026-12-07T12:00:00.000Z",
        readAt: null,
      },
      {
        id: "n-new",
        periodId: "p-2",
        periodTitle: "Sprint 14",
        remainingCount: 4,
        createdAt: "2026-12-07T10:00:00.000Z",
        readAt: "2026-12-07T11:00:00.000Z",
      },
    ]);

    expect(items.map((item) => item.id)).toEqual(["n-new", "n-old"]);
    expect(items[0]).toMatchObject({
      remainingCount: 4,
      isRead: true,
      message:
        "Sprint 14 dönemi için 4 tamamlanmamış değerlendirme göreviniz bulunuyor.",
    });
  });
});
