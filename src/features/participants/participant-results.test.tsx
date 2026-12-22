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
  buildInventoryPeriodView,
  buildLevelBandAndInfo,
  buildParticipantPageHref,
  buildRelationCards,
  levelBandMarkerPercent,
  loadParticipantSprintResults,
  parseParticipantDetailParams,
  sprintLabelsByPeriodId,
  type LoadParticipantSprintResultsDeps,
} from "./participant-results";
import { ParticipantResultsView } from "./participant-results-view";

const PARTICIPANT_ID = "11111111-1111-4111-8111-111111111111";
const PERIOD_PUB_ID = "22222222-2222-4222-8222-222222222222";
const PERIOD_DRAFT_ID = "33333333-3333-4333-8333-333333333333";
const PERIOD_INV_ID = "44444444-4444-4444-8444-444444444444";
const PERIOD_PEER_STANDALONE_ID = "55555555-5555-4555-8555-555555555555";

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
    fetchPeriodsForParticipant: async (_id, _role, scope) =>
      scope === "bagimsiz"
        ? [
            {
              id: PERIOD_INV_ID,
              title: "Ana Envanter · program başı",
              source: "baseline_inventory",
              sprintName: null,
              teamName: "Divizyon Günlüğü",
              resultStatus: "published",
              startsAt: "2026-11-16T09:00:00Z",
              publishedAt: "2026-11-20T12:00:00Z",
            },
            {
              id: PERIOD_PEER_STANDALONE_ID,
              title: "Ek Akran Değerlendirmesi",
              source: "peer_import",
              sprintName: null,
              teamName: "Divizyon Günlüğü",
              resultStatus: "published",
              startsAt: "2026-10-10T09:00:00Z",
              publishedAt: "2026-10-15T12:00:00Z",
            },
          ]
        : [
            {
              id: PERIOD_DRAFT_ID,
              title: "SPR-05 · Divizyon Günlüğü",
              source: "system",
              sprintName: "SPR-05",
              teamName: "Divizyon Günlüğü",
              resultStatus: "pending",
              startsAt: "2026-12-20T09:00:00Z",
              publishedAt: null,
            },
            {
              id: PERIOD_PUB_ID,
              title: "SPR-04 · Divizyon Günlüğü",
              source: "system",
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
      { competencyId: "c1", raterType: null, avgScore: 4.0, hiddenByThreshold: false, levelId: "l3" },
    ],
    fetchParticipantTypeScores: async (periodId) =>
      periodId === PERIOD_INV_ID
        ? [{ evaluationType: "baseline_inventory", score: 3.6 }]
        : [
            { evaluationType: "self", score: 4.0 },
            { evaluationType: "teammate", score: 3.8 },
            { evaluationType: "mentor", score: 4.2 },
            { evaluationType: "program_team", score: 4.0 },
            { evaluationType: null, score: 4.0 },
          ],
    fetchScoreLevels: async () => LEVELS,
    fetchCompetencies: async () => [{ id: "c1", name: "İletişim" }],
    fetchInventorySections: async () => [
      {
        section: "Teknik Beceriler",
        sectionPosition: 1,
        baselinePeriodId: PERIOD_INV_ID,
        endPeriodId: null,
        baselineScore: 3.2,
        endScore: null,
      },
      {
        section: "İş Birliği",
        sectionPosition: 2,
        baselinePeriodId: PERIOD_INV_ID,
        endPeriodId: null,
        baselineScore: 4.0,
        endScore: null,
      },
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

  it("emits degerlendirme instead of period in page hrefs while keeping donem, ekip, gorunum", () => {
    expect(
      buildParticipantPageHref(PARTICIPANT_ID, {
        directoryFilters: { iterationId: "8", sprintId: "101", teamId: "1", query: "deniz" },
        viewTab: "bagimsiz",
        periodId: PERIOD_INV_ID,
        subTab: "ayrinti",
      }),
    ).toBe(
      `/katilimcilar/${PARTICIPANT_ID}?donem=8&sprint=101&ekip=1&ara=deniz&gorunum=bagimsiz&degerlendirme=${PERIOD_INV_ID}&sekme=ayrinti`,
    );
  });
});

describe("sprintLabelsByPeriodId", () => {
  const row = (id: string, sprint_id: number | null, round?: number) => ({
    id,
    sprint_id,
    team_id: 1,
    source: "system",
    ...(round === undefined ? {} : { round }),
  });

  it("numbers only the periods that share a sprint and squad", () => {
    const labels = sprintLabelsByPeriodId(
      [row("a", 4, 1), row("b", 4, 2), row("c", 5), row("d", null)],
      new Map([
        [4, "SPR-04"],
        [5, "SPR-05"],
      ]),
    );
    expect(Object.fromEntries(labels)).toEqual({
      a: "SPR-04 · 1. değerlendirme",
      b: "SPR-04 · 2. değerlendirme",
      c: "SPR-05",
    });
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
    );
    expect(details[0]?.cells.find((c) => c.relation === "teammate")).toEqual({
      relation: "teammate",
      status: "hidden",
    });
    expect(details[0]?.weightedScore).toBeNull();
    expect(details[0]?.hidden).toBe(true);
  });
});

