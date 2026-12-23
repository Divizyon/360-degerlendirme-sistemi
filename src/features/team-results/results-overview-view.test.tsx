// Sonuçlar özeti (086; kart birimi sprint + ekip, 23 Aralık): özet satırı, büyük kart ve ekip sütunları. Sahte veri;
// gerçek kişi yok.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CompetencyChangeTableCard } from "./competency-change-table";
import type { CompetencyChangeTable } from "./competency-changes";
import { ResultsSummarySection, resultsSubtitle } from "./results-overview-view";
import { TeamScoreCard, scoreBarPercent } from "./sprint-score-card";
import { TeamSparkColumn } from "./sprint-spark-column";
import type { TeamCard, TeamColumn, TeamSummaryGroup, TeamSummaryModel } from "./team-summary";

const months = (values: (number | null)[]) =>
  ["Eyl", "Eki", "Kas", "Ara"].map((label, index) => ({
    label,
    value: values[index] ?? null,
    source: values[index] == null ? null : index === 3 ? ("current" as const) : ("team" as const),
  }));

const column = (overrides: Partial<TeamColumn>): TeamColumn => ({
  key: "41-1",
  sprintId: 41,
  sprintName: "Sprint 5",
  teamId: 1,
  name: "Ekip 1",
  people: 6,
  score: 4.19,
  delta: 0.14,
  trend: "up",
  points: months([3.98, 4.02, 4.05, 4.19]),
  previousIndex: 2,
  baseline: { value: 4.05, source: "team" },
  baselineCaption: "Kasım'da 4,05",
  href: "/sonuclar/ekipler/sprint/41/ekip/1?iterasyon=7",
  ...overrides,
});

const card = (overrides: Partial<TeamCard>): TeamCard => ({
  ...column({}),
  participation: { percent: 92, submitted: 24, expected: 26 },
  ...overrides,
});

const group = (columns: TeamColumn[], cards: TeamCard[] = [], sprint = { sprintId: 41, sprintName: "Sprint 5" }): TeamSummaryGroup => ({
  ...sprint,
  columns,
  cards,
});

const model: TeamSummaryModel = {
  average: 4.15,
  averageDelta: 0.07,
  previousAverage: 4.08,
  previousCaption: "Kasım'da 4,08",
  participation: { percent: 88, submitted: 98, expected: 112 },
  headline: "Üç ekip yükseldi, Günlük geriledi",
  subtitle: "Ekiplerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için ekibe tıklayın.",
  sprintCount: 1,
  teamCount: 4,
  peopleCount: 23,
  groups: [
    group([
      column({}),
      column({ key: "41-2", teamId: 2, name: "Ekip 2", delta: 0.09, href: "/sonuclar/ekipler/sprint/41/ekip/2" }),
      column({ key: "41-3", teamId: 3, name: "Ekip 3", delta: 0.03, href: "/sonuclar/ekipler/sprint/41/ekip/3" }),
      column({
        key: "41-4",
        teamId: 4,
        name: "Günlük",
        score: 3.95,
        delta: -0.1,
        trend: "down",
        points: months([4.1, 4.08, 4.05, 3.95]),
        href: "/sonuclar/ekipler/sprint/41/ekip/4",
      }),
    ]),
  ],
  competencyChanges: null,
};

/** Modelin tek grubunun kartlarını değiştirir. */
const withCards = (cards: TeamCard[]): TeamSummaryModel => ({
  ...model,
  groups: [{ ...model.groups[0], cards }],
});

