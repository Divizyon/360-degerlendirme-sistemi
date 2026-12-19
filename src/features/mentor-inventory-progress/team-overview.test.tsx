import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { endInventorySummary } from "./end-inventory";
import { buildTeamProgress } from "./inventory-progress";
import type { SectionProgressRow } from "./schemas";
import { TeamOverview } from "./team-overview";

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

describe("endInventorySummary", () => {
  it("bitiş sonucu olmayanları bekleyen sayar", () => {
    const summary = endInventorySummary(progress);
    expect(summary.filled).toBe(1);
    expect(summary.total).toBe(2);
    expect(summary.waiting.map((member) => member.name)).toEqual(["Ece Yıldız"]);
  });
});

describe("TeamOverview", () => {
  it("fark çubuklarını, dolduran sayısını, bekleyenleri ve ısı haritasını gösterir", () => {
    const html = renderToStaticMarkup(<TeamOverview progress={progress} />);
    expect(html).toContain("Ekip ortalaması farkı");
    expect(html).toContain("1 / 2");
    expect(html).toContain("Bitiş envanteri bekleniyor");
    expect(html).toContain("Üye × form bölümü");
    expect(html).toContain("+0,6");
    expect(html).toContain("−0,4");
  });
});

describe("TeamOverview — bekleyen üye satırı", () => {
  it("bitiş envanteri bekleyen üyenin hücrelerini taralı ve \"—\" gösterir (prototip menv)", () => {
    const html = renderToStaticMarkup(<TeamOverview progress={progress} />);
    // Ece Yıldız'ın iki bölümü taralı; Deniz Arslan'ınki değil.
    expect(html.match(/repeating-linear-gradient/g)).toHaveLength(2);
    expect(html).toContain('title="Bitiş envanteri bekleniyor"');
  });
});
