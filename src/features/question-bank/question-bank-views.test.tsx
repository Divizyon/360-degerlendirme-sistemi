import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/soru-havuzu",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({}));

import { BankQuestionForm, isFieldShown } from "./bank-question-form";
import { DELETE_CONFIRM_TEXT, DeleteButton } from "./delete-button";
import type { BankCompetency, QuestionBankPage } from "./question-bank";
import { QuestionBankList } from "./question-bank-list";
import { EMPTY_BANK_FILTER, NEW_BANK_QUESTION_PATH } from "./schemas";

const competencies: BankCompetency[] = [
  { id: "11111111-1111-4111-8111-111111111111", name: "İletişim", isActive: true },
];

const page: QuestionBankPage = {
  filter: EMPTY_BANK_FILTER,
  competencies,
  questions: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      body: "Toplantılara hazırlıklı gelir.",
      competencyName: "İletişim",
      questionType: "scale",
      questionTypeLabel: "Ölçek (1–5)",
      relationLabels: ["Öz"],
      optionLabels: [],
      isArchived: false,
    },
  ],
};

describe("QuestionBankList — Yeni soru", () => {
  it("links to the new question page when the user may create", () => {
    const html = renderToStaticMarkup(<QuestionBankList page={page} canCreate />);
    expect(html).toContain(`href="${NEW_BANK_QUESTION_PATH}"`);
    expect(html).toContain("Yeni soru");
    expect(html).not.toContain("Yakında");
  });

  it("hides the button without the create permission", () => {
    const html = renderToStaticMarkup(<QuestionBankList page={page} />);
    expect(html).not.toContain(`href="${NEW_BANK_QUESTION_PATH}"`);
    expect(html).not.toContain("Yakında");
  });

  it("shows the period usage count from the stats", () => {
    const html = renderToStaticMarkup(
      <QuestionBankList
        page={page}
        stats={{ activeCount: 1, archivedCount: 0, usageByQuestionId: { [page.questions[0].id]: 3 } }}
      />,
    );
    expect(html).toContain("3 dönemde kullanıldı");
  });

  it("shows a dash, not a made-up 0, when usage could not be read", () => {
    for (const stats of [null, { activeCount: 1, archivedCount: 0, usageByQuestionId: null }]) {
      const html = renderToStaticMarkup(<QuestionBankList page={page} stats={stats} />);
      expect(html).toContain("Kullanım bilgisi okunamadı");
      expect(html).not.toContain("dönemde kullanıldı");
      expect(html).not.toContain("En çok kullanılan");
    }
  });

  it("has no Dikkat / Havuz dengesi card; the two summary cards share the row (Efe, 21 Ara)", () => {
    const html = renderToStaticMarkup(
      <QuestionBankList page={page} stats={{ activeCount: 1, archivedCount: 0, usageByQuestionId: { [page.questions[0].id]: 3 } }} />,
    );
    expect(html).not.toContain("Dikkat");
    expect(html).not.toContain("Havuz dengesi önerileri");
    expect(html).not.toContain("henüz soru yok.");
    expect(html).not.toContain("En çok kullanılan");
    expect(html).toContain("Yetkinlik dağılımı");
    expect(html).toContain("Soru türleri");
    // Efe (21 Ara): every type, zeros included.
    for (const label of ["Ölçek (1–5)", "Çoktan seçmeli", "Açık uçlu"]) expect(html).toContain(label);
    // Efe (21 Ara): Doğru / yanlış was dropped; the type card does not list it.
    expect(html).not.toContain("Doğru / yanlış");
    // Efe (21 Ara): "Toplam soru" heading above the pie card, before the pie.
    expect(html).toMatch(/<h2 class="text-base font-semibold text-\[var\(--text-primary\)\]">Toplam soru<\/h2>/);
    expect(html.indexOf("Toplam soru")).toBeLessThan(html.indexOf("Yetkinlik dağılımı"));
    // Efe (21 Ara, "orantıla"): no inner heading bigger than the card title; Efe (23 Ara): a pie
    // with the total and the legend next to it (below on narrow screens), full names.
    expect(html).not.toMatch(/<h2[^>]*>\s*Yetkinlik dağılımı/);
    expect(html).toContain("data-pie-slice");
    // "yazıyı yukarı taşı": no doubled top padding; both summary cards share it.
    const cards = html.match(/<div[^>]*data-bank-summary-card=""[^>]*>/g) ?? [];
    expect(cards).toHaveLength(2);
    for (const card of cards) expect(card).toMatch(/ pt-0 /);
    expect(html).toMatch(/data-bank-competency-chart="" class="flex flex-1 flex-col items-center justify-center gap-5 sm:flex-row/);
    expect(html).toMatch(/<ul aria-label="Yetkinlik dağılımı" class="[^"]*overflow-y-auto/);
    expect(html.slice(html.indexOf('<ul aria-label="Yetkinlik dağılımı"')).split("</ul>")[0]).not.toContain("truncate");
    expect(html).toMatch(/data-bank-summary="" class="grid grid-cols-1 gap-5 lg:grid-cols-2"/);
  });
});

