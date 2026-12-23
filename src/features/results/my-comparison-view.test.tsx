import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./journey-line-chart", () => ({ JourneyLineChart: () => null }));

import { COMPARISON_REASONS, type MyPeriodComparison } from "./compare-my-periods";
import type { MyComparisonPageData } from "./my-comparison-data";
import { COMPARISON_MESSAGES, MyComparisonView } from "./my-comparison-view";
import type { JourneyPeriod } from "./my-journey";

const P3 = "00000000-0000-4000-8000-000000000003";
const P4 = "00000000-0000-4000-8000-000000000004";
const P5 = "00000000-0000-4000-8000-000000000005";

// Newest first, as the loader returns them.
const periods = [
  { id: P5, title: "Sprint 5" },
  { id: P4, title: "Sprint 4" },
  { id: P3, title: "Sprint 3" },
];

const weights = [
  { relation: "self", weight: 20 },
  { relation: "teammate", weight: 40 },
  { relation: "mentor", weight: 40 },
] as const;

function journeyPeriod(id: string, title: string, overall: number | null, base: number): JourneyPeriod {
  const scores = { self: base + 0.4, teammate: base, mentor: base, program_team: null };
  const item = (competencyId: string, name: string, add: number) => ({
    id: competencyId,
    name,
    overall: base + add,
    others: base + add,
    scores,
    selfGapLabel: null,
  });
  return {
    id,
    title,
    overall,
    others: base,
    scores,
    weights: [...weights],
    competencies: [item("c1", "Sorumluluk", 0), item("c2", "Problem çözme", id === P5 ? 0.3 : 0), item("c3", "İletişim", 0)],
  };
}

const s3 = journeyPeriod(P3, "Sprint 3", 3.4, 3.2);
const s4 = journeyPeriod(P4, "Sprint 4", 3.5, 3.4);
const s5 = journeyPeriod(P5, "Sprint 5", 4, 3.8);

const details: MyPeriodComparison = {
  first: { id: P3, title: "Sprint 3" },
  second: { id: P5, title: "Sprint 5" },
  overall: null,
  types: [],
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
    iterations: new Map(),
    firstId: P3,
    secondId: P5,
    journey: [s3, s4, s5],
    comparison: { first: s3, second: s5, details },
    relation: null,
    ...overrides,
  };
}

