import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReminderNotificationsBanner } from "./notifications-banner";
import type { ReminderNotificationItem } from "./reminder-notifications";

const PERIOD_STARTED_ITEM: ReminderNotificationItem = {
  id: "n-start",
  periodId: "p-5",
  periodTitle: "Sprint 5",
  kind: "period_started",
  title: "Sprint 5 dönemi başladı",
  emoji: "🚀",
  remainingCount: 4,
  message: "4 değerlendirme seni bekliyor: kendin, ekip arkadaşların ve mentorun.",
  deadlineText: "Son gün: 23 Aralık, 18:00",
  actionLabel: "Değerlendirmelere başla",
  href: "/degerlendirmelerim#gorevler",
  createdAt: "2026-12-17T10:00:00.000Z",
  isRead: false,
};

const REMINDER_ITEM: ReminderNotificationItem = {
  id: "n-rem",
  periodId: "p-4",
  periodTitle: "Sprint 4",
  kind: "reminder",
  title: "Sprint 4 için hatırlatma",
  emoji: "⏳",
  remainingCount: 2,
  message: "Hâlâ 2 değerlendirme seni bekliyor: kendin ve ekip arkadaşların.",
  deadlineText: null,
  actionLabel: "Değerlendirmelere devam et",
  href: "/degerlendirmelerim#gorevler",
  createdAt: "2026-12-16T09:00:00.000Z",
  isRead: false,
};

describe("ReminderNotificationsBanner", () => {
  it("returns empty markup when there are no notifications", () => {
    expect(renderToStaticMarkup(<ReminderNotificationsBanner notifications={[]} />)).toBe("");
  });

  it("renders period_started notification with title, emoji, message, deadline, and action link", () => {
    const html = renderToStaticMarkup(
      <ReminderNotificationsBanner notifications={[PERIOD_STARTED_ITEM]} />,
    );

    expect(html).toContain('aria-labelledby="reminder-notifications-heading"');
    expect(html).toContain(">Bildirimler</h2>");
    expect(html).toContain(">1</span>");
    expect(html).toContain('<span aria-hidden="true">🚀</span>');
    expect(html).toContain("Sprint 5 dönemi başladı");
    expect(html).toContain(PERIOD_STARTED_ITEM.message);
    expect(html).toContain("Son gün: 23 Aralık, 18:00");
    expect(html).toContain('dateTime="2026-12-17T10:00:00.000Z"');
    expect(html).toContain('href="/degerlendirmelerim#gorevler"');
    expect(html).toContain("Değerlendirmelere başla");
    expect(html).toContain("after:h-11");
  });

  it("renders reminder notification with emoji and without deadline line when deadlineText is null", () => {
    const html = renderToStaticMarkup(
      <ReminderNotificationsBanner notifications={[REMINDER_ITEM]} />,
    );

    expect(html).toContain('<span aria-hidden="true">⏳</span>');
    expect(html).toContain("Sprint 4 için hatırlatma");
    expect(html).not.toContain("lucide-clock");
    expect(html).toContain(REMINDER_ITEM.message);
    expect(html).toContain("Değerlendirmelere devam et");
    expect(html).toContain('href="/degerlendirmelerim#gorevler"');
    expect(html).not.toContain("Son gün:");
  });

  it("renders multiple items in a list with matching badge count", () => {
    const html = renderToStaticMarkup(
      <ReminderNotificationsBanner notifications={[PERIOD_STARTED_ITEM, REMINDER_ITEM]} />,
    );

    expect(html).toContain("<ul ");
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain(">2</span>");
  });
});
