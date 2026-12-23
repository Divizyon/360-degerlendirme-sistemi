import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { EvaluationTypePageData } from "./evaluation-type-page-data";
import { EvaluationTypePageView } from "./evaluation-type-page-view";

type Assignment = EvaluationTypePageData["assignments"][number];

function task(id: string, raterType: string, raterId: string, rateeId: string, rateeName: string, status = "completed"): Assignment {
  return {
    id,
    raterId,
    raterName: `Değerlendiren ${raterId}`,
    rateeId,
    rateeName,
    raterType,
    status,
    displayStatus: status,
    durationMs: null,
  } as Assignment;
}

function data(overrides: Partial<EvaluationTypePageData> = {}): EvaluationTypePageData {
  return {
    period: {
      id: "p1",
      title: null,
      sprintId: 1,
      sprintName: "Sprint 1",
      teamName: "Divizyon Günlüğü",
      teamId: 1,
      iteration: { id: 5, name: "Güz 2026 Dönemi" },
      startsAt: "2026-12-01T06:00:00Z",
      endsAt: "2026-12-05T14:00:00Z",
      originalEndsAt: "2026-12-05T14:00:00Z",
      source: "system",
      status: "active",
    },
    assignments: [
      task("a1", "progress_survey", "u1", "u1", "Ali Can"),
      task("a2", "progress_survey", "u2", "u2", "Ece Su"),
      task("a3", "teammate", "u2", "u1", "Ali Can"),
      task("a4", "lead", "l1", "u1", "Ali Can"),
      task("a5", "member_to_lead", "u1", "l1", "Lale Ak"),
      task("a6", "program_team", "pt", "u1", "Ali Can"),
    ],
    questions: [
      { id: "q1", body: "Sprint hedefleri netti", position: 1, questionType: "scale", raterTypes: ["progress_survey"] },
    ],
    scores: [
      { participantId: "u1", raterType: "progress_survey", raterKey: "k1", questionId: "q1", score: 4 },
      { participantId: "u2", raterType: "progress_survey", raterKey: "k2", questionId: "q1", score: 4.2 },
    ],
    comments: [{ raterType: "progress_survey", texts: ["Daha az toplantı"] }],
    ...overrides,
  };
}

