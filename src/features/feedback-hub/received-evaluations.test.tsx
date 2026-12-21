import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/geri-bildirimler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import type { ScoreLevel } from "@/features/results/score-levels";

import {
  buildReceivedPeriodContent,
  loadReceivedEvaluations,
  parseReceivedEvaluationsParams,
  RECEIVED_MESSAGES,
  type LoadReceivedEvaluationsDeps,
} from "./received-evaluations";
import { ReceivedEvaluationsView } from "./received-evaluations-view";

const NOW = new Date("2026-12-21T12:00:00.000Z");
const PERIOD_PUB = "11111111-1111-4111-8111-111111111111";
const PERIOD_OPEN = "22222222-2222-4222-8222-222222222222";

const LEVELS: ScoreLevel[] = [
  { id: "l1", label: "Gelişime açık", minScore: 1, maxScore: 2.49, raterType: null },
  { id: "l2", label: "Gelişiyor", minScore: 2.5, maxScore: 3.49, raterType: null },
  { id: "l3", label: "Yetkin", minScore: 3.5, maxScore: 4.49, raterType: null },
  { id: "l4", label: "Güçlü", minScore: 4.5, maxScore: 5, raterType: null },
];

function makeDeps(
  overrides: Partial<LoadReceivedEvaluationsDeps> = {},
): LoadReceivedEvaluationsDeps {
  return {
    authorize: async () => ({ ok: true, userId: "u-session" }),
    fetchIterations: async () => [
      { id: 8, name: "Güz 2026", startsOn: "2026-09-01", endsOn: "2027-01-31" },
    ],
    fetchVisiblePeriods: async () => [
      {
        id: PERIOD_OPEN,
        iterationId: 8,
        title: "SPR-01 · Divizyon Günlüğü",
        sprintName: "SPR-01",
        teamName: "Divizyon Günlüğü",
        status: "active",
        resultStatus: "pending",
        startsAt: "2026-12-20T06:00:00Z",
      },
      {
        id: PERIOD_PUB,
        iterationId: 8,
        title: "SPR-04 · Divizyon Günlüğü",
        sprintName: "SPR-04",
        teamName: "Divizyon Günlüğü",
        status: "closed",
        resultStatus: "published",
        startsAt: "2026-12-10T06:00:00Z",
      },
    ],
    fetchSelfTask: async () => ({ id: "self-assign-1", status: "draft" }),
    fetchMyResults: async () => [
      { periodId: PERIOD_PUB, competencyId: "c1", raterType: "self", avgScore: 4.0, raterCount: 1, hiddenByThreshold: false },
      { periodId: PERIOD_PUB, competencyId: "c1", raterType: "teammate", avgScore: 3.8, raterCount: 4, hiddenByThreshold: false },
      { periodId: PERIOD_PUB, competencyId: "c1", raterType: "mentor", avgScore: 4.2, raterCount: 1, hiddenByThreshold: false },
      { periodId: PERIOD_PUB, competencyId: "c1", raterType: "program_team", avgScore: 4.0, raterCount: 1, hiddenByThreshold: false },
    ],
    fetchMyScores: async () => [
      { evaluationType: null, score: 4.0, hidden: false },
      { evaluationType: "self", score: 4.0, hidden: false },
      { evaluationType: "teammate", score: 3.8, hidden: false },
      { evaluationType: "mentor", score: 4.2, hidden: false },
      { evaluationType: "program_team", score: 4.0, hidden: false },
    ],
    fetchMyComments: async () => [
      { competencyId: "c1", competencyName: "İletişim", raterType: "teammate", texts: ["Akran yorumu 1", "Akran yorumu 2"] },
      { competencyId: "c1", competencyName: "İletişim", raterType: "mentor", texts: ["Mentor yorumu"] },
    ],
    fetchMyWeights: async () => [
      { evaluationType: "self", weight: 20 },
      { evaluationType: "teammate", weight: 30 },
      { evaluationType: "mentor", weight: 30 },
      { evaluationType: "program_team", weight: 20 },
    ],
    fetchScoreLevels: async () => LEVELS,
    fetchCompetencies: async () => [{ id: "c1", name: "İletişim" }],
    now: () => NOW,
    ...overrides,
  };
}

