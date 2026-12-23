// Sprint detayı sayfası (088): geri bağlantısı, başlık ve örnek rozeti, bölümlerin gizlenmesi, istatistik kartları,
// iki yönlü çubuklar, yetkinlik rozetleri ve numaralı öneriler. Örnek veri; gerçek kişi yok.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { changeBarShare, CompetencyChangeBars, DivergingBar, maxAbsChange } from "./competency-change-bars";
import { CompetencyScoresTable } from "./competency-scores-table";
import type { SprintDetailModel } from "./model";
import { Recommendations } from "./recommendations";
import {
  BACK_LINK_LABEL,
  SPRINT_DETAIL_SAMPLE_NOTE,
  SprintDetailView,
  sprintDetailMeta,
} from "./sprint-detail-view";
import { formatPerPerson, StatCards, statCards, statGridClass } from "./stat-cards";

const model = (overrides: Partial<SprintDetailModel> = {}): SprintDetailModel => ({
  key: "ornek-360-degerlendirme",
  sample: true,
  sprintName: "360 Değerlendirme",
  iterationName: "Aralık 2026",
  peopleCount: 6,
  backHref: "/sonuclar/ekipler?iterasyon=7",
  score: 4.31,
  delta: 0.11,
  previousCaption: "Kasım'da 4,20",
  insights: [
    { kind: "trend-up", title: "Dört dönemdir yükseliyor", body: "Eylül'den bu yana +0,23 puan." },
    { kind: "strength", title: "En güçlü alan: Takım çalışması (4,52)", body: "En büyük artış ise Problem çözme'de: +0,22." },
    { kind: "attention", title: "Dikkat: Geri bildirime açıklık", body: "Ekibin en düşük puanı (3,94)." },
  ],
  trend: {
    title: "360 Değerlendirme puanının seyri",
    subtitle: "Eylül – Aralık 2026 genel puan ortalaması",
    points: [
      { label: "Eylül", value: 4.08 },
      { label: "Ekim", value: 4.12 },
      { label: "Kasım", value: 4.2 },
      { label: "Aralık", value: 4.31 },
    ],
  },
  stats: {
    rank: { position: 1, total: 4, caption: "Marketplace 4,19 ile ikinci" },
    participation: { percent: 92, submitted: 24, expected: 26 },
    improvedPeople: { improved: 6, total: 6, caption: "En büyük artış: Zeynep Demir +0,32" },
    comments: { count: 41, perPerson: 6.83 },
  },
  competencyChange: {
    headline: "6 yetkinliğin 5'i arttı.",
    previousLabel: "Kasım",
    currentLabel: "Aralık",
    footnote: "Ortadaki çizgi Kasım puanıdır.",
    rows: [
      { name: "Problem çözme", previous: 3.97, current: 4.19, delta: 0.22 },
      { name: "Geri bildirime açıklık", previous: 3.99, current: 3.94, delta: -0.05 },
    ],
  },
  competencyScores: {
    subtitle: "Aralık 2026 · kim nasıl puanladı ve Kasım'a göre değişim",
    rows: [
      { name: "Takım çalışması", self: 4.35, team: 4.59, manager: 4.54, average: 4.52, delta: 0.15, badge: "highest" },
      { name: "İletişim", self: 4.19, team: 4.43, manager: 4.38, average: 4.36, delta: 0.2, badge: null },
      { name: "Geri bildirime açıklık", self: 3.77, team: 4.01, manager: 3.96, average: 3.94, delta: -0.05, badge: "lowest" },
    ],
  },
  recommendations: [
    { title: "Geri bildirim kültürüne odaklanın", body: "Sprint sonlarında kısa geri bildirim turu yapın." },
    { title: "Can Öztürk ile birebir görüşün", body: "Ekibin en düşük puanı (3,90)." },
    { title: "Başarıyı görünür kılın", body: "Problem çözmedeki artışı ekip toplantısında paylaşın." },
  ],
  ...overrides,
});

