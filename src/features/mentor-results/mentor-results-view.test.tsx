import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { MentorResultsData } from "./load-mentor-results";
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
    expect(html).toContain("Üye değerlendirmeleri anonimdir");
    // Every period: mean of 3,9 and 4,1; best and weakest competency; 8 + 9 evaluations.
    expect(html).toContain("Genel ortalama: 4,0");
    expect(html).toMatch(/En yüksek[\s\S]*?4,3[\s\S]*?Teknik kararlar[\s\S]*?En düşük[\s\S]*?3,7[\s\S]*?Ürün kararları/);
    // Two teams, one iteration: only the team can be chosen; it opens that team's newest period.
    expect(html).toContain(">Ekip<");
    expect(html).toContain('href="/sonuclarim?donem=p9"');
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
    expect(html).toContain('href="/sonuclarim?donem=p1"');
  });

  it("has the three tabs, keeps the period and shows only the chosen one", () => {
    const data: MentorResultsData = {
      periods: [{ id: "p1", label: "Sprint 1" }],
      selectedPeriod: { id: "p1", label: "Sprint 1" },
      overallScore: 3.8,
      overallDelta: null,
      competencies: [],
      scope: null,
      journey: {
        points: [
          { periodId: "p0", label: "Sprint 1", overall: 3.5, byCompetency: { c1: 3.5 }, evaluatorCount: 4 },
          { periodId: "p1", label: "Sprint 2", overall: 3.8, byCompetency: { c1: 3.9 }, evaluatorCount: 4 },
        ],
        competencies: [{ id: "c1", name: "İletişim" }],
      },
    };
    const growth = renderToStaticMarkup(<MentorResultsView data={data} view="gelisim" commentCount={6} comments={<p>yorum metni</p>} />);
    expect(growth).toContain("Yorumlar (6)");
    expect(growth).toContain('href="/sonuclarim?donem=p1&amp;gorunum=yorumlar"');
    expect(growth).toMatch(/Yetkinlikler zaman içinde[\s\S]*İletişim[\s\S]*3,5[\s\S]*3,9[\s\S]*\+0,4/);
    expect(growth).not.toContain("yorum metni");
    expect(growth).not.toContain("Yetkinlik bazında");
    const comments = renderToStaticMarkup(<MentorResultsView data={data} view="yorumlar" comments={<p>yorum metni</p>} />);
    expect(comments).toContain("yorum metni");
    expect(comments).not.toContain("Genel ortalama");
    // Unread comments have no count.
    expect(comments).toContain(">Yorumlar<");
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
