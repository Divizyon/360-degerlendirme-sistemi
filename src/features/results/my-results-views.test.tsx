import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import type { MyPeriodResultView } from "./load-my-results";
import { MyOverallScore } from "./my-overall-score";
import { MY_PERIOD_SCORE_MESSAGES } from "./my-period-scores";
import { commentSource, MyPeriodResultsBody } from "./my-period-results-view";
import { MyResultsListView } from "./my-results-list-view";

const data: MyPeriodResultView = {
  period: { id: "p2", title: "Sprint 2" },
  competencies: [
    {
      id: "c1",
      name: "İletişim",
      selfGapLabel: "blindSpot",
      relations: [
        { relation: "self", status: "scored", score: 4.6, raterCount: 1, raters: [] },
        { relation: "teammate", status: "scored", score: 3.2, raterCount: 4, raters: [] },
        { relation: "mentor", status: "scored", score: 3.4, raterCount: 1, raters: [{ raterName: "Selim Kara", score: 3.4 }] },
        { relation: "program_team", status: "no_evaluation", score: null, raterCount: null, raters: [] },
      ],
      comments: [
        { relation: "teammate", raterName: null, kind: "strength", texts: ["Toplantılarda net konuşuyor."] },
        { relation: "mentor", raterName: "Selim Kara", kind: "unspecified", texts: ["Sorumluluk alıyor."] },
      ],
    },
    {
      id: "c2",
      name: "Takım çalışması",
      selfGapLabel: null,
      relations: [
        { relation: "self", status: "scored", score: 3.9, raterCount: 1, raters: [] },
        // Akran eşiği (AGENTS.md §6): az değerlendirici → puan gösterilmez.
        { relation: "teammate", status: "insufficient_responses", score: 4.8, raterCount: null, raters: [] },
        { relation: "mentor", status: "scored", score: 3.6, raterCount: 1, raters: [] },
        { relation: "program_team", status: "no_evaluation", score: null, raterCount: null, raters: [] },
      ],
      comments: [],
    },
  ],
};

describe("MyPeriodResultsBody (prototype ksonuc)", () => {
  const html = renderToStaticMarkup(<MyPeriodResultsBody data={data} />);

  it("shows the radar, the self-gap column and the comments card", () => {
    expect(html).toContain("Sen ve değerlendirenler");
    // Efe (23 Ara): plain words for participants instead of "Öz farkı".
    expect(html).toContain("Kendi puanın ve diğerleri");
    expect(html).toContain("Kör nokta");
    expect(html).toContain("Yorumlar");
    expect(html).toContain("Toplantılarda net konuşuyor.");
  });

  it("shows comment kind tabs with counts; Tümü includes untyped comments (UI 13)", () => {
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain("Tümü · 2");
    expect(text).toContain("Güçlü yönler · 1");
    expect(text).toContain("Gelişim önerileri · 0");
    expect(html).toContain("Sorumluluk alıyor.");
    expect(html).not.toContain("Yakında");
  });

  it("shows Uyumlu when the gap is computed but small, and — when it cannot be computed (E1)", () => {
    const aligned = renderToStaticMarkup(
      <MyPeriodResultsBody
        data={{ ...data, competencies: [{ ...data.competencies[0], selfGapLabel: null, selfGapAligned: true }] }}
      />,
    );
    expect(aligned).toContain(">Uyumlu<");
    expect(html).not.toContain(">Uyumlu<");
  });

  it("keeps the anonymity rules: hidden peer score, no peer identity", () => {
    expect(html).toContain(SYSTEM_MESSAGES.insufficientResponses);
    expect(html).not.toContain("4,8");
    expect(html).toContain("Akran · anonim");
    expect(html).toContain("Mentor · Selim Kara");
  });

  it("falls back to bars with only 2 competencies instead of a collapsed radar (KAT 4)", () => {
    expect(html).toContain('data-slot="radar-fallback-bars"');
    expect(html).toContain("Radar için en az 3 yetkinlik gerekir");
  });

  it("shows the self-gap only as a label, never as a number (US 3.1.3 AC4)", () => {
    // 4,6 − ortalama(3,2; 3,4) = 1,3: bu fark hiçbir yerde yazılmaz.
    expect(html).not.toContain("1,3");
    expect(html).not.toContain("+1");
  });
});

describe("commentSource", () => {
  it("never names a peer, even if a name slipped through", () => {
    expect(commentSource({ relation: "teammate", raterName: "Biri" })).toBe("Akran · anonim");
    expect(commentSource({ relation: "mentor", raterName: "Selim Kara" })).toBe("Mentor · Selim Kara");
    expect(commentSource({ relation: "self", raterName: null })).not.toContain("·");
  });
});

describe("MyOverallScore", () => {
  it("draws the gauge for a scored period", () => {
    const html = renderToStaticMarkup(<MyOverallScore overall={{ status: "scored", score: 3.4 }} />);
    expect(html).toContain('role="img"');
    expect(html).toContain("3,4");
  });

  it("shows no gauge and no number when the score is hidden", () => {
    const html = renderToStaticMarkup(<MyOverallScore overall={{ status: "hidden" }} />);
    expect(html).not.toContain('role="img"');
    expect(html).toContain(MY_PERIOD_SCORE_MESSAGES.overallHidden);
  });

  it("shows the weight breakdown under the gauge when given (REV23)", () => {
    const html = renderToStaticMarkup(
      <MyOverallScore
        overall={{ status: "scored", score: 4.8 }}
        breakdown={{
          rows: [{ kind: "included", type: "self", label: "Öz değerlendirme", weight: 100, score: { status: "scored", value: 4.8 } }],
          peerHidden: false,
          hasMissing: false,
        }}
      />,
    );
    expect(html).toContain('data-slot="weight-breakdown"');
    expect(html).toContain("%100");
  });

  it("shows no breakdown without weights", () => {
    const html = renderToStaticMarkup(<MyOverallScore overall={{ status: "scored", score: 4.8 }} breakdown={null} />);
    expect(html).not.toContain('data-slot="weight-breakdown"');
  });
});

describe("MyResultsListView period switch", () => {
  const periods = [
    { id: "p2", title: "Sprint 2" },
    { id: "p1", title: "Sprint 1" },
  ];

  it("marks the selected period and shows its content", () => {
    const html = renderToStaticMarkup(
      <MyResultsListView periods={periods} selectedPeriodId="p1" selectedContent={<p>seçili içerik</p>} />,
    );
    expect(html).toContain(">Dönem seçimi<");
    expect(html).toContain('aria-haspopup="listbox"');
    const selectedLink = html.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0] ?? "";
    expect(selectedLink).toContain("/sonuclarim?donem=p1");
    expect(html).toContain("seçili içerik");
  });

  it("has no switch without published periods", () => {
    const html = renderToStaticMarkup(<MyResultsListView periods={[]} />);
    expect(html).not.toContain("Dönem seçimi");
  });
});
