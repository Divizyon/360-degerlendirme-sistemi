import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/karsilastirma/gelisim", useRouter: () => ({ push: vi.fn() }) }));

import type { CompetencyScoreRow } from "./comparison";
import { GrowthComparisonView } from "./comparison-view";
import { GrowthHomeView } from "./growth-home-view";
import { loadGrowthPage, type LoadGrowthDeps } from "./load-growth-comparison";
import { ADA, CEM, sampleRows } from "./test-rows";
import type { GrowthRows } from "./dataset";

const NAMES = ["İletişim", "Takım çalışması", "Çözüm"].map((name, i) => ({ id: `c${i}`, name }));

async function render(query: Record<string, string>, rows: GrowthRows = sampleRows(), score?: null) {
  const deps: LoadGrowthDeps = {
    authorize: async () => ({ ok: true }),
    readRows: async () => rows,
    readCompetencyScores: async (periodIds, people) =>
      rows.overallScores
        .filter((row) => periodIds.includes(row.periodId) && (!people || people.includes(row.participantId)))
        .flatMap((row) =>
          NAMES.map((name): CompetencyScoreRow => ({
            ...row,
            score: score === null ? null : row.score,
            competencyId: name.id,
            raterType: null,
          })),
        ),
    readTypeScores: async (periodIds) =>
      rows.overallScores
        .filter((row) => periodIds.includes(row.periodId) && !row.periodId.startsWith("s1"))
        .map((row) => ({ ...row, type: "self" as const })),
    readCompetencies: async () => NAMES,
    now: () => new Date("2026-12-22T09:00:00Z"),
    logError: (error) => {
      throw error;
    },
  };
  const result = await loadGrowthPage(query, deps);
  if (!result.ok) throw new Error(result.message);
  return renderToStaticMarkup(
    result.data.view === "home" ? <GrowthHomeView home={result.data.home} /> : <GrowthComparisonView {...result.data} />,
  );
}

describe("GrowthHomeView", () => {
  it("shows the three ways to compare, the squads and the top risers", async () => {
    const html = await render({});
    for (const kind of ["donem", "sprint", "katilimci"]) expect(html).toContain(`href="/karsilastirma/gelisim?tur=${kind}"`);
    // Efe (23 Ara): the two single-person comparison pages are opened from here.
    for (const page of ["akran", "baslangic"]) expect(html).toContain(`href="/karsilastirma/${page}"`);
    expect(html).not.toContain("Envanter");
    expect(html).toContain("Ekipler ne durumda?");
    expect(html).toContain("tur=sprint&amp;a=9&amp;aekip=1&amp;b=4&amp;bekip=1");
    expect(html).toContain("Puanı en çok artan 5 kişi");
    expect(html).toContain("Güz</span>");
    expect(html).toContain("3,00 ");
    expect(html).toContain("+0,50");
    // Efe (23 Ara): squads in rank order; the whole row is the link, without an arrow.
    expect(html.indexOf(">Çınar<")).toBeLessThan(html.indexOf(">Ardıç<"));
    expect(html).toContain('data-rank="1"');
    expect(html).not.toContain("lucide-arrow-right");
    // Efe (23 Ara): no "Neyi karşılaştırmak istiyorsun?" under the title.
    expect(html).not.toContain("Neyi karşılaştırmak istiyorsun");
  });

  it("explains an empty page and a term with a single sprint", async () => {
    expect(await render({}, sampleRows({ periods: [], overallScores: [], periodTotals: [] }))).toContain(
      "Henüz karşılaştırılacak sonuç yok",
    );
    const rows = sampleRows();
    const single = { ...rows, periods: rows.periods.filter((period) => !period.id.startsWith("s2")) };
    expect(await render({}, single)).toContain("en az iki sprintin sonucu yayımlanınca");
  });
});

describe("GrowthComparisonView", () => {
  it("compares two sprints of different terms and does not list everyone on the card", async () => {
    const html = await render({ tur: "sprint", a: "7", b: "4" });
    expect(html).toContain("Bahar · SPR-1");
    expect(html).toContain("Güz · SPR-10");
    expect(html).toContain("Kişiler nasıl değişti?");
    expect(html).toContain("Herkesi gör (2)");
    expect(html).toContain("En çok düşen 3");
    expect(html).toContain("Kim nasıl değerlendirdi?");
    expect(html).not.toContain("Bütün sprintlerdeki yolculuk");
    expect(html).not.toContain("Tüm program");
    expect(html).toContain("Sonuç yok"); // SPR-1 has no self score
    expect(html).not.toContain("Mentor</h3>"); // no score on either side: no empty bars
  });

  it("shows the distribution for two squads with nobody in common, without judging colours", async () => {
    const html = await render({ tur: "sprint", a: "4", aekip: "1", b: "4", bekip: "2" });
    expect(html).toContain("Kişilerin dağılımı");
    expect(html).toContain("Fark");
    expect(html).not.toContain("text-[var(--status-error-fg)]");
    expect(html).not.toContain("text-[var(--status-success-fg)]");
  });

  it("shows the journey for people and disables sprints without a result", async () => {
    const html = await render({ tur: "katilimci", akisi: ADA, a: "7", bkisi: CEM, b: "4" });
    expect(html).toContain("Bütün sprintlerdeki yolculuk");
    expect(html).not.toContain("Kişiler nasıl değişti?");
    // The shared select: a sprint without this person's result cannot be chosen (no link).
    expect(html).toMatch(/<span aria-disabled="true"[^>]*>SPR-1<\/span>/);
    expect(html).not.toContain("<select");
  });

  it("says when there is no score instead of showing zero", async () => {
    const html = await render({ tur: "sprint" }, sampleRows(), null);
    expect(html).toContain("Bu seçimde yetkinlik puanı yok.");
    expect(html).not.toContain(">0,00<");
  });

  it("shows one message instead of empty charts for the same choice twice", async () => {
    const html = await render({ tur: "sprint", a: "4", b: "4" });
    expect(html).toContain("İki tarafta da aynı seçim var");
    expect(html).not.toContain("Kişiler nasıl değişti?");
    expect(html).not.toContain("Yetkinlik profili");
  });

  it("does not draw the dots when nobody's score changed", async () => {
    const rows = sampleRows();
    const html = await render({ tur: "sprint" }, { ...rows, overallScores: rows.overallScores.map((row) => ({ ...row, score: 3 })) });
    expect(html).toContain("Herkesin puanı aynı kaldı");
    expect(html).not.toContain("<circle");
    expect(html).not.toContain("En çok artan 3");
  });

  it("explains that nothing is published", async () => {
    const html = await render({ tur: "donem" }, sampleRows({ periods: [], overallScores: [], periodTotals: [] }));
    expect(html).toContain("Henüz karşılaştırılacak sonuç yok");
  });
});
