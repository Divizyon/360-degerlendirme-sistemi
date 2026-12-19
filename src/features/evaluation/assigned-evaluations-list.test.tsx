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
