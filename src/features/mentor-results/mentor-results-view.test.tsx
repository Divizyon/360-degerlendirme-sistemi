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
        }}
      />,
    );
    expect(html).toContain("Sonuçlarım");
    // Efe (23 Ara): no description under the title (the period is in the select).
    expect(html).not.toContain("Ekibindeki üyelerin sana yaptığı değerlendirmenin özeti");
    expect(html).toContain("<b>anonimdir</b>");
    expect(html).toContain("Genel puan");
    expect(html).toContain("önceki döneme göre");
    expect(html).toContain("4 üye değerlendirdi");
    expect(html).toContain("Yetkinlik bazında");
    expect(html).toContain("Önceki dönemle karşılaştırma");
    expect(html).toContain("İletişim");
    // Dönem seçimi ortak açılır seçimle (?donem=).
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toMatch(/href="\?donem=[^"]*"/);
  });

  it("shows a dash when evaluator count is unknown", () => {
    const html = renderToStaticMarkup(
      <MentorResultsView
        data={{
          periods: [{ id: "p1", label: "Seed Sprint 1" }],
          selectedPeriod: { id: "p1", label: "Seed Sprint 1" },
          overallScore: 3.8,
          overallDelta: null,
          evaluatorCount: null,
          competencies: [],
        }}
      />,
    );
    expect(html).toContain("—");
    expect(html).not.toContain("üye değerlendirdi");
  });

  it("shows the empty state before results are published", () => {
    const html = renderToStaticMarkup(
      <MentorResultsView
        data={{ periods: [], selectedPeriod: null, overallScore: null, overallDelta: null, competencies: [] }}
      />,
    );
    expect(html).toContain("Sonuçlar henüz yayımlanmadı");
    expect(html).toContain('href="/degerlendirmelerim"');
  });
});
