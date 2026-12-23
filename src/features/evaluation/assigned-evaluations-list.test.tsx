import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { RELATION_SHORT_LABELS, TASK_LIST_DESCRIPTIONS } from "./assigned-evaluations-groups";
import { AssignedEvaluationsList } from "./assigned-evaluations-list";

const empty = { completedCount: 0, totalCount: 0, items: [] };

describe("AssignedEvaluationsList audience", () => {
  it("uses the participant text by default", () => {
    const html = renderToStaticMarkup(<AssignedEvaluationsList summary={empty} serverNow="2026-12-19T12:00:00Z" />);
    expect(html).toContain(TASK_LIST_DESCRIPTIONS.participant);
  });

  it("uses the mentor text for a mentor (prototype mdeg)", () => {
    const html = renderToStaticMarkup(
      <AssignedEvaluationsList summary={empty} serverNow="2026-12-19T12:00:00Z" audience="mentor" />,
    );
    expect(html).toContain("Mentor değerlendirmesi üyeye adınla gösterilir.");
    expect(html).not.toContain("anonimdir");
  });

  it("labels the mentor relation like the prototype", () => {
    expect(RELATION_SHORT_LABELS.mentor).toBe("Mentor → üye");
    expect(RELATION_SHORT_LABELS.member_to_mentor).toBe("Üye → mentor");
  });
});

