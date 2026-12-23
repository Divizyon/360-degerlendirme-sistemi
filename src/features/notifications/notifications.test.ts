import { describe, expect, it } from "vitest";

import {
  filterNotifications,
  parseNotificationFilter,
  preferencesSchema,
  relativeTimeLabel,
  toNotificationItem,
  toNotificationItems,
  toPreferenceArgs,
  toPreferences,
  unreadBadgeLabel,
  type NotificationItem,
} from "./notifications";
import type { NotificationRow } from "./rpc-types";

function row(overrides: Partial<NotificationRow> = {}): NotificationRow {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    kind: "reminder",
    period_id: "p1",
    period_title: "Sprint 5 · Alfa",
    remaining_count: 3,
    payload: null,
    created_at: "2026-12-18T10:00:00Z",
    read_at: null,
    ...overrides,
  };
}

describe("toNotificationItem", () => {
  it("builds a reminder with period, remaining count and the tasks link", () => {
    expect(toNotificationItem(row())).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      kind: "reminder",
      category: "reminder",
      title: "Değerlendirme hatırlatması",
      detail: "Sprint 5 · Alfa · 3 görev bekliyor",
      href: "/degerlendirmelerim",
      createdAt: "2026-12-18T10:00:00Z",
      unread: true,
      periodId: "p1",
      periodTitle: "Sprint 5 · Alfa",
    });
  });

  it("maps results, period and access kinds to their pages", () => {
    expect(toNotificationItem(row({ kind: "results_published", read_at: "2026-12-18T11:00:00Z" }))).toMatchObject({
      category: "results",
      title: "Sonuçların yayımlandı",
      detail: "Sprint 5 · Alfa",
      href: "/sonuclarim",
      unread: false,
    });
    expect(toNotificationItem(row({ kind: "period_closed" }))).toMatchObject({ category: "period", detail: "Sprint 5 · Alfa" });
    expect(toNotificationItem(row({ kind: "access_requested", period_id: null, period_title: null }))).toMatchObject({
      category: "access",
      title: "Yeni hesap yetkisi talebi",
      href: "/akran-inceleme-yetkisi",
    });
  });

  it("reads approval from the payload of a decided access request", () => {
    const decided = (payload: unknown) =>
      toNotificationItem(row({ kind: "access_decided", period_id: null, period_title: null, payload })).title;
    expect(decided({ request_id: "r", approved: true })).toBe("Yetki talebin onaylandı");
    expect(decided({ request_id: "r", approved: false })).toBe("Yetki talebin reddedildi");
    expect(decided(null)).toBe("Yetki talebin sonuçlandı");
  });

  it("keeps an unknown kind as a plain notification without a link", () => {
    expect(toNotificationItem(row({ kind: "something_new", period_title: null }))).toMatchObject({
      category: null,
      title: "Bildirim",
      detail: null,
      href: null,
    });
  });

  it("parses RPC rows and rejects malformed data", () => {
    expect(toNotificationItems([row()])).toHaveLength(1);
    expect(toNotificationItems(null)).toEqual([]);
    expect(() => toNotificationItems([{ id: 1 }])).toThrow();
  });
});

describe("filters", () => {
  const items = [
    toNotificationItem(row({ id: "a", kind: "reminder" })),
    toNotificationItem(row({ id: "b", kind: "results_published", read_at: "x" })),
    toNotificationItem(row({ id: "c", kind: "access_requested" })),
  ] satisfies NotificationItem[];

  it("parses the Turkish URL value and falls back to all", () => {
    expect(parseNotificationFilter("okunmamis")).toBe("unread");
    expect(parseNotificationFilter(["sonuc", "x"])).toBe("results");
    expect(parseNotificationFilter("bilinmeyen")).toBe("all");
    expect(parseNotificationFilter(undefined)).toBe("all");
  });

  it("filters by unread and by category", () => {
    expect(filterNotifications(items, "all").map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(filterNotifications(items, "unread").map((i) => i.id)).toEqual(["a", "c"]);
    expect(filterNotifications(items, "results").map((i) => i.id)).toEqual(["b"]);
    expect(filterNotifications(items, "period")).toEqual([]);
  });

  it("caps the badge at 9+ and hides it at zero", () => {
    expect(unreadBadgeLabel(0)).toBeNull();
    expect(unreadBadgeLabel(4)).toBe("4");
    expect(unreadBadgeLabel(12)).toBe("9+");
  });
});

describe("relativeTimeLabel", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  it.each([
    ["2026-12-19T11:59:40Z", "az önce"],
    ["2026-12-19T11:55:00Z", "5 dk önce"],
    ["2026-12-19T10:00:00Z", "2 saat önce"],
    ["2026-12-18T11:00:00Z", "dün"],
    ["2026-12-16T12:00:00Z", "3 gün önce"],
    ["2026-12-01T12:00:00Z", "1 Ara"],
  ])("%s → %s", (iso, expected) => {
    expect(relativeTimeLabel(iso, now)).toBe(expected);
  });

  it("returns empty text for an invalid date", () => {
    expect(relativeTimeLabel("nope", now)).toBe("");
  });
});

describe("preferences", () => {
  const dbRow = { notify_reminder: true, notify_period: false, notify_results: true, notify_access: false, theme: "light" };

  it("reads a row or a one-row array", () => {
    const expected = { notifyReminder: true, notifyPeriod: false, notifyResults: true, notifyAccess: false };
    expect(toPreferences(dbRow)).toEqual(expected);
    expect(toPreferences([dbRow])).toEqual(expected);
  });

  it("sends only notification flags, never the theme", () => {
    expect(
      toPreferenceArgs({ notifyReminder: false, notifyPeriod: true, notifyResults: false, notifyAccess: true }),
    ).toEqual({ p_notify_reminder: false, p_notify_period: true, p_notify_results: false, p_notify_access: true });
  });

  it("rejects a missing or non-boolean flag", () => {
    expect(preferencesSchema.safeParse({ notifyReminder: true }).success).toBe(false);
    expect(
      preferencesSchema.safeParse({ notifyReminder: "yes", notifyPeriod: true, notifyResults: true, notifyAccess: true })
        .success,
    ).toBe(false);
  });
});