const render = (data: MyComparisonPageData) => renderToStaticMarkup(<MyComparisonView data={data} />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
// The pickers are listboxes; their options are also plain links inside <noscript>.
const pickers = (html: string) => html.split("<noscript>").slice(1).map((part) => part.split("</noscript>")[0]!.replace(/&amp;/g, "&"));

describe("MyComparisonView", () => {
  it("shows both overall scores with the signed difference and the extremes (AC2, AC3)", () => {
    const shown = text(render(page()));
    // Between the difference and the sentence: the zoomed axis ticks and its scale note (Efe 23 Ara, shared ScoreRail).
    expect(shown).toMatch(/Sprint 3 3,4 \+0,6 [\d, ]+Ölçek: 3,25–4,25 En çok değişen Problem çözme, en az değişen İletişim ve Sorumluluk Sprint 5 4,0/);
    expect(render(page())).toContain('data-slot="change-line"');
  });

  it("explains a missing overall score and calculates no difference", () => {
    const noScore = { ...s3, overall: null };
    const shown = text(render(page({ comparison: { first: noScore, second: s5, details } })));
    expect(shown).toContain("Sprint 3 — Fark hesaplanmadı");
  });

  it("has one bar pair per relation and names the largest change", () => {
    const html = render(page());
    const card = text(html.slice(html.indexOf("Kim nasıl değerlendirdi?"), html.indexOf("Bütün sprintlerdeki")));
    expect(card).toContain("Akran Sprint 3: 3,2 Sprint 5: 3,8");
    expect(card).toContain("Program ekibi Sprint 3: — Sprint 5: —");
    expect(card).toContain("+0,6.");
  });

  it("lists every competency next to the profile chart", () => {
    const html = render(page());
    const card = text(html.slice(html.indexOf("Yetkinlik profilin")));
    expect(card).toContain("Problem çözme 3,2 → 4,1 +0,9 Artış");
    expect(card).toContain("3 yetkinlikte ilerledin. En çok Problem çözme, +0,9.");
  });

  it("swaps the sides and keeps the relation", () => {
    const html = render(page({ relation: "teammate" })).replace(/&amp;/g, "&");
    expect(html).toContain(`href="/sonuclarim/karsilastir?ilk=${P5}&ikinci=${P3}&iliski=teammate"`);
  });

  it("does not say ilerledin when the first side is the newer period", () => {
    const html = render(page({ firstId: P5, secondId: P3, comparison: { first: s5, second: s3, details } }));
    const card = html.slice(html.indexOf("Yetkinlik profilin"));
    expect(text(card)).not.toContain("ilerledin");
    expect(text(html)).toContain("−0,6");
  });

  it("closes the other side's period in each picker (AC1)", () => {
    const [first, second] = pickers(render(page()));
    expect(first).toContain(`ilk=${P4}&ikinci=${P5}`);
    expect(first).not.toContain(`ilk=${P5}`);
    expect(first).toMatch(/aria-disabled="true"[^>]*>Sprint 5/);
    expect(second).toContain(`ilk=${P3}&ikinci=${P4}`);
    expect(second).not.toContain(`ikinci=${P3}`);
  });

  it("offers a Dönem choice only with several iterations; the sprint list then holds that iteration", () => {
    const bahar = { id: "1", name: "Bahar 2026" };
    const guz = { id: "2", name: "Güz 2026" };
    const iterations = new Map([[P3, bahar], [P4, guz], [P5, guz]]);
    const [donem, sprint] = pickers(render(page({ iterations })));
    // Güz opens its newest sprint that the other side has not taken.
    expect(donem).toContain(`ilk=${P4}&ikinci=${P5}`);
    expect(donem).toMatch(/aria-current="page"[^>]*>Bahar 2026/);
    expect(sprint).toContain("Sprint 3");
    expect(sprint).not.toContain("Sprint 4");
    expect(pickers(render(page()))).toHaveLength(2);
  });

  it("keeps all scores in the details table; opened when a relation is chosen", () => {
    const html = render(page());
    const shown = text(html);
    // Efe (23 Ara): one row per competency × relation with a dumbbell and the change; the plain table is a button.
    expect(shown).toContain("Sorumluluk Öz S3: 3,9, S5: 3,9 3,9 — Değişmedi Akran S3: 3,6, S5: 4,1 3,6 4,1 +0,5");
    expect(shown).toContain(`Problem çözme Öz S3: —, S5: 3,5 3,5 Karşılaştırılamaz ${COMPARISON_REASONS.noData}`);
    expect(shown).toContain("Tablo olarak göster");
    expect(html).not.toContain("Fark = ikinci − birinci");
    expect(html).toContain(">İlişki</span>");
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(render(page({ relation: "self" }))).toMatch(/<details[^>]* open/);
  });

  it("asks for two different periods when the same one is chosen twice", () => {
    expect(text(render(page({ firstId: P3, secondId: P3, comparison: null })))).toContain(COMPARISON_MESSAGES.samePeriod);
  });

  it("explains a single period with what can already be read, and no periods with the steps", () => {
    const single = text(render(page({ periods: [periods[2]], journey: [s3], firstId: null, secondId: null, comparison: null })));
    expect(single).toContain("Karşılaştırma ikinci sprintle açılır");
    expect(single).toContain("Akran Sprint 3: 3,2");
    const none = render(page({ periods: [], journey: [], firstId: null, secondId: null, comparison: null }));
    expect(text(none)).toContain("Karşılaştıracak sonucun henüz yok");
    expect(none).toContain('href="/degerlendirmelerim"');
  });
});
