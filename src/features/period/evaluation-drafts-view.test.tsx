import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./evaluation-drafts-actions", () => ({ deleteEvaluationDraftAction: vi.fn() }));

import type { EvaluationDraftSummary } from "./evaluation-drafts";
import {
  DRAFT_DELETE_CONFIRM_TEXT,
  DRAFTS_EMPTY_TITLE,
  draftLastEditText,
  EvaluationDraftsView,
  shortPersonName,
} from "./evaluation-drafts-view";

const sprintDraft: EvaluationDraftSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  kind: "sprint",
  kindLabel: "Sprint değerlendirmesi",
  title: "Sprint 3 · 4 squad",
  stepLabel: "Formlar adımında",
  iterationId: 97,
  // 11:32 UTC = 14:32 Turkey time.
  updatedAt: "2026-12-21T11:32:00.000Z",
  updatedByName: "Deneme Kullanıcı",
  version: 3,
  href: "/donemler/yeni?tur=sprint&donem=97&taslak=11111111-1111-4111-8111-111111111111",
};

const inventoryDraft: EvaluationDraftSummary = {
  ...sprintDraft,
  id: "22222222-2222-4222-8222-222222222222",
  kind: "inventory",
  kindLabel: "Envanter testi",
  title: "Başlangıç envanteri",
  stepLabel: "Hedef adımında",
  updatedByName: null,
  href: "/donemler/yeni?tur=envanter&taslak=22222222-2222-4222-8222-222222222222",
};

describe("EvaluationDraftsView (Efe, 21 Ara)", () => {
  it("lists each draft with kind, name, step, last editor and time, Devam et and Sil", () => {
    const html = renderToStaticMarkup(<EvaluationDraftsView drafts={[sprintDraft, inventoryDraft]} />);

    expect(html).toMatch(/<h1[^>]*>Yarım kalan oluşturmalar<\/h1>/);
    // Back to the choice screen.
    expect(html).toMatch(/<a [^>]*href="\/donemler\/yeni"[^>]*>.*Değerlendirme oluştur<\/a>/);

    const rows = html.match(/<li[^>]*data-slot="evaluation-draft"[\s\S]*?<\/li>/g) ?? [];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Sprint değerlendirmesi");
    expect(rows[0]).toContain("Sprint 3 · 4 squad");
    expect(rows[0]).toContain("Formlar adımında");
    // The step line is one plain text, with no hidden piece in it.
    expect(rows[0]).toContain(">Formlar adımında · Deneme K. · 21.12.2026 14:32</p>");
    expect(rows[0]).not.toContain("sr-only\">.");
    expect(rows[0]).toContain(`href="${sprintDraft.href.replaceAll("&", "&amp;")}"`);
    expect(rows[0]).toContain('aria-label="Devam et: Sprint 3 · 4 squad"');
    expect(rows[0]).toMatch(/Sil<span class="sr-only">: Sprint 3 · 4 squad<\/span>/);

    // Nobody recorded: only the time.
    expect(rows[1]).toContain("Envanter testi");
    expect(rows[1]).toContain(">Hedef adımında · 21.12.2026 14:32</p>");
    expect(rows[1]).not.toContain(" K. ·");
    // The confirmation lives in a closed dialog until "Sil" is pressed.
    expect(html).not.toContain(DRAFT_DELETE_CONFIRM_TEXT);
  });

  it("shows the empty state without drafts", () => {
    const html = renderToStaticMarkup(<EvaluationDraftsView drafts={[]} />);
    expect(html).toContain(DRAFTS_EMPTY_TITLE);
    expect(html).not.toContain('data-slot="evaluation-draft"');
    expect(html).toMatch(/<a [^>]*href="\/donemler\/yeni"[^>]*>.*Değerlendirme oluştur<\/a>/);
  });
});

describe("draft last edit text", () => {
  it("shortens the surname to its initial", () => {
    expect(shortPersonName("Deneme Kullanıcı")).toBe("Deneme K.");
    expect(shortPersonName("  Ad  İkinci   soyad ")).toBe("Ad İkinci S.");
    expect(shortPersonName("Tekad")).toBe("Tekad");
    expect(shortPersonName("")).toBe("");
  });

  it("joins the editor and the Turkey time", () => {
    expect(draftLastEditText({ updatedAt: "2026-12-21T11:32:00.000Z", updatedByName: "Deneme Kullanıcı" })).toBe(
      "Deneme K. · 21.12.2026 14:32",
    );
    expect(draftLastEditText({ updatedAt: "2026-12-21T11:32:00.000Z", updatedByName: null })).toBe("21.12.2026 14:32");
  });
});