describe("QuestionBankList — long questions (Efe, 23 Ara)", () => {
  it("keeps the columns fixed, cuts the question and does not list its options", () => {
    const body = "Uzun soru metni ".repeat(25).trim();
    const question = {
      ...page.questions[0],
      body,
      questionType: "multiple_choice" as const,
      questionTypeLabel: "Çoktan seçmeli",
      optionLabels: ["Her zaman", "Bazen"],
    };
    const html = renderToStaticMarkup(<QuestionBankList page={{ ...page, questions: [question] }} />);
    expect(html).toMatch(/<table[^>]*table-fixed/);
    expect(html).toMatch(/line-clamp-3[^>]*>Uzun soru metni/);
    expect(html).toContain(body);
    expect(html).not.toContain("Seçenekler:");
    expect(html).not.toContain("Her zaman");
  });
});

describe("QuestionBankList — toolbar (Efe, 21 Ara)", () => {
  it("has no Aktif/Arşiv tabs and no search box, but keeps the type and relation filters", () => {
    const html = renderToStaticMarkup(
      <QuestionBankList page={page} stats={{ activeCount: 1, archivedCount: 4, usageByQuestionId: null }} />,
    );
    expect(html).not.toContain("Soru durumu");
    expect(html).not.toContain("Arşiv ·");
    expect(html).not.toContain("Soru metninde ara");
    expect(html).not.toContain("durum=arsiv");
    expect(html).toContain("Yetkinlik, tür ve ilişki filtresi");
    expect(html).toContain("Toplantılara hazırlıklı gelir.");
  });

  it("filters competencies with a select like type and relation; the chip row is gone (Efe, 21 Ara)", () => {
    const inactive = { id: "33333333-3333-4333-8333-333333333333", name: "Eski yetkinlik", isActive: false };
    const html = renderToStaticMarkup(
      <QuestionBankList page={{ ...page, competencies: [...competencies, inactive] }} />,
    );
    expect(html).not.toContain('aria-label="Yetkinlik filtresi"');
    // Efe (23 Ara): the shared selects; every choice is an address, applied at once.
    expect(html).not.toContain("<select");
    expect(html).not.toContain("Uygula");
    expect(html).toMatch(/<a href="\/soru-havuzu"[^>]*aria-current="true"[^>]*>Tüm yetkinlikler<\/a>/);
    expect(html).toContain(`href="/soru-havuzu?yetkinlik=${competencies[0].id}"`);
    expect(html).toMatch(/>Eski yetkinlik \(kullanılmıyor\)<\/a>/);
    expect(html).toContain('href="/soru-havuzu?tur=scale"');
    expect(html).toContain('href="/soru-havuzu?iliski=self"');
  });

  it("keeps the other choices in the address, counts and lets Filtreleri temizle clear them", () => {
    const filter = { ...EMPTY_BANK_FILTER, competencyId: competencies[0].id };
    const stats = { activeCount: 17, archivedCount: 0, usageByQuestionId: null };
    const html = renderToStaticMarkup(<QuestionBankList page={{ ...page, filter }} stats={stats} />);
    expect(html).toContain(`href="/soru-havuzu?yetkinlik=${competencies[0].id}&amp;tur=scale"`);
    expect(html).toContain("1 / 17 soru gösteriliyor");
    // The charts above are filtered too, and say so.
    expect(html.match(/Süzülen sorular · 1\/17/g)).toHaveLength(2);
    expect(html).not.toContain("Havuzdaki aktif");
    expect(html).toMatch(/<a [^>]*href="\/soru-havuzu"[^>]*>Filtreleri temizle<\/a>/);
    expect(renderToStaticMarkup(<QuestionBankList page={page} stats={stats} />)).not.toContain("Filtreleri temizle");
  });
});