describe("ResultsSummarySection", () => {
  it("summary row: very large average, delta with the previous month and participation", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={model} />);

    expect(html).toContain("4,15");
    expect(html).toContain("Genel puan ortalaması, 5 üzerinden");
    expect(html).toMatch(/status-success-fg[^"]*"[^>]*>\+0,07</);
    expect(html).toContain("Kasım&#x27;da 4,08");
    expect(html).toContain("Katılım");
    expect(html).toContain("%88");
    expect(html).toContain("98 / 112 form");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="88"');
  });

  it("a falling average is red with a real minus sign", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={{ ...model, averageDelta: -0.07 }} />);
    expect(html).toMatch(/status-error-fg[^"]*"[^>]*>\u22120,07</);
  });

  it("without a previous period the second line is hidden", () => {
    const html = renderToStaticMarkup(
      <ResultsSummarySection model={{ ...model, averageDelta: null, previousAverage: null, previousCaption: null }} />,
    );
    expect(html).toContain("Genel puan ortalaması, 5 üzerinden");
    // Yalnız özet satırı: ekip sütunlarının taban yazısı ("Kasım'da 4,05") ayrı.
    const summaryRow = html.slice(0, html.indexOf("</section>"));
    expect(summaryRow).not.toContain("Kasım&#x27;da");
    expect(summaryRow).not.toContain("+0,07");
  });

  it("big card: headline, subtitle and one link column per team in the model's order, 4/2/1 columns", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={model} />);

    expect(html).toContain("Üç ekip yükseldi, Günlük geriledi</h2>");
    expect(html).toContain("Kasım&#x27;a göre Aralık&#x27;taki değişim. Ayrıntı için ekibe tıklayın.");
    expect(html).toContain("grid-cols-1 sm:grid-cols-2 lg:grid-cols-4");

    const hrefs = [...html.matchAll(/href="(\/sonuclar\/ekipler\/sprint\/41\/ekip\/\d)/g)].map((match) => match[1]);
    expect(hrefs).toEqual([1, 2, 3, 4].map((team) => `/sonuclar/ekipler/sprint/41/ekip/${team}`));
    expect(html.match(/<li /g)).toHaveLength(4);
    // Tek sprint: grup başlığı çizilmez.
    expect(html).not.toContain(">Sprint 5<");
  });

  it("big card: one group per sprint; with more than one sprint each group has the sprint name", () => {
    const second = group([column({ key: "42-1", sprintId: 42, sprintName: "Sprint 6", name: "Ekip 1" })], [], {
      sprintId: 42,
      sprintName: "Sprint 6",
    });
    const html = renderToStaticMarkup(<ResultsSummarySection model={{ ...model, groups: [...model.groups, second] }} />);
    expect(html.match(/data-slot="sprint-group"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Sprint 5 ekipleri"');
    expect(html).toContain('aria-label="Sprint 6 ekipleri"');
    expect(html.indexOf(">Sprint 5<")).toBeLessThan(html.indexOf(">Sprint 6<"));
  });

  it("print: new cards are data-slot=card (break-inside); column line clipping uses overflow-clip, not overflow-hidden", () => {
    const html = renderToStaticMarkup(
      <ResultsSummarySection model={{ ...withCards([card({ key: "41-2" })]), competencyChanges: competencyTable }} />,
    );
    expect(html).toMatch(/<section aria-labelledby="sprint-summary-title" data-slot="card"/);
    expect(html).toMatch(/<article aria-label="[^"]+" data-slot="card"/);
    expect(html).toMatch(/<section aria-label="Yetkinlik değişimi" data-slot="card"/);
    // globals.css yazdırmada .overflow-hidden'ı açar; sütunların -1px çizgi kırpması overflow-clip ile korunur.
    const bigCard = html.slice(html.indexOf('aria-labelledby="sprint-summary-title"'), html.indexOf('aria-label="Ekip puanları"'));
    expect(bigCard).toContain("overflow-clip border-t");
    expect(bigCard).not.toContain("overflow-hidden");
  });

  it("no groups: no empty grid", () => {
    const html = renderToStaticMarkup(<ResultsSummarySection model={{ ...model, groups: [] }} />);
    expect(html).not.toContain("ekipleri");
    expect(html).not.toContain('aria-label="Ekip puanları"');
  });

  it("score cards: separate 4/2/1 grid below the big card, in the cards' order", () => {
    const cards = [
      card({ key: "41-2", name: "360 Programı" }),
      card({ key: "41-4", name: "İzleme" }),
      card({ key: "41-1", name: "Marketplace" }),
      card({ key: "41-3", name: "Günlük" }),
    ];
    const html = renderToStaticMarkup(<ResultsSummarySection model={withCards(cards)} />);

    const grid = html.indexOf('aria-label="Ekip puanları"');
    expect(grid).toBeGreaterThan(html.indexOf("</section>", html.indexOf('aria-labelledby="sprint-summary-title"')));
    expect(html).toContain('class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"');
    const names = [...html.slice(grid).matchAll(/<article aria-label="([^"]+)"/g)].map((match) => match[1]);
    expect(names).toEqual(["360 Programı", "İzleme", "Marketplace", "Günlük"]);
  });
});

