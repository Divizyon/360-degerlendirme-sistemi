import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";

import type { PersonPeriod } from "./data";
import { buildPeriodScores, type CompetencyResultRow } from "./person-scores";
import { HIDDEN_SCORE_TEXT, PersonScoresSection } from "./person-scores-section";

const P = "p1";
const names = new Map([
  ["c-b", "Takım çalışması"],
  ["c-a", "İletişim"],
]);
const row = (overrides: Partial<CompetencyResultRow>): CompetencyResultRow => ({
  period_id: P,
  competency_id: "c-a",
  rater_type: null,
  rater_id: null,
  avg_score: "4.25",
  hidden_by_threshold: false,
  ...overrides,
});

describe("buildPeriodScores (kişi sayfası genel puan)", () => {
  const scores = buildPeriodScores(
    P,
    [
      { period_id: P, evaluation_type: null, score: "3.87" },
      { period_id: P, evaluation_type: "self", score: 4 },
      { period_id: "other", evaluation_type: null, score: 1 },
    ],
    [
      row({}),
      row({ rater_type: "self", avg_score: 5 }),
      row({ rater_type: "teammate", avg_score: null, hidden_by_threshold: true }),
      // Değerlendiren bazındaki satır gösterilmez.
      row({ rater_type: "mentor", rater_id: "u-1", avg_score: 1 }),
      row({ competency_id: "c-b", avg_score: 3 }),
      row({ period_id: "other", competency_id: "c-b", avg_score: 1 }),
    ],
    names,
  );

  it("uses the stored overall and type scores of the period only", () => {
    expect(scores.overall).toBe(3.87);
    expect(scores.types).toEqual([{ evaluationType: "self", score: 4 }]);
  });

  it("groups competency rows, sorted by name, without per-rater rows; below threshold is hidden", () => {
    expect(scores.competencies.map((c) => c.name)).toEqual(["İletişim", "Takım çalışması"]);
    const [communication] = scores.competencies;
    expect(communication.overall).toEqual({ score: 4.25, hidden: false });
    expect(communication.byRelation).toEqual([
      { raterType: "self", cell: { score: 5, hidden: false } },
      { raterType: "teammate", cell: { score: null, hidden: true } },
    ]);
  });

  it("renders the overall, the level from the program's ranges and the hidden cell", () => {
    const period: PersonPeriod = { periodId: P, title: "Sprint 1 · Marketplace", teamName: "Çınar", round: 2, scores };
    const html = renderToStaticMarkup(
      createElement(PersonScoresSection, {
        period,
        levels: [
          { label: "Gelişen", minScore: 1, maxScore: 3.49 },
          { label: "Yetkin", minScore: 3.5, maxScore: 5 },
        ],
        participantId: "u-9",
      }),
    );
    expect(html).toContain("3,87");
    expect(html).toContain("Yetkin ★★");
    expect(html).toContain("2. değerlendirme");
    expect(html).toContain(HIDDEN_SCORE_TEXT);
    expect(html).not.toContain("u-1");
  });

  it("says when the level list could not be read", () => {
    const period: PersonPeriod = { periodId: P, title: "S", teamName: "T", round: 1, scores };
    const html = renderToStaticMarkup(createElement(PersonScoresSection, { period, levels: null, participantId: "u" }));
    expect(html).toContain("Seviye okunamadı");
  });
});
