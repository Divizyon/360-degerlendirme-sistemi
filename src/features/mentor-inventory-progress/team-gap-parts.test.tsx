import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildTeamProgress } from "./inventory-progress";
import type { SectionProgressRow } from "./schemas";
import { GapHeatmap, SectionGapBars, gapTint } from "./team-gap-parts";

function row(participant: string, section: string, position: number, baseline: number, end: number | null) {
  return {
    participant_id: participant,
    iteration_id: 2,
    team_id: 10,
    section,
    section_position: position,
    baseline_score: baseline,
    end_score: end,
    inventory_gap: end === null ? null : end - baseline,
    compared_question_count: end === null ? 0 : 4,
  } satisfies SectionProgressRow;
}

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const progress = buildTeamProgress(
  [row(A, "İletişim", 1, 3.2, 3.8), row(A, "Teknik", 2, 3.8, 3.4), row(B, "İletişim", 1, 3, null), row(B, "Teknik", 2, 3, null)],
  new Map([
    [A, "Deniz Arslan"],
    [B, "Ece Yıldız"],
  ]),
);

describe("gapTint", () => {
  it("boş ve sıfır farkı nötr bırakır", () => {
    expect(gapTint(null)).toBe("var(--bg-muted)");
    expect(gapTint(0)).toBe("var(--bg-muted)");
  });

  it("artışı yeşil, düşüşü kırmızı token ile karıştırır", () => {
    expect(gapTint(0.4)).toContain("--status-success-fg");
    expect(gapTint(-0.4)).toContain("--status-error-fg");
  });
});

describe("GapHeatmap ve SectionGapBars", () => {
  it("üye × bölüm hücrelerini işaretli yazar, bitişi olmayan hücrede — gösterir", () => {
    const html = renderToStaticMarkup(<GapHeatmap progress={progress} />);
    expect(html).toContain("+0,6");
    expect(html).toContain("−0,4");
    expect(html).toContain("Ece Yıldız");
    expect(html).toContain("—");
  });

  it("bölüm başına ekip ortalaması farkını gösterir", () => {
    const html = renderToStaticMarkup(<SectionGapBars progress={progress} />);
    expect(html).toContain("İletişim");
    expect(html).toContain("Teknik");
    expect(html).toContain("1 üye karşılaştırıldı");
  });
});