describe("TeamScoreCard", () => {
  it("team name, people, score / 5, green ▲ delta, baseline caption, bar, participation and a team detail link", () => {
    const html = renderToStaticMarkup(<TeamScoreCard card={card({ name: "360 Programı", score: 4.31, delta: 0.12 })} />);

    expect(html).toContain("360 Programı");
    expect(html).toContain("6 kişi");
    expect(html).toContain(">4,31<");
    expect(html).toContain("> / 5<");
    expect(html).toMatch(/status-success-fg[^"]*"><span aria-hidden="true">▲ <\/span>0,12</);
    expect(html).toContain('style="width:86%');
    expect(html).toContain("Katılım %92");
    expect(html).toContain("24 / 26 form");
    expect(html).toContain("Kasım&#x27;da 4,05");
    expect(html).toContain('href="/sonuclar/ekipler/sprint/41/ekip/1?iterasyon=7"');
    expect(html).toMatch(/<a [^>]*aria-label="360 Programı ekip detayı"[^>]*>Ekip detayı →<\/a>/);
  });

  it("baseline from members: 'Üyelerin Kasım puanı'; new team: 'Yeni ekip' without a change", () => {
    const members = renderToStaticMarkup(
      <TeamScoreCard card={card({ baseline: { value: 4.05, source: "members" }, baselineCaption: "Üyelerin Kasım puanı 4,05" })} />,
    );
    expect(members).toContain("Üyelerin Kasım puanı 4,05");
    const fresh = renderToStaticMarkup(
      <TeamScoreCard card={card({ delta: null, trend: "none", baseline: null, baselineCaption: "Yeni ekip", previousIndex: null })} />,
    );
    expect(fresh).toContain("Yeni ekip");
    expect(fresh).not.toContain("▲");
    expect(fresh).not.toContain("▼");
  });

  it("falling: red ▼ with the absolute value", () => {
    const html = renderToStaticMarkup(<TeamScoreCard card={card({ delta: -0.07, trend: "down" })} />);
    expect(html).toMatch(/status-error-fg[^"]*"><span aria-hidden="true">▼ <\/span>0,07</);
    expect(html).not.toContain("\u2212");
  });

  it("without a previous period the change is hidden; unknown people count is hidden", () => {
    const html = renderToStaticMarkup(
      <TeamScoreCard card={card({ delta: null, trend: "none", people: null, baseline: null, baselineCaption: null })} />,
    );
    expect(html).not.toContain("▲");
    expect(html).not.toContain("▼");
    expect(html).not.toContain("kişi");
    expect(html).not.toContain('data-slot="baseline-caption"');
  });
});

describe("scoreBarPercent", () => {
  it("score ÷ 5 as a percent, clamped; no score is 0", () => {
    expect(scoreBarPercent(4.31)).toBeCloseTo(86.2);
    expect(scoreBarPercent(5)).toBe(100);
    expect(scoreBarPercent(6)).toBe(100);
    expect(scoreBarPercent(-1)).toBe(0);
    expect(scoreBarPercent(null)).toBe(0);
  });
});

describe("TeamSparkColumn", () => {
  it("rising: team name, people, green +delta, 'arttı' and the baseline; whole column is one link with a sparkline", () => {
    const html = renderToStaticMarkup(<TeamSparkColumn column={column({})} />);

    expect(html).toContain("Ekip 1");
    expect(html).toContain("6 kişi");
    expect(html).toMatch(/status-success-fg[^"]*">\+0,14</);
    expect(html).toContain("arttı");
    expect(html).toContain("Kasım&#x27;da 4,05");
    expect(html).toContain("Ekip ayrıntısını aç");
    expect(html).toContain('href="/sonuclar/ekipler/sprint/41/ekip/1?iterasyon=7"');
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('aria-label="Genel puan seyri: Eyl 3,98, Eki 4,02, Kas 4,05, Ara 4,19"');
    expect(html).not.toContain("data-falling");
    // Hover zemini --accent-subtle: ikincil metin --bg-muted üstüne düşmez (design-rules §2).
    expect(html).toContain("hover:bg-[var(--accent-subtle)]");
    expect(html).not.toContain("hover:bg-[var(--bg-muted)]");
  });

  it("falling: red −delta, 'azaldı', orange top border and a lighter background", () => {
    const html = renderToStaticMarkup(
      <TeamSparkColumn column={column({ name: "Günlük", delta: -0.1, trend: "down", score: 3.95 })} />,
    );
    expect(html).toMatch(/status-error-fg[^"]*">\u22120,10</);
    expect(html).toContain("azaldı");
    expect(html).toContain('data-falling="true"');
    expect(html).toContain("bg-[var(--accent-subtle)]");
    expect(html).toContain("bg-[var(--accent-default)]");
  });

  it("unchanged: 'değişmedi'", () => {
    const html = renderToStaticMarkup(<TeamSparkColumn column={column({ delta: 0, trend: "flat" })} />);
    expect(html).toContain("0,00");
    expect(html).toContain("değişmedi");
  });

  it("without a previous period: the score itself and 'puan'; unknown people count is hidden", () => {
    const html = renderToStaticMarkup(
      <TeamSparkColumn
        column={column({
          delta: null,
          trend: "none",
          score: 4.31,
          previousIndex: null,
          people: null,
          points: months([4.31]).slice(0, 1),
          baseline: null,
          baselineCaption: null,
        })}
      />,
    );
    expect(html).toContain(">4,31<");
    expect(html).toContain(">puan<");
    expect(html).not.toContain("kişi");
    expect(html).not.toContain("arttı");
    expect(html).not.toContain('data-slot="baseline-caption"');
  });

  it("new team: the score, 'puan' and 'Yeni ekip'", () => {
    const html = renderToStaticMarkup(
      <TeamSparkColumn
        column={column({ delta: null, trend: "none", previousIndex: null, baseline: null, baselineCaption: "Yeni ekip" })}
      />,
    );
    expect(html).toContain(">4,19<");
    expect(html).toContain(">puan<");
    expect(html).toContain(">Yeni ekip<");
  });
});

describe("resultsSubtitle", () => {
  it("writes sprint, team and people counts; people hidden when unknown; plain product name without data", () => {
    expect(resultsSubtitle({ sprintCount: 1, teamCount: 4, peopleCount: 23 })).toBe("360° Değerlendirme · 1 sprint, 4 ekip, 23 kişi");
    expect(resultsSubtitle({ sprintCount: 4, peopleCount: 23 })).toBe("360° Değerlendirme · 4 sprint, 23 kişi");
    expect(resultsSubtitle({ sprintCount: 4, peopleCount: null })).toBe("360° Değerlendirme · 4 sprint");
    expect(resultsSubtitle(null)).toBe("360° Değerlendirme");
  });
});

const competencyTable: CompetencyChangeTable = {
  sprints: [
    {
      key: "41-1",
      sprintId: 41,
      name: "360 Programı",
      score: 4.31,
      delta: 0.11,
      previousCaption: "Kasım'da 4,20",
      summary: "1 arttı, 1 azaldı",
      falling: false,
    },
    {
      key: "41-2",
      sprintId: 41,
      name: "Günlük",
      score: 3.94,
      delta: -0.1,
      previousCaption: "Kasım'da 4,04",
      summary: "2 yetkinlik azaldı",
      falling: true,
    },
  ],
  rows: [
    { competencyId: "c1", name: "Problem çözme", changes: [0.22, -0.1] },
    { competencyId: "c2", name: "Geri bildirime açıklık", changes: [-0.05, null] },
  ],
  maxChange: 0.22,
};

/** Bir hücrenin HTML'i: satırın (yetkinlik adı) ardındaki n. "cell". */
function cellOf(html: string, rowName: string, index: number): string {
  const row = html.slice(html.indexOf(`>${rowName}<`));
  const cells = row.split('role="cell"').slice(1);
  return cells[index] ?? "";
}

describe("CompetencyChangeTableCard", () => {
  it("header: 'Yetkinlik', team name, big score, green ▲ / red ▼ pill and the previous caption", () => {
    const html = renderToStaticMarkup(<CompetencyChangeTableCard table={competencyTable} />);
    expect(html).toContain(">Yetkinlik<");
    expect(html).toContain(">360 Programı<");
    expect(html).toContain(">4,31<");
    expect(html).toMatch(
      /data-trend="up" class="[^"]*var\(--status-success-fg\)_14%[^"]*text-\[var\(--status-success-fg\)\]"><span aria-hidden="true">▲ <\/span>0,11</,
    );
    expect(html).toMatch(
      /data-trend="down" class="[^"]*var\(--status-error-fg\)_14%[^"]*text-\[var\(--status-error-fg\)\]"><span aria-hidden="true">▼ <\/span>0,10</,
    );
    expect(html).toContain("Kasım&#x27;da 4,20");
    expect(html).toContain("Kasım&#x27;da 4,04");
  });

  it("body: rise draws a green bar to the right with the label on the left; fall the opposite; scaled to the max", () => {
    const html = renderToStaticMarkup(<CompetencyChangeTableCard table={competencyTable} />);
    const rise = cellOf(html, "Problem çözme", 0);
    expect(rise).toContain('data-side="right"');
    expect(rise).toMatch(/data-bar="right" style="width:50%" class="[^"]*left-1\/2 bg-\[var\(--status-success-fg\)\]/);
    expect(rise).toMatch(/right-1\/2 mr-2 text-\[var\(--status-success-fg\)\]">\+0,22</);

    const fall = cellOf(html, "Problem çözme", 1);
    expect(fall).toContain('data-side="left"');
    // 0,10 ÷ 0,22 ≈ %45,45 → eksenin yarısında %22,7.
    expect(fall).toMatch(/data-bar="left" style="width:22\.72[0-9]*%" class="[^"]*right-1\/2 bg-\[var\(--status-error-fg\)\]/);
    expect(fall).toMatch(/left-1\/2 ml-2 text-\[var\(--status-error-fg\)\]">\u22120,10</);

    const missing = cellOf(html, "Geri bildirime açıklık", 1);
    expect(missing).toContain('data-side="none"');
    expect(missing).toContain("—");
    expect(missing).not.toContain("data-bar");
  });

  it("footer: 'Özet' and each team's summary", () => {
    const html = renderToStaticMarkup(<CompetencyChangeTableCard table={competencyTable} />);
    expect(html).toContain(">Özet<");
    expect(html).toContain(">1 arttı, 1 azaldı<");
    expect(html).toContain(">2 yetkinlik azaldı<");
  });

  it("the falling team's column is tinted red from header to footer; others are not", () => {
    const html = renderToStaticMarkup(<CompetencyChangeTableCard table={competencyTable} />);
    // Günlük: başlık + 2 satır + özet = 4 hücre.
    expect(html.match(/data-falling="true"/g)).toHaveLength(4);
    expect(html.match(/data-falling="true" class="[^"]*bg-\[color-mix\(in_srgb,var\(--status-error-fg\)_7%,transparent\)\]/g)).toHaveLength(4);
    expect(cellOf(html, "Problem çözme", 0)).not.toMatch(/^[^>]*data-falling/);
  });

  it("scrolls horizontally on narrow screens with a minimum width", () => {
    const html = renderToStaticMarkup(<CompetencyChangeTableCard table={competencyTable} />);
    expect(html).toContain('class="overflow-x-auto"');
    expect(html).toContain('style="min-width:31rem"');
  });

  it("renders nothing without rows or without a table", () => {
    expect(renderToStaticMarkup(<CompetencyChangeTableCard table={null} />)).toBe("");
    expect(renderToStaticMarkup(<CompetencyChangeTableCard table={{ ...competencyTable, rows: [] }} />)).toBe("");
  });

  it("sits below the score cards in the summary section", () => {
    const html = renderToStaticMarkup(
      <ResultsSummarySection model={{ ...withCards([card({})]), competencyChanges: competencyTable }} />,
    );
    expect(html.indexOf('aria-label="Yetkinlik değişimi"')).toBeGreaterThan(html.indexOf('aria-label="Ekip puanları"'));
    expect(renderToStaticMarkup(<ResultsSummarySection model={model} />)).not.toContain("Yetkinlik değişimi");
  });
});
