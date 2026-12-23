// Sonuçlar özeti (086): özet satırı, büyük kart ve sprint sütunları. Örnek veri; gerçek kişi yok.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ResultsSummaryModel, SprintColumn } from "./results-overview";
import { ResultsSummarySection, resultsSubtitle } from "./results-overview-view";
import { SprintSparkColumn } from "./sprint-spark-column";

const months = (values: (number | null)[]) =>
  ["Eyl", "Eki", "Kas", "Ara"].map((label, index) => ({ label, value: values[index] ?? null }));

const column = (overrides: Partial<SprintColumn>): SprintColumn => ({
  sprintId: 1,
  name: "Sprint 1",
  people: 6,
  score: 4.19,
  delta: 0.14,
  trend: "up",
  points: months([3.98, 4.02, 4.05, 4.19]),
  previousIndex: 2,
  href: "/donemler/sprint/1?donem=7",
  ...overrides,
});

const model: ResultsSummaryModel = {
  average: 4.15,
  averageDelta: 0.07,
  previousLabel: "Kasım",
  previousAverage: 4.08,
  previousCaption: "Kasım'da 4,08",
  participation: { percent: 88, submitted: 98, expected: 112 },
  headline: "Üç sprint yükseldi, Günlük geriledi",
  subtitle: "Sprintlerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için sprinte tıklayın.",
  sprintCount: 4,
  peopleCount: 23,
  columns: [
    column({}),
    column({ sprintId: 2, name: "Sprint 2", delta: 0.09, href: "/donemler/sprint/2?donem=7" }),
    column({ sprintId: 3, name: "Sprint 3", delta: 0.03, href: "/donemler/sprint/3?donem=7" }),
    column({
      sprintId: 4,
      name: "Günlük",
      score: 3.95,
      delta: -0.1,
      trend: "down",
      points: months([4.1, 4.08, 4.05, 3.95]),
      href: "/donemler/sprint/4?donem=7",
    }),
  ],
  periods: [{ iterationId: 7, name: "Aralık 2026" }],
  iterationId: 7,
};

describe("ResultsSummarySection", () => {
  it("summary row: very large average, delta with the previous month and participation", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={model} />);

    expect(html).toContain("4,15");
    expect(html).toContain("Genel puan ortalaması, 5 üzerinden");
    expect(html).toMatch(/status-success-fg[^"]*"[^>]*>\+0,07</);
    expect(html).toContain("Kasım&#x27;da 4,08");
    expect(html).toContain("Katılım");
    expect(html).toContain("%88");
    expect(html).toContain("98 / 112 form");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="88"');
  });

  it("a falling average is red with a real minus sign", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={{ ...model, averageDelta: -0.07 }} />);
    expect(html).toMatch(/status-error-fg[^"]*"[^>]*>\u22120,07</);
  });

  it("without a previous period the second line is hidden", () => {
    const html = renderToStaticMarkup(
      <ResultsSummarySection model={{ ...model, averageDelta: null, previousAverage: null, previousLabel: null, previousCaption: null }} />,
    );
    expect(html).toContain("Genel puan ortalaması, 5 üzerinden");
    expect(html).not.toContain("Kasım&#x27;da");
    expect(html).not.toContain("+0,07");
  });

  it("big card: headline, subtitle and one link column per sprint in the model's order, 4/2/1 columns", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={model} />);

    expect(html).toContain("Üç sprint yükseldi, Günlük geriledi</h2>");
    expect(html).toContain("Kasım&#x27;a göre Aralık&#x27;taki değişim. Ayrıntı için sprinte tıklayın.");
    expect(html).toContain("grid-cols-1 sm:grid-cols-2 lg:grid-cols-4");

    const hrefs = [...html.matchAll(/href="(\/donemler\/sprint\/\d)/g)].map((match) => match[1]);
    expect(hrefs).toEqual(["/donemler/sprint/1", "/donemler/sprint/2", "/donemler/sprint/3", "/donemler/sprint/4"]);
    expect(html.match(/<li /g)).toHaveLength(4);
  });

  it("no columns: no empty grid", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={{ ...model, columns: [] }} />);
    expect(html).not.toContain('aria-label="Sprintler"');
  });
});

describe("SprintSparkColumn", () => {
  it("rising: name, people, green +delta and 'arttı'; whole column is one link with a sparkline", () => {
    const html = renderToStaticMarkup(<SprintSparkColumn column={column({})} />);

    expect(html).toContain("Sprint 1");
    expect(html).toContain("6 kişi");
    expect(html).toMatch(/status-success-fg[^"]*">\+0,14</);
    expect(html).toContain("arttı");
    expect(html).toContain('href="/donemler/sprint/1?donem=7"');
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('aria-label="Genel puan seyri: Eyl 3,98, Eki 4,02, Kas 4,05, Ara 4,19"');
    expect(html).not.toContain("data-falling");
  });

  it("falling: red −delta, 'azaldı', orange top border and a lighter background", () => {
    const html = renderToStaticMarkup(
      <SprintSparkColumn column={column({ name: "Günlük", delta: -0.1, trend: "down", score: 3.95 })} />,
    );
    expect(html).toMatch(/status-error-fg[^"]*">\u22120,10</);
    expect(html).toContain("azaldı");
    expect(html).toContain('data-falling="true"');
    expect(html).toContain("bg-[var(--accent-subtle)]");
    expect(html).toContain("bg-[var(--accent-default)]");
  });

  it("unchanged: 'değişmedi'", () => {
    const html = renderToStaticMarkup(<SprintSparkColumn column={column({ delta: 0, trend: "flat" })} />);
    expect(html).toContain("0,00");
    expect(html).toContain("değişmedi");
  });

  it("without a previous period: the score itself and 'puan'; unknown people count is hidden", () => {
    const html = renderToStaticMarkup(
      <SprintSparkColumn
        column={column({ delta: null, trend: "none", score: 4.31, previousIndex: null, people: null, points: months([4.31]).slice(0, 1) })}
      />,
    );
    expect(html).toContain(">4,31<");
    expect(html).toContain(">puan<");
    expect(html).not.toContain("kişi");
    expect(html).not.toContain("arttı");
  });
});

describe("resultsSubtitle", () => {
  it("writes sprint and people counts; people hidden when unknown; plain product name without data", () => {
    expect(resultsSubtitle({ sprintCount: 4, peopleCount: 23 })).toBe("360° Değerlendirme · 4 sprint, 23 kişi");
    expect(resultsSubtitle({ sprintCount: 4, peopleCount: null })).toBe("360° Değerlendirme · 4 sprint");
    expect(resultsSubtitle(null)).toBe("360° Değerlendirme");
  });
});
