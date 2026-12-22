import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./overall-trend-chart", () => ({ OverallTrendChart: () => null }));

import { NO_PROGRAM_TEAM_MESSAGE } from "./competency-map";
import { COMPARISON_REASONS, type MyPeriodComparison } from "./compare-my-periods";
import type { MyComparisonPageData } from "./my-comparison-data";
import { COMPARISON_MESSAGES, MyComparisonView } from "./my-comparison-view";

const P3 = "00000000-0000-4000-8000-000000000003";
const P4 = "00000000-0000-4000-8000-000000000004";
const P5 = "00000000-0000-4000-8000-000000000005";

// Newest first, as the loader returns them.
const periods = [
  { id: P5, title: "Sprint 5", publishedAt: "2025-05-30T09:00:00Z" },
  { id: P4, title: "Sprint 4", publishedAt: "2025-04-25T09:00:00Z" },
  { id: P3, title: "Sprint 3", publishedAt: "2025-03-21T09:00:00Z" },
];

const scored = { firstStatus: "scored", secondStatus: "scored" } as const;

const comparison: MyPeriodComparison = {
  first: { id: P3, title: "Sprint 3" },
  second: { id: P5, title: "Sprint 5" },
  overall: { first: 3.4, second: 4, difference: 0.6, reason: null, ...scored },
  types: [
    { type: "self", first: 3.8, second: 4.2, difference: 0.4, reason: null, ...scored },
    {
      type: "teammate",
      first: null,
      second: 3.9,
      difference: null,
      reason: COMPARISON_REASONS.insufficientResponses,
      firstStatus: "insufficient_responses",
      secondStatus: "scored",
    },
  ],
  rows: [
    {
      competencyId: "c1",
      competencyName: "Sorumluluk",
      cells: [
        { relation: "self", first: 3.9, second: 3.9, difference: 0, reason: null },
        { relation: "teammate", first: 3.6, second: 4.1, difference: 0.5, reason: null },
        // No evaluation on either side: left out of the table.
        { relation: "program_team", first: null, second: null, difference: null, reason: COMPARISON_REASONS.noData },
      ],
    },
    {
      competencyId: "c2",
      competencyName: "Problem çözme",
      cells: [{ relation: "self", first: null, second: 3.5, difference: null, reason: COMPARISON_REASONS.noData }],
    },
  ],
};

function page(overrides: Partial<MyComparisonPageData> = {}): MyComparisonPageData {
  return {
    periods,
    firstId: P3,
    secondId: P5,
    comparison,
    trend: [],
    notEnoughPeriods: false,
    samePeriodChosen: false,
    relation: null,
    ...overrides,
  };
}