describe("EvaluationTypePageView", () => {
  it("shows the back link, heading, subtitle, form link and type tabs (no program team)", () => {
    const html = renderToStaticMarkup(<EvaluationTypePageView {...data()} typeKey="progress_survey" direction="hak" />);
    expect(html).toContain('href="/donemler/p1"');
    expect(html).toContain("Divizyon Günlüğü");
    expect(html).toContain("İlerleme anketi");
    expect(html).toContain("SPR-01 · Divizyon Günlüğü · 2 / 2 tamamlandı");
    expect(html).toContain('href="/donemler/p1/sorular"');
    expect(html).toContain("Formu gör");
    expect(html).toMatch(/aria-current="page"[^>]*href="\/donemler\/p1\/tur\/progress_survey"/);
    expect(html).toContain('href="/donemler/p1/tur/teammate"');
    expect(html).toContain('href="/donemler/p1/tur/lead"');
    // All six tabs on every type page (task 031), program team never.
    for (const key of ["progress_survey", "self", "teammate", "lead", "technical", "mentor"]) {
      expect(html).toContain(`href="/donemler/p1/tur/${key}"`);
    }
    expect(html).not.toContain("Program ekibi");
  });

  it("shows question averages and suggestions for the progress survey", () => {
    const html = renderToStaticMarkup(<EvaluationTypePageView {...data()} typeKey="progress_survey" direction="hak" />);
    expect(html).toContain("Soru ortalamaları");
    expect(html).toContain("Sprint hedefleri netti");
    expect(html).toContain("4,1");
    expect(html).toContain("Öneriler");
    expect(html).toContain("Daha az toplantı");
  });

  it("shows the six tabs on the Öz page too", () => {
    const html = renderToStaticMarkup(<EvaluationTypePageView {...data()} typeKey="self" direction="hak" />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/donemler\/p1\/tur\/self"/);
    for (const label of ["İlerleme anketi", "Öz", "Akran", "Lead", "Teknik", "Mentor"]) {
      expect(html).toContain(`</svg>${label}</a>`);
    }
    expect(html).toContain("0 / 0 tamamlandı");
  });

  it("lists every suggestion text of the progress survey", () => {
    const html = renderToStaticMarkup(
      <EvaluationTypePageView
        {...data({
          comments: [
            { raterType: "progress_survey", texts: ["Retro daha kısa olsun", "Daha az toplantı"] },
            { raterType: "progress_survey", texts: ["Kod incelemesi hızlansın"] },
          ],
        })}
        typeKey="progress_survey"
        direction="hak"
      />,
    );
    expect(html).toContain("Daha az toplantı");
    expect(html).toContain("Kod incelemesi hızlansın");
    expect(html).toContain("Retro daha kısa olsun");
    expect(html).not.toContain("Henüz yanıt yok.");
  });

  it("shows the empty state without responses", () => {
    const html = renderToStaticMarkup(
      <EvaluationTypePageView {...data({ scores: [], comments: [] })} typeKey="progress_survey" direction="hak" />,
    );
    expect(html.match(/Henüz yanıt yok\./g)).toHaveLength(2);
  });

  // PO, 22 Aralık 2026: en az 3 yanıt şartı kalktı.
  it("shows a peer average from a single answer and never shows rater names", () => {
    const html = renderToStaticMarkup(
      <EvaluationTypePageView
        {...data({
          scores: [{ participantId: "u1", raterType: "teammate", raterKey: "k-peer", questionId: "q1", score: 3.5 }],
        })}
        typeKey="teammate"
        direction="hak"
      />,
    );
    expect(html).toContain("Ali Can");
    expect(html).toContain("1 / 1");
    expect(html).toContain("3,5");
    expect(html).not.toMatch(/[Ee]n az \d+ yanıt/);
    // Efe (23 Ara): the whole row opens the answers (stretched link), no "Görüntüle" button.
    expect(html).toMatch(/<a (?=[^>]*data-slot="row-link")(?=[^>]*aria-label="Ali Can: yanıtlar")/);
    expect(html).not.toContain(">Görüntüle<");
    expect(html).not.toContain("Değerlendiren");
  });

  it("shows '–' (not 0) for a peer without any score", () => {
    const html = renderToStaticMarkup(<EvaluationTypePageView {...data()} typeKey="teammate" direction="hak" />);
    expect(html).toContain("–");
    expect(html).not.toMatch(/>0,0</);
    expect(html).not.toMatch(/[Ee]n az \d+ yanıt/);
  });

  it("switches a two-way type between the table and the cards", () => {
    const table = renderToStaticMarkup(<EvaluationTypePageView {...data()} typeKey="lead" direction="hak" />);
    expect(table).toContain("Katılımcılar hakkında");
    expect(table).toContain('href="/donemler/p1/tur/lead?yon=den"');
    expect(table).toContain("Tamamlandı");

    const cards = renderToStaticMarkup(<EvaluationTypePageView {...data()} typeKey="lead" direction="den" />);
    expect(cards).toContain("Lead hakkında");
    expect(cards).toContain("Lale Ak");
    expect(cards).toContain("1 / 1 katılımcı yanıtladı");
    expect(cards).not.toMatch(/[Ee]n az \d+ yanıt/);
    // Puanlı cevap yoksa boş durum yazılır.
    expect(cards).toContain("Henüz yanıt yok.");
    expect(cards).not.toContain("Değerlendiren");
  });

  it("shows the criteria averages on the lead card from a single answer, without naming the member", () => {
    const cards = renderToStaticMarkup(
      <EvaluationTypePageView
        {...data({
          questions: [
            { id: "q9", body: "Lead yönlendirmesi açıktı", position: 1, questionType: "scale", raterTypes: ["member_to_lead"] },
          ],
          scores: [{ participantId: "l1", raterType: "member_to_lead", raterKey: "k-m", questionId: "q9", score: 2.5 }],
        })}
        typeKey="lead"
        direction="den"
      />,
    );
    expect(cards).toContain("Lead yönlendirmesi açıktı");
    expect(cards).toContain("2,5");
    expect(cards).not.toContain("Henüz yanıt yok.");
    expect(cards).not.toContain("Değerlendiren");
    expect(cards).not.toContain("Ali Can");
  });
});