describe("QuestionBankList — Sil (Efe, 21 Ara)", () => {
  it("shows Sil next to Arşivle when the user may delete", () => {
    const html = renderToStaticMarkup(<QuestionBankList page={page} canDelete />);
    expect(html).toContain('aria-label="Sil: Toplantılara hazırlıklı gelir."');
    expect(html).toContain('aria-label="Arşivle: Toplantılara hazırlıklı gelir."');
  });

  it("hides Sil without the delete permission, archiving stays", () => {
    const html = renderToStaticMarkup(<QuestionBankList page={page} />);
    expect(html).not.toContain("Sil:");
    expect(html).toContain('aria-label="Arşivle: Toplantılara hazırlıklı gelir."');
  });

  it("only opens the confirmation at first; the text says period copies stay", () => {
    const html = renderToStaticMarkup(
      <DeleteButton questionId={page.questions[0].id} questionBody={page.questions[0].body} />,
    );
    expect(html).toContain("Sil");
    // Closed dialog: nothing is deleted until "Sil" in the dialog is pressed.
    expect(html).not.toContain(DELETE_CONFIRM_TEXT);
    expect(DELETE_CONFIRM_TEXT).toBe(
      "Bu soru kalıcı olarak silinecek. Dönemlere kopyalanmış sorular etkilenmez.",
    );
  });
});

describe("BankQuestionForm — new question", () => {
  it("starts empty with a new question title and an add button", () => {
    const html = renderToStaticMarkup(<BankQuestionForm question={null} competencies={competencies} />);
    expect(html).toContain("Yeni Soru");
    expect(html).toContain("Havuza ekle");
    expect(html).not.toContain("Soruyu Düzenle");
    expect(html).toContain("İletişim");
    // No relation is checked in advance.
    expect(html).not.toMatch(/type="checkbox"[^>]*checked/);
  });

  it("keeps the edit title and save button for an existing question", () => {
    const html = renderToStaticMarkup(
      <BankQuestionForm
        question={{
          id: "22222222-2222-4222-8222-222222222222",
          body: "Toplantılara hazırlıklı gelir.",
          competencyId: competencies[0].id,
          questionType: "scale",
          relations: ["self"],
          optionLabels: [],
        }}
        competencies={competencies}
      />,
    );
    expect(html).toContain("Soruyu Düzenle");
    expect(html).toContain("Kaydet");
    // A scale question has no comment kind (UI 13).
    expect(html).not.toContain("Yorum türü");
  });

  it("offers the comment kind for an open-ended question (UI 13)", () => {
    const html = renderToStaticMarkup(
      <BankQuestionForm
        question={{
          id: "22222222-2222-4222-8222-222222222222",
          body: "En güçlü yanı nedir?",
          competencyId: competencies[0].id,
          questionType: "open_ended",
          relations: ["teammate"],
          optionLabels: [],
          commentKind: "improvement",
        }}
        competencies={competencies}
      />,
    );
    expect(html).toContain("Yorum türü");
    expect(html).toContain("Güçlü yön");
    expect(html).toContain("Belirtilmemiş");
  });
});

describe("BankQuestionForm — server errors on hidden fields (regression)", () => {
  it("knows which fields are not on screen, so their errors also show as the form message", () => {
    expect(isFieldShown("commentKind", "scale")).toBe(false);
    expect(isFieldShown("commentKind", "open_ended")).toBe(true);
    expect(isFieldShown("options", "open_ended")).toBe(false);
    expect(isFieldShown("options", "multiple_choice")).toBe(true);
    expect(isFieldShown("body", "scale")).toBe(true);
  });
});