const render = (overrides: Partial<SprintDetailModel> = {}) =>
  renderToStaticMarkup(<SprintDetailView model={model(overrides)} />);

describe("SprintDetailView", () => {
  it("draws the back link to the results page first", () => {
    const html = render();
    // #236: the shared ui-kit BackLink (outline button look), attribute order is not fixed.
    const link = html.slice(html.lastIndexOf("<a", html.indexOf('data-slot="back-link"')), html.indexOf("</a>"));
    expect(link).toContain('href="/sonuclar/ekipler?iterasyon=7"');
    expect(html).toContain(BACK_LINK_LABEL);
    expect(html.indexOf(BACK_LINK_LABEL)).toBeLessThan(html.indexOf("<h1"));
  });

  it("shows the sample badge and visible note only for sample data", () => {
    const sample = render();
    expect(sample).toContain('data-slot="sample-data-badge"');
    expect(sample).toMatch(new RegExp(`<p role="status"[^>]*>${SPRINT_DETAIL_SAMPLE_NOTE}</p>`));

    const real = render({ sample: false });
    expect(real).not.toContain("Örnek veri");
    expect(real).not.toContain(SPRINT_DETAIL_SAMPLE_NOTE);
  });

  it("writes the grey meta line", () => {
    expect(sprintDetailMeta({ iterationName: "Aralık 2026", peopleCount: 6 })).toBe(
      "Sprint detayı · Aralık 2026 dönemi · 6 kişi",
    );
    expect(sprintDetailMeta({ iterationName: "", peopleCount: null })).toBe("Sprint detayı");
    expect(render()).toContain("Sprint detayı · Aralık 2026 dönemi · 6 kişi");
  });

  it("draws the big score, the delta line and the three insights", () => {
    const html = render();
    expect(html).toContain("4,31");
    expect(html).toContain("Genel puan, 5 üzerinden");
    expect(html).toMatch(/data-trend="up"[^>]*><span aria-hidden="true">▲ <\/span>0,11/);
    expect(html).toContain("Kasım&#x27;da 4,20");
    expect(html.match(/data-insight="/g)).toHaveLength(3);
    expect(html).toContain('data-insight="attention"');
  });

  it("draws a falling score in red with ▼", () => {
    const html = render({ delta: -0.08 });
    expect(html).toMatch(/data-trend="down"[^>]*><span aria-hidden="true">▼ <\/span>0,08/);
  });

  it("draws every section for a full model", () => {
    const html = render();
    expect(html).toContain('data-slot="trend"');
    expect(html).toContain('aria-label="Sprint istatistikleri"');
    expect(html).toContain('id="competency-change-title"');
    expect(html).toContain('id="competency-scores-title"');
    expect(html).toContain('id="recommendations-title"');
    expect(html.match(/data-slot="card"/g)?.length).toBeGreaterThanOrEqual(8);
  });

  it("hides the sections whose model part is null or empty", () => {
    const html = render({
      trend: { title: "x", subtitle: "y", points: [{ label: "Aralık", value: null }] },
      stats: { rank: null, participation: null, improvedPeople: null, comments: null },
      competencyChange: null,
      competencyScores: { subtitle: "s", rows: [] },
      recommendations: [],
    });
    expect(html).not.toContain('data-slot="trend"');
    expect(html).not.toContain("Sprint istatistikleri");
    expect(html).not.toContain("competency-change-title");
    expect(html).not.toContain("Yetkinlik puanları");
    expect(html).not.toContain("Direktör için öneriler");
    // Puan kartı kalır.
    expect(html).toContain("4,31");
  });

  it("hides the big card when score, insights and trend are all missing", () => {
    const html = render({
      score: null,
      insights: [],
      trend: { title: "x", subtitle: "y", points: [] },
    });
    expect(html).not.toContain("Genel puan, 5 üzerinden");
  });
});

describe("statCards", () => {
  it("builds the four cards in design order", () => {
    const cards = statCards(model().stats);
    expect(cards.map((card) => [card.label, card.value, card.suffix, card.caption])).toEqual([
      ["Sprintler arası sıra", "1.", "/ 4", "Marketplace 4,19 ile ikinci"],
      ["Katılım", "%92", undefined, "24 / 26 form tamamlandı"],
      ["Puanı yükselen kişi", "6 / 6", undefined, "En büyük artış: Zeynep Demir +0,32"],
      ["Yazılı yorum", "41", undefined, "Kişi başı ortalama 6,8 yorum"],
    ]);
  });

  it("drops the cards without data", () => {
    const cards = statCards({ ...model().stats, improvedPeople: null, comments: null });
    expect(cards.map((card) => card.id)).toEqual(["rank", "participation"]);
  });

  it("matches the wide-screen columns to the card count", () => {
    expect(statGridClass(4)).toBe("sm:grid-cols-2 lg:grid-cols-4");
    expect(statGridClass(3)).toBe("sm:grid-cols-2 lg:grid-cols-3");
    expect(statGridClass(2)).toBe("sm:grid-cols-2");
    expect(statGridClass(1)).toBe("");
  });

  it("draws all four sample cards in one equal-height row", () => {
    const html = renderToStaticMarkup(<StatCards stats={model().stats} />);
    expect(html).toMatch(/<section aria-label="Sprint istatistikleri" data-stat-count="4" class="[^"]*lg:grid-cols-4/);
    expect(html).toContain("items-stretch");
    for (const id of ["rank", "participation", "improved", "comments"]) expect(html).toContain(`data-stat="${id}"`);
    expect(html.match(/data-slot="card"[^>]*class="[^"]*h-full/g)).toHaveLength(4);
    expect(html.match(/class="mt-auto /g)).toHaveLength(4);
    expect(html).toMatch(/<span>1\.<\/span><span data-slot="stat-suffix"[^>]*>\/ 4<\/span>/);
  });

  it("uses three columns for three cards and widens the last one on medium screens", () => {
    const html = renderToStaticMarkup(<StatCards stats={{ ...model().stats, comments: null }} />);
    expect(html).toContain('data-stat-count="3"');
    expect(html).toContain("lg:grid-cols-3");
    expect(html).not.toContain("lg:grid-cols-4");
    expect(html).toMatch(/data-stat="improved" class="[^"]*sm:col-span-2 lg:col-span-1/);
    expect(html).not.toMatch(/data-stat="rank" class="[^"]*col-span/);
  });

  it("uses two columns for two cards", () => {
    const html = renderToStaticMarkup(<StatCards stats={{ ...model().stats, improvedPeople: null, comments: null }} />);
    expect(html).toContain('data-stat-count="2"');
    expect(html).toContain("sm:grid-cols-2");
    expect(html).not.toContain("lg:grid-cols");
  });

  it("formats per-person comments", () => {
    expect(formatPerPerson(7)).toBe("7");
    expect(formatPerPerson(6.83)).toBe("6,8");
    expect(formatPerPerson(6.96)).toBe("7");
  });
});

