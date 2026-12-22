import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { summarizeChanges } from "./change-summary";
import { ChangeBars, ChangeKpis } from "./change-visuals";

const items = [
  { label: "İletişim", difference: 0.4 },
  { label: "Sahiplik", difference: -0.2 },
  { label: "Teknik", difference: 0.9 },
  { label: "Takım", difference: null },
];

describe("summarizeChanges", () => {
  it("farkı olmayanı dışarıda bırakır, en iyi/en kötüyü ve ortalamayı bulur", () => {
    const summary = summarizeChanges(items);
    expect(summary.ranked.map((item) => item.label)).toEqual(["Teknik", "İletişim", "Sahiplik"]);
    expect(summary.best?.label).toBe("Teknik");
    expect(summary.worst?.label).toBe("Sahiplik");
    expect(summary.average).toBe(0.4);
  });

  it("hiç fark yoksa boş döner (sıfır uydurmaz)", () => {
    const summary = summarizeChanges([{ label: "A", difference: null }]);
    expect(summary).toEqual({ ranked: [], best: null, worst: null, average: null });
  });
});

describe("ChangeKpis ve ChangeBars", () => {
  it("özet kartlarını ve işaretli değerleri yazar", () => {
    const html = renderToStaticMarkup(<ChangeKpis items={items} />);
    expect(html).toContain("En çok gelişen");
    expect(html).toContain("Teknik");
    expect(html).toContain("En yavaş ilerleyen");
    expect(html).toContain("Sahiplik");
  });

  it("fark yoksa hiçbir şey çizmez", () => {
    const none = [{ label: "A", difference: null }];
    expect(renderToStaticMarkup(<ChangeKpis items={none} />)).toBe("");
    expect(renderToStaticMarkup(<ChangeBars title="T" items={none} />)).toBe("");
  });

  it("çubuk kartı başlığı ve her satırı gösterir", () => {
    const html = renderToStaticMarkup(<ChangeBars title="Yetkinlik bazında değişim" items={items} />);
    expect(html).toContain("Yetkinlik bazında değişim");
    expect(html).toContain("İletişim");
    expect(html).not.toContain("Takım");
  });
});
