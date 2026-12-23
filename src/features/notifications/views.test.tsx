import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bildirimler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("./actions", () => ({
  getNotificationBellAction: vi.fn(),
  markNotificationReadAction: vi.fn(),
  markAllNotificationsReadAction: vi.fn(),
  savePreferencesAction: vi.fn(),
}));

import { toNotificationItem } from "./notifications";
import { NotificationsView } from "./notifications-view";
import { SettingsView } from "./settings-view";

const item = toNotificationItem({
  id: "11111111-1111-4111-8111-111111111111",
  kind: "reminder",
  period_id: "p1",
  period_title: "Sprint 5",
  remaining_count: 2,
  payload: null,
  created_at: "2026-12-19T10:00:00Z",
  read_at: null,
});

describe("NotificationsView", () => {
  it("lists real notifications as plain rows: message, sender, date and time, unread dot and link", () => {
    const html = renderToStaticMarkup(
      <NotificationsView
        data={{ filter: "all", items: [item], totalCount: 3, unreadCount: 1 }}
        nowIso="2026-12-19T12:00:00Z"
      />,
    );
    expect(html).toContain(">Bildirimler</h1>");
    expect(html).not.toContain("Örnek veri");
    expect(html).toMatch(/<ul[^>]*aria-label="Bildirimler"/);
    expect(html).toContain("Değerlendirme hatırlatması · Sprint 5 · 2 görev bekliyor");
    expect(html).toContain('data-slot="notification-sender"');
    expect(html).toMatch(/data-slot="notification-sender"[^>]*>Sistem</);
    expect(html).toContain('<time dateTime="2026-12-19T10:00:00Z"');
    expect(html).toMatch(/data-slot="notification-date"[^>]*>19 Aralık 2026</);
    expect(html).toMatch(/data-slot="notification-time"[^>]*>13:00</);
    expect(html).toContain('href="/degerlendirmelerim"');
    expect(html).toContain("Okunmadı");
    expect(html).toContain("Tümünü okundu işaretle");
    // No filter pills or card list any more (Efe, 23 Ara).
    expect(html).not.toContain('aria-label="Bildirim filtresi"');
  });

  it("shows an empty state, no list and no sample data, when there are no notifications", () => {
    const html = renderToStaticMarkup(
      <NotificationsView data={{ filter: "all", items: [], totalCount: 0, unreadCount: 0 }} nowIso="2026-12-23T12:00:00Z" />,
    );
    expect(html).toContain(">Bildirimler</h1>");
    expect(html).toContain('data-slot="empty-state"');
    expect(html).toContain("Henüz bildirim yok");
    expect(html).not.toContain("Bu filtrede bildirim yok");
    expect(html).not.toContain("Örnek veri");
    expect(html).not.toContain('data-slot="notification-message"');
    expect(html).not.toMatch(/<ul[^>]*aria-label="Bildirimler"/);
    expect(html).not.toContain("Tümünü okundu işaretle");
    expect(html).not.toContain("<a ");
  });

  it("shows the filter empty state with a link back to all notifications when only the filter is empty", () => {
    const filtered = renderToStaticMarkup(
      <NotificationsView data={{ filter: "access", items: [], totalCount: 4, unreadCount: 0 }} nowIso="2026-12-19T12:00:00Z" />,
    );
    expect(filtered).toContain("Bu filtrede bildirim yok");
    expect(filtered).not.toContain("Örnek veri");
    expect(filtered).toContain('href="/bildirimler"');
  });
});

describe("SettingsView", () => {
  it("renders one switch per notification type and no theme option", () => {
    const html = renderToStaticMarkup(
      <SettingsView initial={{ notifyReminder: true, notifyPeriod: false, notifyResults: true, notifyAccess: true }} />,
    );
    // 4 notification types; the menu setting is a radio group since rev48.
    expect(html.match(/role="switch"/g)).toHaveLength(4);
    expect(html).toContain('id="pref-notifyPeriod" type="button" role="switch" aria-checked="false"');
    expect(html).toContain("Değerlendirme hatırlatmaları");
    expect(html).not.toMatch(/koyu|karanlık/i);
  });

  it("has a Menü ayarları section with three menu modes, Her zaman açık chosen by default (Efe rev48, 22-23 Ara)", () => {
    const html = renderToStaticMarkup(
      <SettingsView initial={{ notifyReminder: true, notifyPeriod: false, notifyResults: true, notifyAccess: true }} />,
    );
    expect(html).toContain("Menü ayarları");
    expect(html).toContain("Bu ayar bu cihazda saklanır ve hemen uygulanır.");
    const menu = html.slice(html.indexOf("Menü ayarları"));
    const card = menu.slice(menu.indexOf("<fieldset"), menu.indexOf("</fieldset>"));
    expect(card).toContain("<legend");
    expect(card.match(/<input[^>]*type="radio"[^>]*>/g)?.filter((input) => input.includes('name="menu-mode"'))).toHaveLength(3);
    const text = card.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain("Menü düğmesiyle aç");
    expect(text).toContain("Fareyle aç");
    expect(text).toContain("Her zaman açık");
    // Default (server, no saved choice): always open.
    expect(card).toMatch(/<input[^>]*id="menu-mode-pinned"[^>]*checked=""/);
    expect(card).not.toMatch(/<input[^>]*id="menu-mode-button"[^>]*checked=""/);
    expect(card).not.toMatch(/<input[^>]*id="menu-mode-hover"[^>]*checked=""/);
    expect(card).toContain('aria-describedby="menu-mode-pinned-desc"');
  });
});
