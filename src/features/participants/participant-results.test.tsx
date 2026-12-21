import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/katilimcilar/11111111-1111-4111-8111-111111111111",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import type { ScoreLevel } from "@/features/results/score-levels";
import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  buildCompetencyBars,
  buildCompetencyDetailsAndBars,
  buildLevelBandAndInfo,
  buildParticipantPageHref,
  buildRelationCards,
  levelBandMarkerPercent,
  loadParticipantSprintResults,
  parseParticipantDetailParams,
  type LoadParticipantSprintResultsDeps,
} from "./participant-results";
import { ParticipantResultsView } from "./participant-results-view";

const PARTICIPANT_ID = "11111111-1111-4111-8111-111111111111";
const PERIOD_PUB_ID = "22222222-2222-4222-8222-222222222222";
const PERIOD_DRAFT_ID = "33333333-3333-4333-8333-333333333333";

const LEVELS: ScoreLevel[] = [
  { id: "l1", label: "Gelişime açık", minScore: 1, maxScore: 2.49, raterType: null },
  { id: "l2", label: "Gelişiyor", minScore: 2.5, maxScore: 3.49, raterType: null },
  { id: "l3", label: "Yetkin", minScore: 3.5, maxScore: 4.49, raterType: null },
  { id: "l4", label: "Güçlü", minScore: 4.5, maxScore: 5, raterType: null },
];

function makeDeps(
  overrides: Partial<LoadParticipantSprintResultsDeps> = {},
): LoadParticipantSprintResultsDeps {
  return {
    authorize: async () => ({ ok: true, role: "program_ekibi" }),
    fetchUser: async () => ({
      id: PARTICIPANT_ID,
      name: "Deniz",
      surname: "Aydın",
    }),
    fetchSprintPeriodsForParticipant: async () => [
      {
        id: PERIOD_DRAFT_ID,
        title: "SPR-05 · Divizyon Günlüğü",
        sprintName: "SPR-05",
        teamName: "Divizyon Günlüğü",
        resultStatus: "pending",
        startsAt: "2026-12-20T09:00:00Z",
        publishedAt: null,
      },
      {
        id: PERIOD_PUB_ID,
        title: "SPR-04 · Divizyon Günlüğü",
        sprintName: "SPR-04",
        teamName: "Divizyon Günlüğü",
        resultStatus: "published",
        startsAt: "2026-12-10T09:00:00Z",
        publishedAt: "2026-12-15T12:00:00Z",
      },
    ],
    fetchParticipantResults: async () => [
      { competencyId: "c1", raterType: "self", avgScore: 4.0, hiddenByThreshold: false, levelId: "l3" },
      { competencyId: "c1", raterType: "teammate", avgScore: 3.8, hiddenByThreshold: false, levelId: "l3" },
      { competencyId: "c1", raterType: "mentor", avgScore: 4.2, hiddenByThreshold: false, levelId: "l3" },
      { competencyId: "c1", raterType: "program_team", avgScore: 4.0, hiddenByThreshold: false, levelId: "l3" },
    ],
    fetchParticipantTypeScores: async () => [
      { evaluationType: "self", score: 4.0 },
      { evaluationType: "teammate", score: 3.8 },
      { evaluationType: "mentor", score: 4.2 },
      { evaluationType: "program_team", score: 4.0 },
    ],
    fetchScoreLevels: async () => LEVELS,
    fetchCompetencies: async () => [{ id: "c1", name: "İletişim" }],
    fetchTypeWeights: async () => [
      { evaluationType: "self", weight: 20 },
      { evaluationType: "teammate", weight: 30 },
      { evaluationType: "mentor", weight: 30 },
      { evaluationType: "program_team", weight: 20 },
    ],
    ...overrides,
  };
}