describe("anonymity rules", () => {
  it("hides peer score, ALL comments, overall score, and competency score when hidden_by_threshold is true", () => {
    const content = buildReceivedPeriodContent({
      periodId: PERIOD_PUB,
      results: [
        { periodId: PERIOD_PUB, competencyId: "c1", raterType: "self", avgScore: 4.0, raterCount: 1, hiddenByThreshold: false },
        { periodId: PERIOD_PUB, competencyId: "c1", raterType: "teammate", avgScore: 2.5, raterCount: 2, hiddenByThreshold: true },
        { periodId: PERIOD_PUB, competencyId: "c1", raterType: "mentor", avgScore: 4.2, raterCount: 1, hiddenByThreshold: false },
      ],
      scores: [
        { evaluationType: null, score: 3.6, hidden: false },
        { evaluationType: "self", score: 4.0, hidden: false },
        { evaluationType: "teammate", score: 2.5, hidden: true },
        { evaluationType: "mentor", score: 4.2, hidden: false },
      ],
      comments: [
        { competencyId: "c1", competencyName: "İletişim", raterType: "teammate", texts: ["Gizli akran yorumu"] },
        { competencyId: "c1", competencyName: "İletişim", raterType: "mentor", texts: ["Açık mentor yorumu"] },
      ],
      weights: [],
      scoreLevels: LEVELS,
      competencies: [{ id: "c1", name: "İletişim" }],
      typeFilter: "all",
    });

    expect(content.peerHidden).toBe(true);
    expect(content.overall).toEqual({ status: "hidden" });
    expect(content.relationCards.find((c) => c.relation === "teammate")).toMatchObject({
      status: "hidden",
      score: null,
    });
    expect(content.competencies[0]).toMatchObject({
      hidden: true,
      score: null,
    });
    expect(content.comments).toEqual([]);
  });

  it("hides CommentsCard and comments in rendered view when peer threshold is not met", async () => {
    const result = await loadReceivedEvaluations(
      parseReceivedEvaluationsParams({}),
      makeDeps({
        fetchMyResults: async () => [
          { periodId: PERIOD_PUB, competencyId: "c1", raterType: "teammate", avgScore: 2.5, raterCount: 2, hiddenByThreshold: true },
          { periodId: PERIOD_PUB, competencyId: "c1", raterType: "mentor", avgScore: 4.2, raterCount: 1, hiddenByThreshold: false },
        ],
        fetchMyScores: async () => [
          { evaluationType: null, score: 3.6, hidden: false },
          { evaluationType: "teammate", score: 2.5, hidden: true },
          { evaluationType: "mentor", score: 4.2, hidden: false },
        ],
        fetchMyComments: async () => [
          { competencyId: "c1", competencyName: "İletişim", raterType: "teammate", texts: ["Gizli akran yorumu"] },
          { competencyId: "c1", competencyName: "İletişim", raterType: "mentor", texts: ["Gizli kalması gereken mentor yorumu"] },
        ],
      }),
    );
    if (!result.ok) throw new Error(result.message);

    const html = renderToStaticMarkup(<ReceivedEvaluationsView data={result.data} />);
    expect(html).toContain(RECEIVED_MESSAGES.peerHidden);
    expect(html).not.toContain("Aldığım açık uçlu yorumlar");
    expect(html).not.toContain("Gizli akran yorumu");
    expect(html).not.toContain("Gizli kalması gereken mentor yorumu");
  });

  it("returns hasResults=false and hides all comments when participant_results is empty", async () => {
    const content = buildReceivedPeriodContent({
      periodId: PERIOD_PUB,
      results: [],
      scores: [{ evaluationType: null, score: 4.0, hidden: false }],
      comments: [
        { competencyId: "c1", competencyName: "İletişim", raterType: "mentor", texts: ["Görünmemesi gereken yorum"] },
      ],
      weights: [],
      scoreLevels: LEVELS,
      competencies: [{ id: "c1", name: "İletişim" }],
      typeFilter: "all",
    });

    expect(content.hasResults).toBe(false);
    expect(content.comments).toEqual([]);

    const result = await loadReceivedEvaluations(
      parseReceivedEvaluationsParams({}),
      makeDeps({
        fetchMyResults: async () => [],
        fetchMyScores: async () => [],
        fetchMyComments: async () => [
          { competencyId: "c1", competencyName: "İletişim", raterType: "mentor", texts: ["Görünmemesi gereken yorum"] },
        ],
      }),
    );
    if (!result.ok) throw new Error(result.message);

    const html = renderToStaticMarkup(<ReceivedEvaluationsView data={result.data} />);
    expect(html).toContain(RECEIVED_MESSAGES.noEvaluation);
    expect(html).not.toContain("Görünmemesi gereken yorum");
    expect(html).not.toContain("Aldığım açık uçlu yorumlar");
  });

  it("never fetches scores/results/comments for an unpublished period and keeps open self task", async () => {
    const fetchMyResults = vi.fn();
    const fetchMyScores = vi.fn();
    const fetchMyComments = vi.fn();

    const result = await loadReceivedEvaluations(
      parseReceivedEvaluationsParams({ degerlendirme: PERIOD_OPEN }),
      makeDeps({ fetchMyResults, fetchMyScores, fetchMyComments }),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.isPublished).toBe(false);
    expect(result.data.selfTask?.label).toBe("Taslağa devam et");
    expect(fetchMyResults).not.toHaveBeenCalled();
    expect(fetchMyScores).not.toHaveBeenCalled();
    expect(fetchMyComments).not.toHaveBeenCalled();
  });

  it("ignores any participantId in URL query params and uses only session userId", async () => {
    const fetchVisiblePeriods = vi.fn(async () => []);
    const rawParams = {
      participantId: "other-user-id",
      kisi: "other-user-id",
    } as Record<string, string>;

    await loadReceivedEvaluations(
      parseReceivedEvaluationsParams(rawParams),
      makeDeps({ fetchVisiblePeriods }),
    );

    expect(fetchVisiblePeriods).toHaveBeenCalledWith("u-session");
  });
});

