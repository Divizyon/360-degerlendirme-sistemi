import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./journey-line-chart", () => ({ JourneyLineChart: () => null }));

import type { MyPeriodResultView, MyRelationCell } from "./load-my-results";
import { MyCommentsView } from "./my-comments-view";
import { MyGrowthView } from "./my-growth-view";
import { buildJourneyPeriod, type PeriodScoreSummary } from "./my-journey";
import { MyReportCard } from "./my-report-card";
import { MyResultsHeader, sprintChoiceLabel } from "./my-results-tabs";
import { MySummaryView } from "./my-summary-view";
import { typeColor } from "./weight-breakdown";

const cell = (relation: MyRelationCell["relation"], score: number | null, names: string[] = []): MyRelationCell => ({
  relation,
  status: score === null ? "no_evaluation" : "scored",
  score,
  raterCount: relation === "teammate" ? 4 : names.length || null,
  raters: names.map((raterName) => ({ raterName, score })),
});

function loaded(id: string, title: string, base: number, overall: number) {
  const view: MyPeriodResultView = {
    period: { id, title },
    competencies: [
      {
        id: "c1",
        name: "İletişim",
        selfGapLabel: "blindSpot",
        relations: [cell("self", 4.9), cell("teammate", base), cell("mentor", base, ["Selim Kara"]), cell("program_team", null)],
        comments: [
          { relation: "teammate", raterName: null, kind: "strength", texts: ["Toplantılarda net konuşuyor."] },
          { relation: "mentor", raterName: "Selim Kara", kind: "improvement", texts: ["Daha sık soru sorabilir."] },
        ],
      },
      {
        id: "c2",
        name: "Takım çalışması",
        relations: [cell("self", 3), cell("teammate", base + 0.5), cell("mentor", base + 0.5), cell("program_team", null)],
        comments: [{ relation: "teammate", raterName: null, kind: "unspecified", texts: ["Yardıma hep hazır."] }],
      },
    ],
  };
  const scores: PeriodScoreSummary = {
    overall: { status: "scored", score: overall },
    typeScores: [{ type: "self", status: "scored", score: 4 }],
    weightBreakdown: {
      rows: [
        { kind: "included", type: "self", label: "Öz değerlendirme", weight: 20, score: { status: "scored", value: 4 } },
        { kind: "included", type: "teammate", label: "Akran değerlendirmesi", weight: 40, score: { status: "missing" } },
        { kind: "included", type: "mentor", label: "Mentor değerlendirmesi", weight: 40, score: { status: "missing" } },
        { kind: "excluded", type: "technical", label: "Teknik değerlendirme", score: 3.7 },
      ],
      peerHidden: false,
      hasMissing: false,
    },
  };
  return { view, scores, journey: buildJourneyPeriod(view, scores) };
}