describe("parseParticipantDetailParams", () => {
  it("keeps ?donem= as iteration filter and ignores invalid/non-UUID ?degerlendirme=", () => {
    const parsed = parseParticipantDetailParams({
      donem: "8",
      degerlendirme: "not-a-uuid",
    });
    expect(parsed.directoryFilters.iterationId).toBe("8");
    expect(parsed.requestedPeriodId).toBeNull();

    const valid = parseParticipantDetailParams({
      donem: "8",
      degerlendirme: PERIOD_PUB_ID,
    });
    expect(valid.directoryFilters.iterationId).toBe("8");
    expect(valid.requestedPeriodId).toBe(PERIOD_PUB_ID);

    const legacy = parseParticipantDetailParams({
      donem: "8",
      period: PERIOD_DRAFT_ID,
    });
    expect(legacy.requestedPeriodId).toBe(PERIOD_DRAFT_ID);
  });

  it("emits degerlendirme instead of period in page hrefs while keeping donem and ekip", () => {
    expect(
      buildParticipantPageHref(PARTICIPANT_ID, {
        directoryFilters: { iterationId: "8", sprintId: "101", teamId: "1", query: "deniz" },
        viewTab: "sprint",
        periodId: PERIOD_PUB_ID,
        subTab: "ayrinti",
      }),
    ).toBe(
      `/katilimcilar/${PARTICIPANT_ID}?donem=8&sprint=101&ekip=1&ara=deniz&degerlendirme=${PERIOD_PUB_ID}&sekme=ayrinti`,
    );
  });
});

describe("buildLevelBandAndInfo", () => {
  it("highlights the matching level band and formats range label", () => {
    const { level, levelBand } = buildLevelBandAndInfo(
      { status: "scored", score: 4.0 },
      LEVELS,
    );

    expect(level).toEqual({
      ordinal: 3,
      label: "Yetkin",
      rangeLabel: "3,5 ≤ x < 4,5",
      minScore: 3.5,
      maxScore: 4.49,
    });
    expect(levelBand.map((item) => [item.shortCode, item.isCurrent])).toEqual([
      ["S1", false],
      ["S2", false],
      ["S3", true],
      ["S4", false],
    ]);
    expect(levelBandMarkerPercent(4.0, levelBand)).toBe(75);
  });
});

describe("anonymity and threshold masking", () => {
  it("hides peer relation card when hidden_by_threshold is true", () => {
    const cards = buildRelationCards(
      [
        { competencyId: "c1", raterType: "teammate", avgScore: 3.5, hiddenByThreshold: true, levelId: null },
        { competencyId: "c1", raterType: "self", avgScore: 4.0, hiddenByThreshold: false, levelId: null },
      ],
      [{ evaluationType: "teammate", score: 3.5 }],
      true,
    );

    expect(cards.find((c) => c.relation === "teammate")).toMatchObject({
      label: "Akran",
      status: "hidden",
      score: null,
    });
    expect(cards.find((c) => c.relation === "self")).toMatchObject({
      label: "Öz",
      status: "scored",
      score: 4.0,
    });
    expect(cards.find((c) => c.relation === "program_team")?.label).toBe("Yürütücü");
  });

  it("hides competency score and detail weighted score when peer score is hidden by threshold", () => {
    const bars = buildCompetencyBars(
      [
        { competencyId: "c1", raterType: "teammate", avgScore: 3.2, hiddenByThreshold: true, levelId: null },
        { competencyId: "c1", raterType: "self", avgScore: 4.0, hiddenByThreshold: false, levelId: null },
      ],
      [{ id: "c1", name: "İşbirliği" }],
      [{ evaluationType: "self", weight: 50 }, { evaluationType: "teammate", weight: 50 }],
    );
    expect(bars).toEqual([
      { competencyId: "c1", competencyName: "İşbirliği", score: null, hidden: true },
    ]);

    const { details } = buildCompetencyDetailsAndBars(
      [
        { competencyId: "c1", raterType: "teammate", avgScore: 3.2, hiddenByThreshold: true, levelId: null },
        { competencyId: "c1", raterType: "self", avgScore: 4.0, hiddenByThreshold: false, levelId: null },
      ],
      [{ id: "c1", name: "İşbirliği" }],
      [{ evaluationType: "self", weight: 50 }, { evaluationType: "teammate", weight: 50 }],
    );
    expect(details[0]?.cells.find((c) => c.relation === "teammate")).toEqual({
      relation: "teammate",
      status: "hidden",
    });
    expect(details[0]?.weightedScore).toBeNull();
    expect(details[0]?.hidden).toBe(true);
  });
});

