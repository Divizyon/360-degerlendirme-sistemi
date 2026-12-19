import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { CompetencyTrendPeriodPoint, TrendSeriesPoint } from "./competency-trend";
import { seriesWithData, TrendDetailCards, TrendKpis, trendChangeItems } from "./competency-trend-overview";

const s = (score: number | null): TrendSeriesPoint => ({
  score,
  status: score === null ? "missing" : "comparable",
  deltaFromPrevious: null,
  isProgress: false,
});

function point(title: string, self: number | null, peer: number | null): CompetencyTrendPeriodPoint {
  return {
    periodId: title,
    periodTitle: title,
    dateIso: "2026-01-01",
    dateLabel: "1 Ocak",
    scaleKey: "1-5",
    self: s(self),
    peer: s(peer),
    mentor: s(null),
    programTeam: s(null),
  } as CompetencyTrendPeriodPoint;
}

const points = [point("Başlangıç", 3, 3.5), point("Sprint 1", 3.6, 3.3)];

describe("trendChangeItems", () => {
  it("kaynak başına ilk → son farkı verir, iki dönemi olmayan kaynakta null", () => {
    const items = trendChangeItems(points);
    expect(items[0].difference).toBeCloseTo(0.6);
    expect(items[1].difference).toBeCloseTo(-0.2);
    expect(items[2].difference).toBeNull();
  });
});

describe("TrendKpis ve TrendDetailCards", () => {
  it("KPI'ları, radar, değişim ve ısı haritası kartlarını gösterir", () => {
    const kpis = renderToStaticMarkup(<TrendKpis points={points} />);
    expect(kpis).toContain("En çok gelişen");
    expect(kpis).toContain("Öz değerlendirme");
    expect(kpis).toContain("Genel değişim");
    const cards = renderToStaticMarkup(<TrendDetailCards points={points} />);
    expect(cards).toContain("Önce / sonra");
    expect(cards).toContain("Değişim");
    expect(cards).toContain("Isı haritası");
    expect(cards).toContain("3,6");
  });

  it("seçili çifti radar ve değişimde, bütün dönemleri ısı haritasında kullanır", () => {
    const three = [...points, point("Sprint 2", 4.1, 3.4)];
    const html = renderToStaticMarkup(<TrendDetailCards points={three} pair={three.slice(-2)} />);
    expect(html).toContain("Sprint 1 → Sprint 2");
    expect(html).toContain("Başlangıç"); // ısı haritası sütunu
  });

  it("fark yoksa KPI'larda — gösterir", () => {
    const html = renderToStaticMarkup(<TrendKpis points={[point("A", 3, null)]} />);
    expect(html).toContain("—");
  });
});

describe("seriesWithData (TV3 E3a)", () => {
  it("drops sources without a score in any period from the heat map", () => {
    expect(seriesWithData(points).map((series) => series.key)).toEqual(["self", "peer"]);
    const html = renderToStaticMarkup(<TrendDetailCards points={points} />);
    expect(html).not.toContain("Program yürütücüsü ·");
  });

  it("keeps every source when nothing is scored", () => {
    expect(seriesWithData([point("A", null, null)])).toHaveLength(4);
  });
});