describe("AssignedEvaluationsList past periods picker", () => {
  const item = (id: string, period: number, overrides: Record<string, unknown> = {}) => ({
    id,
    rateeName: `Kişi ${id}`,
    relation: "teammate" as const,
    relationLabel: "Akran",
    periodId: `p${period}`,
    periodTitle: `Sprint ${period}`,
    periodStatus: "closed" as const,
    periodEndsAt: `2026-${String(period).padStart(2, "0")}-15T12:00:00Z`,
    periodStartsAt: null,
    completedAt: null,
    status: "submitted" as const,
    statusLabel: "Tamamlandı",
    progress: null,
    ...overrides,
  });
  const summary = (items: ReturnType<typeof item>[]) => ({ completedCount: 0, totalCount: items.length, items });
  const now = "2026-12-19T12:00:00Z";

  it("shows only the latest closed period by default, with a period select", () => {
    const html = renderToStaticMarkup(
      <AssignedEvaluationsList
        serverNow={now}
        summary={summary([
          item("a", 1, { rateeName: "Ada Bir" }),
          item("b", 3, { rateeName: "Can Üç", completedAt: "2026-03-14T09:30:00Z" }),
          item("c", 2, { rateeName: "Ece İki", status: "not_completed", statusLabel: "Süresi geçti" }),
          item("d", 4, { periodStatus: "active", rateeName: "Açık Görev" }),
        ])}
      />,
    );
    const past = html.slice(html.indexOf('id="gecmis-donemler"'));
    expect(past).toContain('aria-haspopup="listbox"');
    expect(past).toContain("Kapanış:");
    expect(past).toContain("Can Üç");
    expect(past).not.toContain("Ada Bir");
    expect(past).not.toContain("Ece İki");
    // Seçili dönem işaretli; en son kapanan parametresiz, diğerleri ?donem=
    expect(past).toMatch(/<a href="\/degerlendirmelerim#gecmis-donemler" aria-current="page"[^>]*>Sprint 3/);
    expect(past).toContain('href="/degerlendirmelerim?donem=p1#gecmis-donemler"');
    // Açık dönem seçicide yok.
    expect(past).not.toContain(">Sprint 4<");
    expect(past).toContain('href="/degerlendirmeler/b"');
    expect(past).toContain("Gönderim");
  });

  it("shows the period from the URL", () => {
    const html = renderToStaticMarkup(
      <AssignedEvaluationsList
        serverNow={now}
        pastPeriodParam="p2"
        summary={summary([item("a", 1), item("c", 2, { rateeName: "Ece İki" }), item("b", 3)])}
      />,
    );
    const past = html.slice(html.indexOf('id="gecmis-donemler"'));
    expect(past).toContain("Ece İki");
    expect(past).toMatch(/<a href="[^"]*donem=p2[^"]*" aria-current="page"[^>]*>Sprint 2/);
  });

  it("uses the same select with many periods (no tabs)", () => {
    const html = renderToStaticMarkup(
      <AssignedEvaluationsList
        serverNow={now}
        pastPeriodParam="p2"
        summary={summary([1, 2, 3, 4, 5, 6].map((n) => item(`t${n}`, n)))}
      />,
    );
    const past = html.slice(html.indexOf('id="gecmis-donemler"'));
    expect(past).toContain('aria-haspopup="listbox"');
    expect(past.match(/<a href="\/degerlendirmelerim[^"]*"/g)).toHaveLength(6);
    expect(past).not.toContain('aria-label="Geçmiş dönem seç"');
  });

  it("keeps the empty text without past periods", () => {
    const html = renderToStaticMarkup(<AssignedEvaluationsList serverNow={now} summary={empty} />);
    expect(html).toContain("Henüz geçmiş dönem görevin yok.");
  });
});

describe("AssignedEvaluationsList current period status tabs (rev26)", () => {
  const now = "2026-12-19T12:00:00Z";
  const task = (id: string, status: "assigned" | "draft" | "submitted" | "not_completed", label: string) => ({
    id,
    rateeName: `Kişi ${id}`,
    relation: "teammate" as const,
    relationLabel: "Akran",
    periodId: "p9",
    periodTitle: "Sprint 9",
    periodStatus: "active" as const,
    periodEndsAt: "2026-12-21T15:00:00Z",
    periodStartsAt: null,
    completedAt: null,
    status,
    statusLabel: label,
    progress: null,
  });
  const summary = {
    completedCount: 1,
    totalCount: 3,
    items: [task("done", "submitted", "Tamamlandı"), task("todo", "assigned", "Bekliyor"), task("half", "draft", "Devam ediyor")],
  };
  const current = (html: string) => html.slice(html.indexOf('id="gorevler"'), html.indexOf('id="gecmis-donemler"'));

  it("shows the tabs with counts and Tümü selected, open tasks first", () => {
    const html = current(renderToStaticMarkup(<AssignedEvaluationsList serverNow={now} summary={summary} />));
    expect(html).toContain('aria-label="Görev durumu"');
    expect(html).toMatch(/aria-current="page"[^>]*>Tümü<span[^>]*>3<\/span>/);
    expect(html).toMatch(/>Devam ediyor<span[^>]*>1<\/span>/);
    expect(html).not.toContain("Süresi geçti");
    expect(html.indexOf("Kişi todo")).toBeLessThan(html.indexOf("Kişi half"));
    expect(html.indexOf("Kişi half")).toBeLessThan(html.indexOf("Kişi done"));
  });

  it("filters by the status in the URL", () => {
    const html = current(
      renderToStaticMarkup(<AssignedEvaluationsList serverNow={now} summary={summary} statusParam="tamamlandi" />),
    );
    expect(html).toMatch(/aria-current="page"[^>]*>Tamamlandı/);
    expect(html).toContain("Kişi done");
    expect(html).not.toContain("Kişi todo");
  });

  it("shows a short empty message for an empty tab", () => {
    const html = current(
      renderToStaticMarkup(
        <AssignedEvaluationsList
          serverNow={now}
          summary={{ ...summary, items: [task("todo", "assigned", "Bekliyor")] }}
          statusParam="tamamlandi"
        />,
      ),
    );
    expect(html).toContain("Bu durumda değerlendirme yok.");
  });

  it("shows Süresi geçti only when an expired task exists, and has no tabs without tasks", () => {
    const expired = renderToStaticMarkup(
      <AssignedEvaluationsList
        serverNow={now}
        summary={{ ...summary, items: [...summary.items, task("late", "not_completed", "Süresi geçti")] }}
      />,
    );
    expect(current(expired)).toMatch(/>Süresi geçti<span[^>]*>1<\/span>/);
    expect(renderToStaticMarkup(<AssignedEvaluationsList serverNow={now} summary={empty} />)).not.toContain(
      'aria-label="Görev durumu"',
    );
  });

  it("keeps the past period in status links and the status in past period links", () => {
    const html = renderToStaticMarkup(
      <AssignedEvaluationsList
        serverNow={now}
        statusParam="bekliyor"
        pastPeriodParam="p1"
        summary={{
          ...summary,
          items: [
            ...summary.items,
            { ...task("old1", "submitted", "Tamamlandı"), periodId: "p1", periodTitle: "Sprint 1", periodStatus: "closed" as const, periodEndsAt: "2026-01-15T12:00:00Z" },
            { ...task("old2", "submitted", "Tamamlandı"), periodId: "p2", periodTitle: "Sprint 2", periodStatus: "closed" as const, periodEndsAt: "2026-02-15T12:00:00Z" },
          ],
        }}
      />,
    );
    expect(html).toContain('href="/degerlendirmelerim?durum=tamamlandi&amp;donem=p1#gorevler"');
    expect(html).toContain('href="/degerlendirmelerim?durum=bekliyor#gecmis-donemler"');
    expect(html).toContain('href="/degerlendirmelerim?durum=bekliyor&amp;donem=p1#gecmis-donemler"');
  });
});

describe("AssignedEvaluationsList with several open periods (one per team)", () => {
  const task = (period: number, endsAt: string, status: "submitted" | "assigned") => ({
    id: `t${period}`,
    rateeName: `Üye ${period}`,
    relation: "mentor" as const,
    relationLabel: "Mentor",
    periodId: `p${period}`,
    periodTitle: `Sprint 1 · Ekip ${period}`,
    periodStatus: "active" as const,
    periodEndsAt: endsAt,
    periodStartsAt: null,
    completedAt: null,
    status,
    statusLabel: status === "submitted" ? "Tamamlandı" : "Bekliyor",
    progress: null,
  });
  const html = renderToStaticMarkup(
    <AssignedEvaluationsList
      audience="mentor"
      serverNow="2026-12-19T12:00:00Z"
      summary={{
        completedCount: 1,
        totalCount: 2,
        items: [task(1, "2026-12-20T12:00:00Z", "submitted"), task(2, "2026-12-24T12:00:00Z", "assigned")],
      }}
    />,
  );

  it("counts the periods in the title and names the period on each card", () => {
    expect(html).toContain("2 açık dönem");
    expect(html).toContain("Sprint 1 · Ekip 1");
    expect(html).toContain("Sprint 1 · Ekip 2");
  });

  it("counts down to the first period that still has an open task", () => {
    expect(html).toContain("5 gün");
  });
});
