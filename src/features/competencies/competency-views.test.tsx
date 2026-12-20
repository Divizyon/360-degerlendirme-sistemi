import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/yetkinlikler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({}));
vi.mock("@/features/question-bank/actions", () => ({}));

import { BankQuestionForm } from "@/features/question-bank/bank-question-form";

import type { CompetencyListItem } from "./competencies";
import { CompetencyDetail, competencyBankHref } from "./competency-detail";
import { CompetencyForm } from "./competency-form";
import { COMPETENCIES_PAGE_TEXT, CompetencyList } from "./competency-list";

const ID = "11111111-1111-4111-8111-111111111111";
const PASSIVE_ID = "22222222-2222-4222-8222-222222222222";

const item: CompetencyListItem = {
  id: ID,
  code: "YT-01",
  name: "İletişim",
  type: "common",
  description: "Açık ve zamanında iletişim kurar.",
  isActive: true,
  createdAt: "2026-12-18T15:00:00Z",
  questionCount: 3,
};

describe("CompetencyList", () => {
  it("shows the header, filter card, table columns, row and footer note", () => {
    const html = renderToStaticMarkup(
      <CompetencyList page={{ filter: { query: "", status: "active" }, items: [item], activeCount: 4, canCreate: true }} />,
    );
    expect(html).toContain("Yetkinlikler");
    expect(html).toContain(COMPETENCIES_PAGE_TEXT.description);
    expect(html).toContain('href="/yetkinlikler/yeni"');
    expect(html).toContain("Ad veya kod ile ara");
    for (const label of ["Kod", "Yetkinlik adı", "Açıklama", "Bağlı soru", "Durum", "Yetkinlik listesi"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("YT-01");
    expect(html).toContain("Aktif");
    expect(html).toContain(`href="/yetkinlikler/${ID}"`);
    expect(html).toContain("4</span> aktif yetkinlik");
    expect(html).not.toContain("Filtreleri temizle");
  });

  it("hides the create button without permission and offers clearing a filter", () => {
    const html = renderToStaticMarkup(
      <CompetencyList page={{ filter: { query: "x", status: "all" }, items: [], activeCount: 0, canCreate: false }} />,
    );
    expect(html).not.toContain('href="/yetkinlikler/yeni"');
    expect(html).toContain("Filtreleri temizle");
    expect(html).toContain("Bu filtreye uyan yetkinlik yok");
  });
});

describe("CompetencyDetail", () => {
  it("lists linked questions with links to the bank", () => {
    const html = renderToStaticMarkup(
      <CompetencyDetail
        detail={{ competency: item, questions: [{ id: "q-1", body: "Toplantıya hazırlıklı gelir.", questionType: "scale" }], canEdit: true }}
      />,
    );
    expect(html).toContain("Toplantıya hazırlıklı gelir.");
    expect(html).toContain('href="/soru-havuzu/q-1/duzenle"');
    expect(html).toContain(`href="${competencyBankHref(ID)}"`);
    expect(competencyBankHref(ID)).toBe(`/soru-havuzu?yetkinlik=${ID}`);
    expect(html).toContain(`href="/yetkinlikler/${ID}/duzenle"`);
  });
});

describe("CompetencyForm", () => {
  it("has name, type, description and active fields", () => {
    const html = renderToStaticMarkup(<CompetencyForm competency={null} />);
    expect(html).toContain("Yeni yetkinlik");
    for (const id of ["name", "type", "description"]) expect(html).toContain(`id="${id}"`);
    expect(html).toMatch(/<input id="isActive" type="checkbox"/);
    expect(html).toContain("Ortak yetkinlik");
    expect(html).toContain("Alana özgü yetkinlik");
  });
});

// Efe (21 Ara): competencies defined here are what the bank question form offers.
// The bank loaders give the form only active ones for a new question and keep the
// question's own passive one when editing (question-bank.test.ts); the form must
// offer that passive one, marked, so the selected value is not lost (react-hook-form
// selects it from defaultValues on mount; static markup shows the options only).
describe("Bank question form with competencies from this page", () => {
  it("offers a question's passive competency, marked, next to the active ones", () => {
    const html = renderToStaticMarkup(
      <BankQuestionForm
        question={{
          id: "33333333-3333-4333-8333-333333333333",
          body: "Soru",
          competencyId: PASSIVE_ID,
          questionType: "scale",
          relations: ["self"],
          optionLabels: [],
          commentKind: "unspecified",
        }}
        competencies={[
          { id: ID, name: "İletişim", isActive: true },
          { id: PASSIVE_ID, name: "Eski yetkinlik", isActive: false },
        ]}
      />,
    );
    expect(html).toContain(`<option value="${PASSIVE_ID}">Eski yetkinlik (kullanılmıyor)</option>`);
    expect(html).toContain(`<option value="${ID}">İletişim</option>`);
  });
});