describe("competency change bars", () => {
  it("puts increases to the right and decreases to the left", () => {
    const up = renderToStaticMarkup(<DivergingBar delta={0.22} maxChange={0.22} />);
    expect(up).toContain('data-side="right"');
    expect(up).toContain('data-bar="right"');
    expect(up).toContain("left-1/2 bg-[var(--status-success-fg)]");
    expect(up).toContain("+0,22");
    expect(up).toContain("left:calc(50% + 40% + 0.5rem)");

    const down = renderToStaticMarkup(<DivergingBar delta={-0.05} maxChange={0.22} />);
    expect(down).toContain('data-side="left"');
    expect(down).toContain("right-1/2 bg-[var(--status-error-fg)]");
    expect(down).toContain("\u22120,05");
    expect(down).toMatch(/style="right:calc\(50% \+ [\d.]+% \+ 0\.5rem\)"/);
  });

  it("draws no bar for zero and a dash for missing change", () => {
    const zero = renderToStaticMarkup(<DivergingBar delta={0} maxChange={0.2} />);
    expect(zero).toContain('data-side="zero"');
    expect(zero).not.toContain("data-bar=");
    expect(renderToStaticMarkup(<DivergingBar delta={null} maxChange={0.2} />)).toContain('data-side="none"');
  });

  it("scales bars to the biggest change", () => {
    expect(maxAbsChange([{ delta: 0.1 }, { delta: -0.3 }, { delta: null }])).toBe(0.3);
    expect(changeBarShare(-0.3, 0.3)).toBe(80);
    expect(changeBarShare(0.15, 0.3)).toBe(40);
    expect(changeBarShare(0.1, 0)).toBe(0);
  });

  it("draws the legend, previous → current and the footnote", () => {
    const html = renderToStaticMarkup(<CompetencyChangeBars change={model().competencyChange} />);
    expect(html).toContain("← Azaldı");
    expect(html).toContain("Arttı →");
    expect(html).toContain("Kasım → Aralık");
    expect(html).toMatch(/3,97 →\s*(<!-- -->)?\s*<\/span><b[^>]*>4,19<\/b>/);
    expect(html).toContain("Ortadaki çizgi Kasım puanıdır.");
  });

  it("draws nothing without rows", () => {
    expect(renderToStaticMarkup(<CompetencyChangeBars change={null} />)).toBe("");
    const empty = { ...model().competencyChange!, rows: [] };
    expect(renderToStaticMarkup(<CompetencyChangeBars change={empty} />)).toBe("");
  });
});