describe("loadParticipantSprintResults", () => {
  it("rejects unauthorized roles before fetching user or results", async () => {
    const fetchUser = vi.fn();
    const result = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      parseParticipantDetailParams({}),
      makeDeps({
        authorize: async () => ({ ok: false, message: AUTH_MESSAGES.forbidden }),
        fetchUser,
      }),
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(fetchUser).not.toHaveBeenCalled();
  });

  it("defaults to newest published period when ?donem=8 is an iteration id or ?degerlendirme= is invalid", async () => {
    const result = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      parseParticipantDetailParams({ donem: "8", degerlendirme: "invalid" }),
      makeDeps(),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.selectedPeriod?.id).toBe(PERIOD_PUB_ID);
    expect(result.data.isPublished).toBe(true);
    expect(result.data.overall).toEqual({ status: "scored", score: 4 });
    expect(result.data.level?.ordinal).toBe(3);
    expect(result.data.relationCards.map((c) => c.label)).toEqual([
      "Öz",
      "Akran",
      "Mentor",
      "Yürütücü",
    ]);
  });

  it("skips loading scores for unpublished period", async () => {
    const fetchParticipantResults = vi.fn();
    const result = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      parseParticipantDetailParams({ degerlendirme: PERIOD_DRAFT_ID }),
      makeDeps({ fetchParticipantResults }),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.selectedPeriod?.id).toBe(PERIOD_DRAFT_ID);
    expect(result.data.isPublished).toBe(false);
    expect(fetchParticipantResults).not.toHaveBeenCalled();
  });
});

describe("ParticipantResultsView", () => {
  it("renders summary view with 4 info cards, level band, 4 relation cards, and competency bars", async () => {
    const params = parseParticipantDetailParams({
      donem: "8",
      sprint: "101",
      ekip: "1",
      ara: "deniz",
    });
    const result = await loadParticipantSprintResults(PARTICIPANT_ID, params, makeDeps());
    if (!result.ok) throw new Error(result.message);

    const html = renderToStaticMarkup(
      <ParticipantResultsView data={result.data} params={params} />,
    );

    expect(html).toContain("Katılımcı listesine dön");
    expect(html).toContain('href="/katilimcilar?donem=8&amp;sprint=101&amp;ekip=1&amp;ara=deniz"');
    expect(html).toContain('name="degerlendirme"');
    expect(html).toContain("Sprint sonuçları");
    expect(html).toContain("Sprintten bağımsız");
    expect(html).toContain("Dönemdeki squad");
    expect(html).toContain("Değerlendirme dönemi");
    expect(html).toContain("Sonuç durumu");
    expect(html).toContain("Kişisel seviye");
    expect(html).toContain("Seviye 3");
    expect(html).toContain("Genel 360° puanı");
    expect(html).toContain("4,0");
    expect(html).toContain("S1");
    expect(html).toContain("S4");
    expect(html).toContain("Öz");
    expect(html).toContain("Akran");
    expect(html).toContain("Mentor");
    expect(html).toContain("Yürütücü");
    expect(html).toContain("Tür ağırlıkları uygulanmış kişisel yetkinlik sonuçları");
    expect(html).toContain("İletişim");
  });

  it("renders unpublished message without any score values", async () => {
    const params = parseParticipantDetailParams({ degerlendirme: PERIOD_DRAFT_ID });
    const result = await loadParticipantSprintResults(PARTICIPANT_ID, params, makeDeps());
    if (!result.ok) throw new Error(result.message);

    const html = renderToStaticMarkup(
      <ParticipantResultsView data={result.data} params={params} />,
    );

    expect(html).toContain("Bu dönemin sonucu henüz yayımlanmadı.");
    expect(html).not.toContain("Genel 360° puanı");
  });

  it("renders competency detail table and standalone inventory tab", async () => {
    const detailParams = parseParticipantDetailParams({ sekme: "ayrinti" });
    const result = await loadParticipantSprintResults(PARTICIPANT_ID, detailParams, makeDeps());
    if (!result.ok) throw new Error(result.message);

    const detailHtml = renderToStaticMarkup(
      <ParticipantResultsView data={result.data} params={detailParams} />,
    );
    expect(detailHtml).toContain("Puan ayrıntısı");
    expect(detailHtml).toContain("İletişim");
    expect(detailHtml).toContain("Ağırlıklı");

    const invParams = parseParticipantDetailParams({ gorunum: "bagimsiz" });
    const invHtml = renderToStaticMarkup(
      <ParticipantResultsView
        data={result.data}
        params={invParams}
        inventoryData={{ groups: [], progress: null }}
      />,
    );
    expect(invHtml).toContain("Bu katılımcı için envanter sonucu bulunmuyor");
    expect(invHtml).not.toContain("Sonuçlarıma dön");
  });
});