describe("ReceivedEvaluationsView", () => {
  it("renders Tümü view with overall score, level, 4 clickable relation cards, competencies, and comments", async () => {
    const result = await loadReceivedEvaluations(
      parseReceivedEvaluationsParams({}),
      makeDeps(),
    );
    if (!result.ok) throw new Error(result.message);

    const html = renderToStaticMarkup(<ReceivedEvaluationsView data={result.data} />);
    expect(html).toContain("Genel 360° puanım");
    expect(html).toContain("4,0");
    expect(html).toContain("Seviye 3 · Yetkin");
    expect(html).toContain("Yetkinlik puanlarım");
    expect(html).toContain("Değerlendirme türlerine göre puanım");
    expect(html).toContain("Kendi yanıtım");
    expect(html).toContain("Anonim ortalama");
    expect(html).toContain("Mentor kaynağı");
    expect(html).toContain("Yürütücü kaynağı");
    expect(html).toContain("Aldığım açık uçlu yorumlar");
    expect(html).toContain("Akran yorumu 1");
    expect(html).toContain("Mentor yorumu");
  });

  it("renders single teammate view with anonymity notice and respects contentFilter", async () => {
    const scoresOnly = await loadReceivedEvaluations(
      parseReceivedEvaluationsParams({ tur: "teammate", icerik: "scores" }),
      makeDeps(),
    );
    if (!scoresOnly.ok) throw new Error(scoresOnly.message);

    const htmlScores = renderToStaticMarkup(
      <ReceivedEvaluationsView data={scoresOnly.data} />,
    );
    expect(htmlScores).toContain(RECEIVED_MESSAGES.peerAnonymityNote);
    expect(htmlScores).toContain("Akran puanım");
    expect(htmlScores).not.toContain("Aldığım açık uçlu yorumlar");

    const commentsOnly = await loadReceivedEvaluations(
      parseReceivedEvaluationsParams({ tur: "teammate", icerik: "comments" }),
      makeDeps(),
    );
    if (!commentsOnly.ok) throw new Error(commentsOnly.message);
    const htmlComments = renderToStaticMarkup(
      <ReceivedEvaluationsView data={commentsOnly.data} />,
    );
    expect(htmlComments).not.toContain("Akran puanım");
    expect(htmlComments).toContain("Aldığım açık uçlu yorumlar");
  });

  it("renders unpublished state and self-task card without scores", async () => {
    const result = await loadReceivedEvaluations(
      parseReceivedEvaluationsParams({ degerlendirme: PERIOD_OPEN }),
      makeDeps(),
    );
    if (!result.ok) throw new Error(result.message);

    const html = renderToStaticMarkup(<ReceivedEvaluationsView data={result.data} />);
    expect(html).toContain("Henüz yayımlanmadı");
    expect(html).toContain("Taslağa devam et");
    expect(html).not.toContain("Genel 360° puanım");
  });
});
