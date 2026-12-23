import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ markNotificationReadAction: vi.fn(), markAllNotificationsReadAction: vi.fn() }));

import type { AssignedEvaluationItem } from "@/features/evaluation/assigned-evaluations";

import { toNotificationItem } from "./notifications";
import { buildNotificationGroups, pickRecentNews, toParticipantFilter } from "./participant-notifications";
import { ParticipantNotificationsView } from "./participant-notifications-view";

const NOW = new Date("2026-12-22T09:00:00Z");

function item(id: string, kind: string, periodId: string | null, createdAt: string, read = false) {
  return toNotificationItem({
    id,
    kind,
    period_id: periodId,
    period_title: periodId ? "SPR-01" : null,
    remaining_count: 5,
    payload: null,
    created_at: createdAt,
    read_at: read ? createdAt : null,
  });
}

function form(status: AssignedEvaluationItem["status"], overrides: Partial<AssignedEvaluationItem> = {}): AssignedEvaluationItem {
  return {
    id: "a",
    rateeName: "Elif Şahin",
    relation: "teammate",
    relationLabel: "",
    periodId: "p1",
    periodTitle: "SPR-01",
    periodStatus: "active",
    periodStartsAt: null,
    periodEndsAt: "2026-12-31T20:59:00Z",
    completedAt: null,
    status,
    statusLabel: "",
    progress: null,
    ...overrides,
  };
}

const context = { evaluations: [form("assigned"), form("submitted")], scores: [], now: NOW };

describe("buildNotificationGroups", () => {
  it("folds one period's notices under the newest and keeps results apart", () => {
    const groups = buildNotificationGroups(
      [
        item("1", "reminder", "p1", "2026-12-22T07:00:00Z"),
        item("2", "results_published", "p1", "2026-12-22T06:00:00Z"),
        item("3", "period_extended", "p1", "2026-12-21T06:00:00Z", true),
        item("4", "period_started", "p1", "2026-12-20T06:00:00Z"),
        item("5", "period_started", "p2", "2026-12-19T06:00:00Z"),
      ],
      context,
    );
    expect(groups.map((group) => [group.head.id, group.older.map(({ id }) => id), group.unreadIds])).toEqual([
      ["1", ["3", "4"], ["1", "4"]],
      ["2", [], ["2"]],
      ["5", [], ["5"]],
    ]);
  });

  it("writes the reminder from the current forms, not from the old count", () => {
    const [group] = buildNotificationGroups([item("1", "reminder", "p1", "2026-12-22T07:00:00Z")], context);
    expect(group.head).toMatchObject({ emoji: "⏳", title: "SPR-01 için hatırlatma", deadline: "Son gün: 31 Aralık, 23:59" });
    expect(group.head.href).toBe("/degerlendirmelerim?donem=p1");
    expect(group.head.message).toMatch(/\b1 değerlendirme/);
  });

  it("switches to the last-day text on the closing day", () => {
    const [group] = buildNotificationGroups([item("1", "reminder", "p1", "2026-12-22T07:00:00Z")], {
      ...context,
      now: new Date("2026-12-31T09:00:00Z"),
    });
    expect(group.head).toMatchObject({ emoji: "⏰", title: "SPR-01 için bugün son gün", deadline: "Son saat: 23:59" });
  });

  it("does not ask for forms that are done or past their end", () => {
    const reminder = [item("1", "reminder", "p1", "2026-12-22T07:00:00Z")];
    const done = buildNotificationGroups(reminder, { ...context, evaluations: [form("submitted")] })[0].head;
    expect(done).toMatchObject({ message: "Bütün formlarını gönderdin.", actionLabel: null });
    const late = buildNotificationGroups(reminder, {
      ...context,
      evaluations: [form("not_completed", { periodEndsAt: "2026-12-21T20:59:00Z" })],
    })[0].head;
    expect(late).toMatchObject({ message: "Bu dönemin süresi doldu.", actionLabel: null });
  });

  it("names an inventory period, which has no title of its own, from the forms", () => {
    const untitled = { ...item("7", "period_started", "p1", "2026-12-20T06:00:00Z"), periodTitle: null };
    const [group] = buildNotificationGroups([untitled], {
      ...context,
      evaluations: [form("assigned", { periodTitle: "Bitiş envanteri", relation: "self" })],
    });
    expect(group.head.title).toBe("Bitiş envanteri dönemi başladı");
  });

  it("adds the score and its change to a results notice", () => {
    const [group] = buildNotificationGroups([item("2", "results_published", "p1", "2026-12-22T06:00:00Z")], {
      ...context,
      scores: [{ periodId: "p1", title: "SPR-01", score: 1.7, previous: 1.05, change: 0.6 }],
    });
    expect(group.head.score).toEqual({ value: 1.7, previous: 1.05, change: 0.6 });
    expect(group.head.href).toBe("/sonuclarim?donem=p1");
  });
});

describe("pickRecentNews", () => {
  it("leaves reminders out and limits the list", () => {
    const news = pickRecentNews(
      [
        item("1", "reminder", "p1", "2026-12-22T07:00:00Z"),
        item("2", "results_published", "p0", "2026-12-22T06:00:00Z"),
        item("3", "period_started", "p1", "2026-12-21T06:00:00Z"),
        item("4", "period_closed", "p0", "2026-12-14T06:00:00Z"),
      ],
      2,
      context,
    );
    expect(news.map((group) => group.head.id)).toEqual(["2", "3"]);
  });
});

describe("ParticipantNotificationsView", () => {
  it("has only the all and unread filters and shows score, action and folded notices", () => {
    const groups = buildNotificationGroups(
      [
        item("1", "reminder", "p1", "2026-12-22T07:00:00Z"),
        item("2", "results_published", "p1", "2026-12-22T06:00:00Z"),
        item("3", "period_started", "p1", "2026-12-20T06:00:00Z", true),
      ],
      { ...context, scores: [{ periodId: "p1", title: "SPR-01", score: 4.35, previous: 3.75, change: 0.6 }] },
    );
    const html = renderToStaticMarkup(
      <ParticipantNotificationsView filter="all" groups={groups} totalCount={3} unreadCount={2} nowIso={NOW.toISOString()} />,
    );
    const filters = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
    expect(filters).toContain("Tümü");
    expect(filters).toContain("Okunmamış");
    expect(filters.match(/<a /g)).toHaveLength(2);
    // Eski bir tür bağlantısı boş liste değil, bütün bildirimleri açar.
    expect(toParticipantFilter("reminder")).toBe("all");
    expect(toParticipantFilter("unread")).toBe("unread");
    expect(html).toContain("3,8 → 4,4");
    expect(html).toContain("Değerlendirmelere devam et");
    expect(html).toContain("Bu dönemin 1 eski bildirimi");
  });

  it("tells an empty list from an empty filter", () => {
    const render = (totalCount: number) =>
      renderToStaticMarkup(
        <ParticipantNotificationsView filter="unread" groups={[]} totalCount={totalCount} unreadCount={0} nowIso={NOW.toISOString()} />,
      );
    expect(render(0)).toContain("Henüz bildirim yok");
    expect(render(3)).toContain("Okunmamış bildirimin yok");
  });
});
