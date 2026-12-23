import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MentorResultsView } from "./mentor-results-view";

describe("MentorResultsView", () => {
  it("shows the prototype msonuc parts", () => {
    const html = renderToStaticMarkup(
      <MentorResultsView
        data={{
          periods: [
            { id: "p2", label: "Seed Sprint 2" },
            { id: "p1", label: "Seed Sprint 1" },
          ],
          selectedPeriod: { id: "p2", label: "Seed Sprint 2" },
          overallScore: 3.8,
          overallDelta: 0.3,
          evaluatorCount: 4,
          competencies: [{ competencyId: "c1", name: "İletişim", score: 3.9, delta: -0.1 }],
          scope: { iterations: [{ key: "1", label: "Güz", periodId: "p2" }], iterationKey: "1", teams: [
            { key: "1", label: "360° Değerlendirme", periodId: "p2" },
            { key: "2", label: "Program İzleme", periodId: "p9" },
          ], teamKey: "1" },
          journey: {
            points: [
              { periodId: "p1", label: "Sprint 1", overall: 3.9, byCompetency: { c1: 4.1, c2: 3.6 }, evaluatorCount: 8 },
              { periodId: "p2", label: "Sprint 2", overall: 4.1, byCompetency: { c1: 4.5, c2: 3.8 }, evaluatorCount: 9 },
            ],
            competencies: [
              { id: "c1", name: "Teknik kararlar" },
              { id: "c2", name: "Ürün kararları" },
            ],
          },
        }}
      />,
    );
    expect(html).toContain("Sonuçlarım");
    // Efe (23 Ara): no description under the title (the period is in the select).
    expect(html).not.toContain("Ekibindeki üyelerin sana yaptığı değerlendirmenin özeti");
    expect(html).toContain("<b>anonimdir</b>");
    // Every period: mean of 3,9 and 4,1; best and weakest competency; 8 + 9 evaluations.
    expect(html).toContain("Genel ortalama: 4,0");
    expect(html).toMatch(/En yüksek[\s\S]*?4,3[\s\S]*?Teknik kararlar[\s\S]*?En düşük[\s\S]*?3,7[\s\S]*?Ürün kararları/);
    // Two teams, one iteration: only the team can be chosen; it opens that team's newest period.
    expect(html).toContain(">Ekip<");
    expect(html).toContain('href="?donem=p9"');
    expect(html).not.toContain("İterasyon");
    expect(html).toContain("2 dönemde 17 değerlendirme");
    expect(html).toContain("S1 – S2");
    expect(html).toContain("İlk sprintten bu yana toplam");
    expect(html.match(/data-journey-delta/g)).toHaveLength(1);
    expect(html).toMatch(/Eksen (<!-- -->)?[\d,]+–[\d,]+(<!-- -->)? aralığında yakınlaştırılmıştır/);
    expect(html).toContain("4 üye değerlendirdi");
    expect(html).toContain("Yetkinlik bazında");
    expect(html).toContain("Önceki dönemle karşılaştırma");
    expect(html).toContain("İletişim");
    // Dönem seçimi ortak açılır seçimle (?donem=).
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toMatch(/href="\?donem=[^"]*"/);
  });

  it("leaves the evaluator count out when it is unknown", () => {
    const html = renderToStaticMarkup(
      <MentorResultsView
        data={{
          periods: [{ id: "p1", label: "Seed Sprint 1" }],
          selectedPeriod: { id: "p1", label: "Seed Sprint 1" },
          overallScore: 3.8,
          overallDelta: null,
          evaluatorCount: null,
          competencies: [],
          scope: null, journey: { points: [], competencies: [] },
        }}
      />,
    );
    expect(html).not.toContain("üye değerlendirdi");
  });

  it("shows the empty state before results are published", () => {
    const html = renderToStaticMarkup(
      <MentorResultsView
        data={{ periods: [], selectedPeriod: null, overallScore: null, overallDelta: null, competencies: [], scope: null, journey: { points: [], competencies: [] } }}
      />,
    );
    expect(html).toContain("Sonuçlar henüz yayımlanmadı");
    expect(html).toContain('href="/degerlendirmelerim"');
  });
});