const render = (data: MyComparisonPageData) => renderToStaticMarkup(<MyComparisonView data={data} />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("MyComparisonView (BUGRA-UI-01)", () => {
  it("shows both overall scores, the signed difference and its direction (AC2–AC4)", () => {
    const shown = text(render(page()));
    expect(shown).toContain("Genel değişim 3,4 → 4,0 +0,6 Artış");
    expect(shown).toContain("Sprint 3 yayım: 21 Mart 2025 · Sprint 5 yayım: 30 Mayıs 2025");
  });

  it("names the largest shown increase as En çok gelişen (no new score)", () => {
    expect(text(render(page()))).toContain("En çok gelişen Sorumluluk · Akran +0,5");
    expect(text(render(page({ relation: "self" })))).toContain("En çok gelişen — Artış olan yetkinlik yok");
  });

  it("uses the prototype title and links to the inventory progress screen", () => {
    const html = render(page());
    expect(text(html)).toContain("Karşılaştırma İki dönemi seç");
    expect(html).toContain('href="/sonuclarim/envanter-gelisimi"');
  });

  it("counts only competencies with a difference as common", () => {
    expect(text(render(page()))).toContain("Ortak yetkinlik 1 İki dönemde de puanı olan");
  });

  it("writes the values of every type row and shows a peer score the database returns as hidden as 'Yeterli yanıt yok' (AC5, AC6)", () => {
    const shown = text(render(page()));
    expect(shown).toContain("Öz değerlendirme 3,8 → 4,2 Artış");
    expect(shown).toContain(`Akran değerlendirmesi — → 3,9 Karşılaştırılamaz ${COMPARISON_REASONS.insufficientResponses}`);
  });

  it("uses the same rule in the table: 0 is Değişmedi, a missing side is not 0 (AC4, AC5)", () => {
    const shown = text(render(page()));
    expect(shown).toContain("Sorumluluk Öz 3,9 3,9 0,0 Değişmedi");
    expect(shown).toContain(`Problem çözme Öz — 3,5 — Karşılaştırılamaz ${COMPARISON_REASONS.noData}`);
    expect(shown).not.toContain("Program yürütücüsü");
  });

  // Dönem seçicileri ortak açılır seçim; seçenekler noscript bağlantılarında da durur.
  const pickers = (html: string) => html.split("<noscript>").slice(1, 3).map((part) => part.split("</noscript>")[0]!);
  const option = (picker: string, id: string) =>
    picker.match(new RegExp(`<(?:a href="[^"]*${id}[^"]*"[^>]*|span aria-disabled="true"[^>]*)>[^<]*`))?.[0] ?? "";

  it("marks the chosen periods; only the other side's period is closed, the usual side comes first (AC1, rev29)", () => {
    const html = render(page());
    expect(text(html)).toContain("Karşılaştırılan dönem");
    expect(text(html)).toContain("Dönem");
    const [first, second] = pickers(html);
    // ○: Sprint 3 seçili; Sprint 4 seçilebilir; Sprint 5 ● tarafında seçili olduğu için kapalı ve en sonda.
    expect(first).toMatch(new RegExp(`ilk=${P3}[^"]*" aria-current="page"`));
    expect(first).toContain(`ilk=${P4}`);
    expect(first).not.toContain(`ilk=${P5}`);
    expect(first).toMatch(/aria-disabled="true"[^>]*>Sprint 5/);
    expect(first.indexOf(`ilk=${P4}`)).toBeLessThan(first.indexOf("Sprint 5<"));
    // Diğer seçim bağlantıda korunur.
    expect(first).toContain(`ikinci=${P5}`);
    // ●: Sprint 5 seçili; Sprint 3 ○ tarafında seçili olduğu için kapalı.
    expect(second).toMatch(new RegExp(`ikinci=${P5}[^"]*" aria-current="page"`));
    expect(second).toContain(`ikinci=${P4}`);
    expect(second).not.toContain(`ikinci=${P3}`);
    expect(second).toContain(`ilk=${P3}`);
    expect(option(first, P4)).not.toBe("");
  });

  it("does not force the order: a newer period can be picked as ○ (the page swaps the pair)", () => {
    // ○ = Sprint 4, ● = Sprint 3 seçilmiş gibi: Sprint 5 ○ tarafında da seçilebilir.
    const [first] = pickers(render(page({ firstId: P4, secondId: P3 })));
    expect(first).toContain(`ilk=${P5}`);
    expect(first).toMatch(/aria-disabled="true"[^>]*>Sprint 3/);
  });

  it("names both periods in the type scores legend from the chosen comparison", () => {
    const html = render(page());
    const card = text(html.slice(html.indexOf("Değerlendirme türleri")));
    expect(card).toContain("Sprint 3 Sprint 5");
  });

  it("keeps the chosen relation when another period is picked", () => {
    const [first, second] = pickers(render(page({ relation: "teammate" })));
    expect(first).toContain("iliski=teammate");
    expect(second).toContain("iliski=teammate");
  });

  it("offers a chip for each relation in the table, with Tümü chosen by default", () => {
    const relationForm = render(page()).split("</form>")[0]!;
    const relationStart = relationForm.lastIndexOf("<form");
    expect(relationStart).toBeGreaterThan(-1);
    expect(text(relationForm)).toContain("İlişki Tümü Öz Akran");
    expect(relationForm).not.toContain('value="program_team"');
    // Efe rev28: Program ekibi is offered too, passive with the reason, since neither period has it.
    expect(text(relationForm)).toContain(`Program ekibi ${NO_PROGRAM_TEAM_MESSAGE}`);
    expect(relationForm.match(/<button[^>]*>Program ekibi<\/button>/)?.[0]).toContain('disabled=""');
    expect(relationForm.match(/<button[^>]*value=""[^>]*>/)?.[0]).toContain('aria-pressed="true"');
    // The period choice travels with the relation chips.
    expect(relationForm).toContain(`name="ilk" value="${P3}"`);
    expect(relationForm).toContain(`name="ikinci" value="${P5}"`);
  });

  it("shows one row per competency when a relation is chosen, without the relation column", () => {
    const html = render(page({ relation: "teammate" }));
    const table = text(html.slice(html.indexOf("<table"), html.indexOf("</table>")));
    expect(table).toContain("Sorumluluk 3,6 4,1 +0,5 Artış");
    expect(table).not.toContain("İlişki");
    expect(table).not.toContain("Problem çözme");
  });

  it("keeps the relation chips as a GET form that still works without JavaScript (rev29)", () => {
    const html = render(page({ relation: "teammate" }));
    const relationForm = html.slice(html.lastIndexOf("<form", html.indexOf("İlişki</legend>")));
    expect(relationForm.slice(0, relationForm.indexOf(">"))).toMatch(/method="get"/);
    expect(relationForm.slice(0, relationForm.indexOf(">"))).toContain('action="/sonuclarim/karsilastir"');
    expect(relationForm.match(/<button[^>]*value="teammate"[^>]*>/)?.[0]).toContain('aria-pressed="true"');
  });

  it("shows the type scores as numbers and badges only, without the 0–5 dot track (rev29)", () => {
    const html = render(page());
    const card = html.slice(html.indexOf("Değerlendirme türleri"), html.indexOf("Yetkinlik karşılaştırması"));
    expect(card).not.toContain("left:");
    expect(text(card)).not.toMatch(/0 1 2 3 4 5/);
  });

  it("lists every competency as a card for narrow screens", () => {
    const html = render(page());
    const list = text(html.slice(html.lastIndexOf('<ul class="flex flex-col gap-3 sm:hidden">')));
    expect(list).toContain("Sorumluluk Öz 3,9 → 3,9 Değişmedi 0,0 Akran 3,6 → 4,1 Artış +0,5");
    expect(list).toContain(`Problem çözme Öz — → 3,5 Karşılaştırılamaz ${COMPARISON_REASONS.noData}`);
  });

  it("shows a hidden overall score as — with the reason, and no difference", () => {
    const shown = text(
      render(
        page({
          comparison: {
            ...comparison,
            overall: {
              first: null,
              second: 4,
              difference: null,
              reason: COMPARISON_REASONS.insufficientResponses,
              firstStatus: "insufficient_responses",
              secondStatus: "scored",
            },
          },
        }),
      ),
    );
    expect(shown).toContain(`Genel değişim — → 4,0 Fark hesaplanmadı: ${COMPARISON_REASONS.insufficientResponses}`);
  });

  it("says so when no competency is scored in both periods", () => {
    const shown = text(
      render(page({ comparison: { ...comparison, rows: [comparison.rows[1]] } })),
    );
    expect(shown).toContain(COMPARISON_MESSAGES.noCommonCompetency);
  });

  it("explains a single published period and links back to the results (AC1, AC9)", () => {
    const html = render(
      page({ periods: [periods[0]], firstId: null, secondId: null, comparison: null, notEnoughPeriods: true }),
    );
    expect(text(html)).toContain(COMPARISON_MESSAGES.notEnoughPeriods);
    expect(html).toContain('href="/sonuclarim"');
    expect(html).not.toContain("<form");
  });
});