describe("buildInventoryPeriodView", () => {
  it("extracts ordered sections and uses stored type score when present", () => {
    const result = buildInventoryPeriodView(
      {
        id: PERIOD_INV_ID,
        title: "Ana Envanter",
        source: "baseline_inventory",
        sprintName: null,
        teamName: "Divizyon Günlüğü",
        resultStatus: "published",
        startsAt: "2026-11-16T09:00:00Z",
        publishedAt: null,
      },
      [
        { section: "Bölüm 2", sectionPosition: 2, baselinePeriodId: PERIOD_INV_ID, endPeriodId: null, baselineScore: 4.0, endScore: null },
        { section: "Bölüm 1", sectionPosition: 1, baselinePeriodId: PERIOD_INV_ID, endPeriodId: null, baselineScore: 3.0, endScore: null },
      ],
      [{ evaluationType: "baseline_inventory", score: 3.7 }],
    );

    expect(result.sections.map((s) => s.section)).toEqual(["Bölüm 1", "Bölüm 2"]);
    expect(result.overall).toEqual({ status: "scored", score: 3.7 });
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
    expect(result.data.isInventory).toBe(false);
    expect(result.data.overall).toEqual({ status: "scored", score: 4 });
    expect(result.data.level?.ordinal).toBe(3);
  });

  it("loads standalone inventory period in the same framework without relation cards or level band", async () => {
    const result = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      parseParticipantDetailParams({ gorunum: "bagimsiz", degerlendirme: "bozuk" }),
      makeDeps(),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.isInventory).toBe(true);
    expect(result.data.selectedPeriod?.id).toBe(PERIOD_INV_ID);
    expect(result.data.overall).toEqual({ status: "scored", score: 3.6 });
    expect(result.data.level).toBeNull();
    expect(result.data.relationCards).toEqual([]);
    expect(result.data.inventorySections).toHaveLength(2);
  });

  it("loads standalone 360 period identically to sprint results", async () => {
    const result = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      parseParticipantDetailParams({
        gorunum: "bagimsiz",
        degerlendirme: PERIOD_PEER_STANDALONE_ID,
      }),
      makeDeps(),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.isInventory).toBe(false);
    expect(result.data.selectedPeriod?.id).toBe(PERIOD_PEER_STANDALONE_ID);
    expect(result.data.overall).toEqual({ status: "scored", score: 4 });
    expect(result.data.relationCards).toHaveLength(4);
  });

  it.each(["program_ekibi", "direktor"] as const)(
    "shows %s the stored overall and competency scores, not an average of the rows",
    async (role) => {
      const result = await loadParticipantSprintResults(
        PARTICIPANT_ID,
        parseParticipantDetailParams({}),
        makeDeps({
          authorize: async () => ({ ok: true, role }),
          fetchParticipantResults: async () => [
            { competencyId: "c1", raterType: "self", avgScore: 5, hiddenByThreshold: false, levelId: null },
            { competencyId: "c1", raterType: "teammate", avgScore: 2, hiddenByThreshold: false, levelId: null },
            { competencyId: "c1", raterType: null, avgScore: 2.3, hiddenByThreshold: false, levelId: null },
          ],
          fetchParticipantTypeScores: async () => [
            { evaluationType: "self", score: 5 },
            { evaluationType: "teammate", score: 2 },
            { evaluationType: null, score: 2.3 },
          ],
        }),
      );
      if (!result.ok) throw new Error(result.message);

      expect(result.data.overall).toEqual({ status: "scored", score: 2.3 });
      expect(result.data.level?.ordinal).toBe(1);
      expect(result.data.competencies[0]?.score).toBe(2.3);
    },
  );

  it("shows no overall score or level when the system stored none (a weighted type is missing)", async () => {
    const params = parseParticipantDetailParams({});
    const result = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      params,
      makeDeps({
        fetchParticipantResults: async () => [
          { competencyId: "c1", raterType: "self", avgScore: 4, hiddenByThreshold: false, levelId: null },
          { competencyId: "c1", raterType: null, avgScore: null, hiddenByThreshold: false, levelId: null },
        ],
        fetchParticipantTypeScores: async () => [{ evaluationType: "self", score: 4 }],
      }),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.overall).toEqual({ status: "empty" });
    expect(result.data.level).toBeNull();
    expect(result.data.competencies[0]?.score).toBeNull();
    const html = renderToStaticMarkup(<ParticipantResultsView data={result.data} params={params} />);
    expect(html).toContain("Genel puan yok");
  });

  it("keeps no hidden peer value anywhere in the data it returns", async () => {
    const result = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      parseParticipantDetailParams({}),
      makeDeps({
        fetchParticipantResults: async () => [
          { competencyId: "c1", raterType: "self", avgScore: 4, hiddenByThreshold: false, levelId: null },
          { competencyId: "c1", raterType: "teammate", avgScore: 1.37, hiddenByThreshold: true, levelId: null },
          { competencyId: "c1", raterType: null, avgScore: 2.63, hiddenByThreshold: true, levelId: null },
        ],
        fetchParticipantTypeScores: async () => [
          { evaluationType: "self", score: 4 },
          { evaluationType: "teammate", score: 1.37 },
          { evaluationType: null, score: 2.63 },
        ],
      }),
    );
    if (!result.ok) throw new Error(result.message);

    const sent = JSON.stringify(result.data);
    expect(sent).not.toContain("1.37");
    expect(sent).not.toContain("2.63");
    expect(result.data.overall).toEqual({ status: "hidden" });
    expect(result.data.level).toBeNull();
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
  it("renders sprint summary view with 4 info cards, level band, 4 relation cards, and competency bars", async () => {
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
    expect(html).toContain("Öz");
    expect(html).toContain("Akran");
    expect(html).toContain("Mentor");
    expect(html).toContain("Yürütücü");
    expect(html).toContain("Tür ağırlıkları uygulanmış kişisel yetkinlik sonuçları");
  });

  it("renders standalone inventory period with section bars and without relation cards or level band", async () => {
    const params = parseParticipantDetailParams({ gorunum: "bagimsiz" });
    const result = await loadParticipantSprintResults(PARTICIPANT_ID, params, makeDeps());
    if (!result.ok) throw new Error(result.message);

    const html = renderToStaticMarkup(
      <ParticipantResultsView data={result.data} params={params} />,
    );

    expect(html).toContain("Ana Envanter · program başı");
    expect(html).toContain("Envanter genel puanı");
    expect(html).toContain("3,6");
    expect(html).toContain("Bölüm puanları");
    expect(html).toContain("Teknik Beceriler");
    expect(html).toContain("İş Birliği");
    expect(html).not.toContain("Değerlendirme türü puanları");
    expect(html).not.toContain("Sonuçlarıma dön");
    expect(html).not.toContain("S1");
  });

  it("renders standalone inventory detail table and sprint detail table", async () => {
    const invParams = parseParticipantDetailParams({
      gorunum: "bagimsiz",
      sekme: "ayrinti",
    });
    const invResult = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      invParams,
      makeDeps(),
    );
    if (!invResult.ok) throw new Error(invResult.message);
    const invHtml = renderToStaticMarkup(
      <ParticipantResultsView data={invResult.data} params={invParams} />,
    );
    expect(invHtml).toContain("Puan ayrıntısı");
    expect(invHtml).toContain("Teknik Beceriler");
    expect(invHtml).toContain("3,2");
    expect(invHtml).toContain("Toplam");
    expect(invHtml).toMatch(/Toplam[\s\S]*3,6/);

    const sprintParams = parseParticipantDetailParams({ sekme: "ayrinti" });
    const sprintResult = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      sprintParams,
      makeDeps({
        // Deliberately differ from competency row average (4.0) to prove Toplam uses
        // participant_type_scores (3.1, 4.4, 3.9, 4.2) and overall score, not row mean.
        fetchParticipantTypeScores: async () => [
          { evaluationType: "self", score: 3.1 },
          { evaluationType: "teammate", score: 4.4 },
          { evaluationType: "mentor", score: 3.9 },
          { evaluationType: "program_team", score: 4.2 },
          { evaluationType: null, score: 4.0 },
        ],
      }),
    );
    if (!sprintResult.ok) throw new Error(sprintResult.message);
    const sprintHtml = renderToStaticMarkup(
      <ParticipantResultsView data={sprintResult.data} params={sprintParams} />,
    );
    expect(sprintHtml).toContain("Puan ayrıntısı");
    expect(sprintHtml).toContain("İletişim");
    expect(sprintHtml).toContain("Ağırlıklı");
    const totalRowMatch = sprintHtml.match(/Toplam[\s\S]*?<\/tr>/);
    expect(totalRowMatch?.[0]).toContain("3,1");
    expect(totalRowMatch?.[0]).toContain("4,4");
    expect(totalRowMatch?.[0]).toContain("3,9");
    expect(totalRowMatch?.[0]).toContain("4,2");
    expect(totalRowMatch?.[0]).toContain("4,0");
  });

  it("renders dash in Toplam row when peer relation is hidden by threshold", async () => {
    const sprintParams = parseParticipantDetailParams({ sekme: "ayrinti" });
    const sprintResult = await loadParticipantSprintResults(
      PARTICIPANT_ID,
      sprintParams,
      makeDeps({
        fetchParticipantResults: async () => [
          { competencyId: "c1", raterType: "self", avgScore: 4.0, hiddenByThreshold: false, levelId: "l3" },
          { competencyId: "c1", raterType: "teammate", avgScore: 3.5, hiddenByThreshold: true, levelId: null },
        ],
      }),
    );
    if (!sprintResult.ok) throw new Error(sprintResult.message);
    const html = renderToStaticMarkup(
      <ParticipantResultsView data={sprintResult.data} params={sprintParams} />,
    );
    const totalRow = html.match(/Toplam[\s\S]*?<\/tr>/)?.[0] ?? "";
    expect(totalRow).toContain("4,0");
    expect(totalRow).not.toContain("3,8");
    expect(totalRow).toContain("—");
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
});
