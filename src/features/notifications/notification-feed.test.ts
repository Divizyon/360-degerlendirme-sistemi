import { describe, expect, it } from "vitest";

import {
  feedDateLabel,
  feedTimeLabel,
  SAMPLE_NOTIFICATIONS,
  senderLabel,
  SYSTEM_SENDER_LABEL,
  toFeedItem,
  toFeedItems,
} from "./notification-feed";
import { toNotificationItem } from "./notifications";

const base = {
  period_id: null,
  period_title: null,
  remaining_count: null,
  payload: null,
  read_at: null,
};

describe("senderLabel", () => {
  it("uses Sistem when there is no actor", () => {
    expect(senderLabel(null)).toBe(SYSTEM_SENDER_LABEL);
    expect(senderLabel({ name: "  ", title: "Ürün Yöneticisi" })).toBe("Sistem");
  });

  it("joins name and title with a middle dot, or shows the name alone", () => {
    expect(senderLabel({ name: "Ayşe Kaya", title: "Ürün Yöneticisi" })).toBe("Ayşe Kaya · Ürün Yöneticisi");
    expect(senderLabel({ name: "Ayşe Kaya", title: null })).toBe("Ayşe Kaya");
  });
});

describe("toFeedItem / toFeedItems", () => {
  it("maps a real notification: title + detail as the message, Sistem as sender, link and unread kept", () => {
    const item = toNotificationItem({
      ...base,
      id: "a",
      kind: "reminder",
      period_title: "Sprint 5",
      remaining_count: 2,
      created_at: "2026-12-19T10:00:00Z",
    });
    expect(toFeedItem(item)).toEqual({
      id: "a",
      message: "Değerlendirme hatırlatması · Sprint 5 · 2 görev bekliyor",
      sender: null,
      createdAt: "2026-12-19T10:00:00Z",
      href: "/degerlendirmelerim",
      unread: true,
    });
  });

  it("uses the title alone when there is no detail, and keeps read state", () => {
    const item = toNotificationItem({
      ...base,
      id: "b",
      kind: "results_published",
      created_at: "2026-12-19T10:00:00Z",
      read_at: "2026-12-19T11:00:00Z",
    });
    const feed = toFeedItem(item);
    expect(feed.message).toBe("Sonuçların yayımlandı");
    expect(feed.unread).toBe(false);
    expect(senderLabel(feed.sender)).toBe("Sistem");
  });

  it("sorts newest first", () => {
    const items = [
      toNotificationItem({ ...base, id: "old", kind: "period_closed", created_at: "2026-12-01T10:00:00Z" }),
      toNotificationItem({ ...base, id: "new", kind: "period_started", created_at: "2026-12-20T10:00:00Z" }),
      toNotificationItem({ ...base, id: "mid", kind: "period_created", created_at: "2026-12-10T10:00:00Z" }),
    ];
    expect(toFeedItems(items).map((item) => item.id)).toEqual(["new", "mid", "old"]);
  });
});

describe("date and time labels", () => {
  it("formats in Turkish with the Istanbul time zone", () => {
    expect(feedDateLabel("2026-12-23T06:12:00Z")).toBe("23 Aralık 2026");
    expect(feedTimeLabel("2026-12-23T06:12:00Z")).toBe("09:12");
    // 22:30 UTC is already the next day in Istanbul.
    expect(feedDateLabel("2026-12-22T22:30:00Z")).toBe("23 Aralık 2026");
    expect(feedTimeLabel("2026-12-22T22:30:00Z")).toBe("01:30");
  });

  it("returns empty text for an unreadable date", () => {
    expect(feedDateLabel("bozuk")).toBe("");
    expect(feedTimeLabel("bozuk")).toBe("");
  });
});

describe("SAMPLE_NOTIFICATIONS", () => {
  it("has the five screenshot rows in order, none of them links", () => {
    expect(SAMPLE_NOTIFICATIONS.map((item) => [item.message, senderLabel(item.sender), feedDateLabel(item.createdAt), feedTimeLabel(item.createdAt)])).toEqual([
      ["Günlük sprintinin puanı düştü.", "Sistem", "23 Aralık 2026", "09:12"],
      ["Marketplace sonuçlarını görmek için yetki istedi.", "Ayşe Kaya · Ürün Yöneticisi", "23 Aralık 2026", "10:40"],
      ["Günlük sprintinde 3 form eksik.", "Sistem", "23 Aralık 2026", "11:05"],
      ["Aralık sonuçları yayınlandı.", "Selin Arslan · İnsan Kaynakları", "22 Aralık 2026", "17:30"],
      ["Aralık dönemi 31 Aralık'ta kapanıyor.", "Sistem", "21 Aralık 2026", "09:00"],
    ]);
    expect(SAMPLE_NOTIFICATIONS.every((item) => item.href === null)).toBe(true);
  });
});