describe("CompetencyScoresTable", () => {
  it("marks the highest and lowest rows", () => {
    const html = renderToStaticMarkup(<CompetencyScoresTable scores={model().competencyScores} />);
    expect(html.match(/data-badge="highest"/g)).toHaveLength(1);
    expect(html.match(/data-badge="lowest"/g)).toHaveLength(1);
    expect(html).toContain("EN YÜKSEK");
    expect(html).toContain("EN DÜŞÜK");
    expect(html.indexOf("EN YÜKSEK")).toBeGreaterThan(html.indexOf("Takım çalışması"));
    expect(html.indexOf("EN DÜŞÜK")).toBeGreaterThan(html.indexOf("Geri bildirime açıklık"));
  });

  it("draws the column headers and signed changes", () => {
    const html = renderToStaticMarkup(<CompetencyScoresTable scores={model().competencyScores} />);
    for (const header of ["YETKİNLİK", "ÖZ", "EKİP", "YÖNETİCİ", "ORTALAMA", "DEĞİŞİM"]) expect(html).toContain(header);
    expect(html).toMatch(/data-trend="up"[^>]*><span aria-hidden="true">▲ <\/span>0,15/);
    expect(html).toMatch(/data-trend="down"[^>]*><span aria-hidden="true">▼ <\/span>0,05/);
    expect(html).toContain("overflow-x-auto");
  });

  it("draws a dash for missing scores", () => {
    const scores = {
      subtitle: "s",
      rows: [{ name: "İletişim", self: null, team: 4.1, manager: null, average: 4.1, delta: null, badge: null }],
    };
    const html = renderToStaticMarkup(<CompetencyScoresTable scores={scores} />);
    expect(html.match(/>—</g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain("data-badge");
  });
});

describe("Recommendations", () => {
  it("numbers the items in order", () => {
    const html = renderToStaticMarkup(<Recommendations items={model().recommendations} />);
    expect(html).toContain("Direktör için öneriler");
    expect(html).toContain("Bu dönemin sonuçlarına göre");
    expect(html).toContain("<ol");
    const numbers = [...html.matchAll(/data-recommendation-number="true"[^>]*>(\d)<\/span>/g)].map((match) => match[1]);
    expect(numbers).toEqual(["1", "2", "3"]);
    expect(html.indexOf("Geri bildirim kültürüne odaklanın")).toBeLessThan(html.indexOf("Başarıyı görünür kılın"));
  });

  it("draws nothing without items", () => {
    expect(renderToStaticMarkup(<Recommendations items={[]} />)).toBe("");
  });
});