const one = loaded("p1", "Sprint 1", 3, 3.2);
const two = loaded("p2", "Sprint 2", 3.4, 3.5);
const text = (node: React.ReactElement) => renderToStaticMarkup(node).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("MySummaryView", () => {
  it("shows the score, the previous one and the share of each type", () => {
    const shown = text(<MySummaryView selected={two} previous={one.journey} journey={[one.journey, two.journey]} />);
    expect(shown).toContain("Önceki dönem 3,2 +0,3");
    expect(shown).toContain("Genel puandaki payı %40");
    expect(shown).toContain("Genel puana katılmaz: Teknik değerlendirme 3,7.");
    expect(shown).toContain("Önceki döneme göre yetkinliklerin");
    expect(shown).toContain("Kör nokta");
  });

  it("explains the first period, and a single one shows who scored instead of the journey", () => {
    expect(text(<MySummaryView selected={one} previous={null} journey={[one.journey, two.journey]} />)).toContain("Bu ilk dönemin, karşılaştıracak");
    const single = text(<MySummaryView selected={one} previous={null} journey={[one.journey]} />);
    expect(single).toContain("İkinci sprintin yayımlanınca");
    expect(single).toContain("Sen ve değerlendirenler");
  });

  it("draws the type bars in the fixed evaluator colours, not all amber (UI/UX, 23 Ara)", () => {
    const html = renderToStaticMarkup(<MySummaryView selected={two} previous={one.journey} journey={[one.journey, two.journey]} />);
    expect(html).toContain("background:var(--chart-self)");
    expect(typeColor("teammate")).toBe("var(--chart-peer)");
    expect(typeColor("mentor")).toBe("var(--chart-mentor)");
    expect(typeColor("technical")).toBe("var(--type-technical)");
    expect(html).not.toMatch(/width:[^;"]*;background:var\(--accent-default\)/);
  });

  it("shows each change with the shared Delta arrow and colours (↑ / ↓), not a bare chip (UI/UX, 23 Ara)", () => {
    const html = renderToStaticMarkup(<MySummaryView selected={two} previous={one.journey} journey={[one.journey, two.journey]} />);
    expect(html).toContain("lucide-arrow-up");
    expect(html).toContain("color:var(--status-success-fg)");
    expect(html).not.toContain("h-6 items-center rounded-[var(--radius-button)] px-2 text-xs");
  });

  it("opens the question details with an outline button, not underlined text (Efe, 23 Ara)", () => {
    const html = renderToStaticMarkup(<MySummaryView selected={two} previous={one.journey} journey={[one.journey, two.journey]} />);
    expect(html).toMatch(/<a[^>]*data-slot="link-button"[^>]*href="\/sonuclarim\/p2"[^>]*>Soru bazında ayrıntılar/);
  });

  it("never writes the self gap as a number (US 3.1.3 AC4)", () => {
    // 4,9 − 3,4
    expect(text(<MySummaryView selected={two} previous={one.journey} journey={[one.journey, two.journey]} />)).not.toContain("1,5");
  });
});

describe("MyGrowthView", () => {
  const inventory = { ok: true, data: { groups: [], progress: null } } as const;

  it("names mentors but only counts peers", () => {
    const shown = text(<MyGrowthView periods={[one, two]} inventory={{ ...inventory, data: { groups: [], progress: null } }} />);
    expect(shown).toContain("Akran 4 kişi, anonim");
    expect(shown).toContain("Mentor Selim Kara");
    // Efe (23 Ara): the weights are in the (i) tip of Yetkinlik puanlarım, not a line under the table.
    const html = renderToStaticMarkup(<MyGrowthView periods={[one, two]} inventory={{ ...inventory, data: { groups: [], progress: null } }} />);
    expect(html).toMatch(/aria-label="[^"]*Genel ortalama: öz %20, akran %40, mentor %40\./);
    expect(shown).not.toContain("Sütunlar sprint, hücrede");
    expect(shown).toContain("ilerledin, +0,3.");
  });

  it("links an open competency to its comments", () => {
    const html = renderToStaticMarkup(
      <MyGrowthView periods={[one, two]} inventory={{ ok: false, message: "Envanter okunamadı." }} />,
    ).replace(/&amp;/g, "&");
    expect(html).toContain('href="/sonuclarim?donem=p2&gorunum=yorumlar&yetkinlik=c1"');
    expect(html).toContain("Envanter okunamadı.");
  });

  it("has no line chart or change column for one period", () => {
    const shown = text(<MyGrowthView periods={[one]} inventory={{ ok: true, data: { groups: [], progress: null } }} />);
    expect(shown).toContain("Gelişim grafiklerin ikinci sprintle başlar");
    expect(shown).not.toContain("Değişim");
  });
});

describe("MyCommentsView", () => {
  it("shows every comment with its source; peers stay anonymous", () => {
    const shown = text(<MyCommentsView data={two.view} competencyId={null} />);
    expect(shown).toContain("Tümü · 3");
    expect(shown).toContain("Akran · anonim");
    expect(shown).toContain("Mentor · Selim Kara");
  });

  it("filters by competency and ignores an unknown one", () => {
    expect(text(<MyCommentsView data={two.view} competencyId="c2" />)).toContain("Tümü · 1");
    expect(text(<MyCommentsView data={two.view} competencyId="x" />)).toContain("Tümü · 3");
  });

  it("says so when there is no comment", () => {
    const data = { ...two.view, competencies: two.view.competencies.map((item) => ({ ...item, comments: [] })) };
    expect(text(<MyCommentsView data={data} competencyId={null} />)).toContain("yazılan yorum yok");
  });
});

describe("MyReportCard", () => {
  it("has the scores and no comments or rater names", () => {
    const shown = text(<MyReportCard period={two.journey} fullName="Deniz Aydın" />);
    expect(shown).toContain("Deniz Aydın");
    expect(shown).toContain("Güçlü yönlerin Takım çalışması (3,9)");
    expect(shown).toContain("Gelişim alanların İletişim (3,4)");
    expect(shown).not.toContain("net konuşuyor");
    expect(shown).not.toContain("Selim Kara");
  });
});

describe("MyResultsHeader", () => {
  const periods = [{ id: "p2", title: "Sprint 2" }, { id: "p1", title: "Sprint 1" }];
  const html = (view: "ozet" | "gelisim") =>
    renderToStaticMarkup(<MyResultsHeader periods={periods} selectedId="p1" view={view} />).replace(/&amp;/g, "&");

  it("keeps the chosen sprint in the tabs and the PDF link", () => {
    expect(html("ozet")).toContain('href="/sonuclarim?donem=p1&gorunum=yorumlar"');
    expect(html("ozet")).toContain('href="/sonuclarim?donem=p1&gorunum=karne"');
  });

  it("drops the program name from the sprint choice, keeps the rest (UI/UX, 23 Ara)", () => {
    expect(sprintChoiceLabel("360° Değerlendirme · Sprint 3 ara değerlendirme")).toBe("Sprint 3 ara değerlendirme");
    expect(sprintChoiceLabel("Sprint 3 · 360° Değerlendirme")).toBe("Sprint 3");
    expect(sprintChoiceLabel("360° Değerlendirme")).toBe("360° Değerlendirme");
    expect(sprintChoiceLabel("Sprint 2")).toBe("Sprint 2");
  });

  it("has no sprint choice or PDF on Gelişimim", () => {
    expect(html("gelisim")).not.toContain("gorunum=karne");
    expect(html("gelisim")).not.toContain('aria-haspopup="listbox"');
  });
});
