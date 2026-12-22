import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { countLevels, LevelDistribution } from "./level-distribution";

const at = (rank: number | null) => ({ levelRank: rank === null ? null : { rank, total: 2 } });
const levels = [
  { label: "Başlangıç", minScore: 1, maxScore: 2.99 },
  { label: "İleri", minScore: 3, maxScore: 5 },
];

describe("LevelDistribution", () => {
  it("seviye başına kişi sayar; seviyesi olmayan ayrı, sıfır sayılmaz", () => {
    expect(countLevels([at(2), at(2), at(1), at(null)], 2)).toEqual({ counts: [1, 2], unplaced: 1 });
    const html = renderToStaticMarkup(<LevelDistribution people={[at(2), at(null)]} levels={levels} />);
    expect(html).toMatch(/Başlangıç<\/span><b[^>]*>0</);
    expect(html).toMatch(/İleri<\/span><b[^>]*>1</);
    expect(html).toMatch(/1(<!-- -->)? kişinin seviyesi yok/);
  });

  it("hiç kimsenin seviyesi yoksa çizilmez", () => {
    expect(renderToStaticMarkup(<LevelDistribution people={[at(null)]} levels={levels} />)).toBe("");
    expect(renderToStaticMarkup(<LevelDistribution people={[]} levels={[]} />)).toBe("");
  });
});
