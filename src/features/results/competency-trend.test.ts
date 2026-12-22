import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import type {
  BaselineComparisonPeriodRow,
  BaselineComparisonResultRow,
} from "./baseline-comparison";
import {
  buildCompetencyTrend,
  loadCompetencyTrend,
  periodsWithParticipantResults,
  type LoadCompetencyTrendDeps,
} from "./competency-trend";
import type { PeriodScoreRow } from "./period-scores";

const USER_1 = "11111111-1111-4111-8111-111111111111";
const USER_2 = "22222222-2222-4222-8222-222222222222";
const P_BASE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P_MID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const P_LAST = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const PERIODS: BaselineComparisonPeriodRow[] = [
  // Intentionally out of order to verify AC1 chronological sorting.
  {
    id: P_LAST,
    title: "Sprint 14",
    source: "system",
    status: "closed",
    resultStatus: "published",
    startsAt: "2026-12-01T09:00:00.000Z",
    endsAt: "2026-12-05T18:00:00.000Z",
    publishedAt: "2026-12-06T09:00:00.000Z",
    scaleKey: "1-5",
  },
  {
    id: P_BASE,
    title: "Başlangıç Envanteri",
    source: "baseline_inventory",
    status: "closed",
    resultStatus: "published",
    startsAt: "2026-09-01T09:00:00.000Z",
    endsAt: "2026-09-05T18:00:00.000Z",
    publishedAt: "2026-09-06T09:00:00.000Z",
    scaleKey: "1-5",
  },
  {
    id: P_MID,
    title: "Sprint 10",
    source: "peer_import",
    status: "closed",
    resultStatus: "published",
    startsAt: "2026-10-15T09:00:00.000Z",
    endsAt: "2026-10-20T18:00:00.000Z",
    publishedAt: "2026-10-21T09:00:00.000Z",
    scaleKey: "1-5",
  },
];

describe("buildCompetencyTrend (US 2.3.4 AC1–AC4)", () => {
  it("orders periods chronologically including baseline, computes consecutive deltas, and breaks line on missing/incomparable periods", () => {
    const results: BaselineComparisonResultRow[] = [
      // Self: P_BASE = 3.0, P_MID = missing (line break!), P_LAST = 4.2 (no delta from P_MID because P_MID missing)
      {
        periodId: P_BASE,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "self",
        raterId: null,
        avgScore: 3.0,
        raterCount: 1,
        computedAt: "2026-09-06T09:00:00.000Z",
      },
      {
        periodId: P_LAST,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "self",
        raterId: null,
        avgScore: 4.2,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
      // Peer: P_BASE = 3.1, P_MID = 3.6 (+0.5), P_LAST = 3.9 (+0.3)
      {
        periodId: P_BASE,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 3.1,
        raterCount: 4,
        computedAt: "2026-09-06T09:00:00.000Z",
      },
      {
        periodId: P_MID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 3.6,
        raterCount: 4,
        computedAt: "2026-10-21T09:00:00.000Z",
      },
      {
        periodId: P_LAST,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 3.9,
        raterCount: 5,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const points = buildCompetencyTrend({
      periods: PERIODS,
      results,
      competencyId: "c-1",
    });

    // AC1: chronological order
    expect(points.map((p) => p.periodId)).toEqual([P_BASE, P_MID, P_LAST]);

    // AC4: missing period sets score = null and status = "missing" (line breaks)
    expect(points[0].self).toEqual({
      score: 3.0,
      status: "comparable",
      deltaFromPrevious: null,
      isProgress: false,
    });
    expect(points[1].self).toEqual({
      score: null,
      status: "missing",
      deltaFromPrevious: null,
      isProgress: false,
    });
    expect(points[2].self).toEqual({
      score: 4.2,
      status: "comparable",
      deltaFromPrevious: null,
      isProgress: false,
    });

    // AC3: comparable consecutive peer deltas
    expect(points[1].peer).toEqual({
      score: 3.6,
      status: "comparable",
      deltaFromPrevious: 0.5,
      isProgress: true,
    });
    expect(points[2].peer).toEqual({
      score: 3.9,
      status: "comparable",
      deltaFromPrevious: 0.3,
      isProgress: false,
    });
  });

  it("AC4: breaks the line only on scale mismatch; a peer period with 2 raters (old hidden flag) is comparable (PO 22 Aralık 2026)", () => {
    const results: BaselineComparisonResultRow[] = [
      {
        periodId: P_BASE,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "self",
        raterId: null,
        avgScore: 8.0,
        raterCount: 1,
        computedAt: "2026-09-06T09:00:00.000Z",
        scaleKey: "1-10",
      },
      {
        periodId: P_MID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 3.5,
        raterCount: 2,
        computedAt: "2026-10-21T09:00:00.000Z",
      },
      {
        periodId: P_LAST,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 4.1,
        raterCount: 4,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const points = buildCompetencyTrend({
      periods: PERIODS,
      results,
      competencyId: "c-1",
    });

    expect(points[0].self).toMatchObject({
      score: null,
      status: "scale_mismatch",
    });
    expect(points[1].peer).toEqual({
      score: 3.5,
      status: "comparable",
      deltaFromPrevious: null,
      isProgress: false,
    });
    // 2 değerlendiricili dönem artık karşılaştırılabilir: sonraki dönemin farkı ondan hesaplanır.
    expect(points[2].peer).toEqual({
      score: 4.1,
      status: "comparable",
      deltaFromPrevious: expect.closeTo(0.6, 10),
      isProgress: true,
    });
  });

  it("shows a peer score from a single rater and leaves a period without a score as missing (not 0)", () => {
    const results: BaselineComparisonResultRow[] = [
      {
        periodId: P_MID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: null,
        raterCount: 0,
        computedAt: "2026-10-21T09:00:00.000Z",
      },
      {
        periodId: P_LAST,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 2.0,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const points = buildCompetencyTrend({ periods: PERIODS, results, competencyId: "c-1" });
    const byPeriod = new Map(points.map((p) => [p.periodId, p]));

    expect(byPeriod.get(P_MID)?.peer).toEqual({ score: null, status: "missing", deltaFromPrevious: null, isProgress: false });
    expect(byPeriod.get(P_LAST)?.peer).toEqual({ score: 2, status: "comparable", deltaFromPrevious: null, isProgress: false });
  });
});

describe("loadCompetencyTrend (US 2.3.4 AC2 & authorization)", () => {
  function makeDeps(
    overrides: Partial<LoadCompetencyTrendDeps> = {},
  ): LoadCompetencyTrendDeps {
    return {
      authorize: vi.fn(async () => ({ ok: true as const, role: "program_ekibi" as const })),
      listParticipants: vi.fn(async () => [{ id: USER_2, name: "Ada Yılmaz" }]),
      getParticipant: vi.fn(async (id) => ({ id, name: "Ada Yılmaz" })),
      listPeriods: vi.fn(async () => PERIODS),
      listParticipantResults: vi.fn<LoadCompetencyTrendDeps["listParticipantResults"]>(
        async (): Promise<BaselineComparisonResultRow[]> => [
          {
            periodId: P_LAST,
            participantId: USER_2,
            competencyId: "c-1",
            raterType: "self",
            raterId: null,
            avgScore: 4.4,
            raterCount: 1,
            computedAt: "2026-12-06T09:00:00.000Z",
          },
        ],
      ),
      listPeriodScores: vi.fn<LoadCompetencyTrendDeps["listPeriodScores"]>(
        async (periodId: string): Promise<PeriodScoreRow[]> => {
          if (periodId === P_BASE) {
            return [
              {
                participant_id: USER_2,
                rater_type: "self",
                rater_key: "self:u2",
                competency_id: "c-1",
                period_question_id: "q-1",
                score: 3,
                rater_id: USER_2,
              },
              {
                participant_id: USER_2,
                rater_type: "self",
                rater_key: "self:u2",
                competency_id: "c-2",
                period_question_id: "q-2",
                score: 4,
                rater_id: USER_2,
              },
            ];
          }
          return [];
        },
      ),
      listQuestionWeights: vi.fn<LoadCompetencyTrendDeps["listQuestionWeights"]>(
        async () => new Map([["q-1", 1], ["q-2", 1]]),
      ),
      listCompetencies: vi.fn(async () => [
        { id: "c-1", name: "İletişim" },
        { id: "c-2", name: "Liderlik" },
      ]),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("allows selecting a specific competency (AC2)", async () => {
    const result = await loadCompetencyTrend(
      { participantId: USER_2, competencyId: "c-2" },
      makeDeps(),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.selectedCompetency).toEqual({
        id: "c-2",
        name: "Liderlik",
      });
      expect(result.data.points[0].self.score).toBe(4.0);
    }
  });

  it("denies unauthorized users before reading data", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });
    const result = await loadCompetencyTrend({}, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.listPeriods).not.toHaveBeenCalled();
    expect(deps.listParticipantResults).not.toHaveBeenCalled();
    expect(deps.listPeriodScores).not.toHaveBeenCalled();
  });

  it("reads draft baseline_inventory and peer_import via get_period_scores, skips draft system periods, and shows a peer score from 2 rater_keys", async () => {
    const P_DRAFT_SYS = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const draftImportPeriods: BaselineComparisonPeriodRow[] = [
      {
        ...PERIODS[1], // baseline_inventory
        status: "draft",
        resultStatus: "pending",
      },
      {
        ...PERIODS[2], // peer_import
        status: "draft",
        resultStatus: "pending",
      },
      {
        id: P_DRAFT_SYS,
        title: "Taslak Sistem",
        source: "system",
        status: "draft",
        resultStatus: "pending",
        startsAt: "2026-11-01T09:00:00.000Z",
        endsAt: "2026-11-05T18:00:00.000Z",
        publishedAt: null,
      },
      PERIODS[0], // system closed
    ];

    const deps = makeDeps({
      listPeriods: vi.fn(async () => draftImportPeriods),
      listPeriodScores: vi.fn<LoadCompetencyTrendDeps["listPeriodScores"]>(
        async (periodId: string): Promise<PeriodScoreRow[]> => {
          if (periodId === P_BASE) {
            return [
              {
                participant_id: USER_2,
                rater_type: "self",
                rater_key: "import:row-1",
                competency_id: "c-1",
                period_question_id: "q-1",
                score: 3,
                rater_id: null,
              },
            ];
          }
          if (periodId === P_MID) {
            // Only 2 distinct rater_keys with rater_id: null -> still shown (no threshold, PO 22 Aralık 2026).
            return [
              {
                participant_id: USER_2,
                rater_type: "teammate",
                rater_key: "anon-peer-1",
                competency_id: "c-1",
                period_question_id: "q-1",
                score: 3,
                rater_id: null,
              },
              {
                participant_id: USER_2,
                rater_type: "teammate",
                rater_key: "anon-peer-2",
                competency_id: "c-1",
                period_question_id: "q-1",
                score: 4,
                rater_id: null,
              },
            ];
          }
          return [];
        },
      ),
      listParticipantResults: vi.fn<LoadCompetencyTrendDeps["listParticipantResults"]>(
        async (_participantId, periodIds): Promise<BaselineComparisonResultRow[]> => {
          expect(periodIds).toEqual([P_LAST]); // P_DRAFT_SYS excluded
          return [
            {
              periodId: P_LAST,
              participantId: USER_2,
              competencyId: "c-1",
              raterType: "teammate",
              raterId: null,
              avgScore: 4.2,
              raterCount: 4,
              computedAt: "2026-12-06T09:00:00.000Z",
            },
          ];
        },
      ),
    });

    const result = await loadCompetencyTrend({ competencyId: "c-1" }, deps);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.points.map((p) => p.periodId)).toEqual([
        P_BASE,
        P_MID,
        P_LAST,
      ]);
      expect(result.data.points[0].self).toMatchObject({
        score: 3.0,
        status: "comparable",
      });
      expect(result.data.points[1].peer).toEqual({
        score: 3.5,
        status: "comparable",
        deltaFromPrevious: null,
        isProgress: false,
      });
      expect(result.data.points[2].peer).toEqual({
        score: 4.2,
        status: "comparable",
        deltaFromPrevious: expect.closeTo(0.7, 10),
        isProgress: true,
      });
    }
  });

  it("computes weighted scores for peer_import with >=3 distinct rater_keys (rater_id: null)", async () => {
    const deps = makeDeps({
      listPeriods: vi.fn(async () => [PERIODS[2]]),
      listPeriodScores: vi.fn<LoadCompetencyTrendDeps["listPeriodScores"]>(
        async (): Promise<PeriodScoreRow[]> => [
          {
            participant_id: USER_2,
            rater_type: "teammate",
            rater_key: "anon-peer-1",
            competency_id: "c-1",
            period_question_id: "q-1",
            score: 3,
            rater_id: null,
          },
          {
            participant_id: USER_2,
            rater_type: "teammate",
            rater_key: "anon-peer-2",
            competency_id: "c-1",
            period_question_id: "q-1",
            score: 4,
            rater_id: null,
          },
          {
            participant_id: USER_2,
            rater_type: "teammate",
            rater_key: "anon-peer-3",
            competency_id: "c-1",
            period_question_id: "q-1",
            score: 5,
            rater_id: null,
          },
        ],
      ),
    });

    const result = await loadCompetencyTrend({ competencyId: "c-1" }, deps);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.points[0].peer).toMatchObject({
        score: 4,
        status: "comparable",
      });
    }
  });

  it("ignores combined competency rows (raterType: null) so they do not mix into self series", () => {
    const points = buildCompetencyTrend({
      periods: [PERIODS[0]],
      competencyId: "c-1",
      results: [
        {
          periodId: P_LAST,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: "self",
          raterId: null,
          avgScore: 4.5,
          raterCount: 1,
          computedAt: "2026-12-06T09:00:00.000Z",
        },
        {
          periodId: P_LAST,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: null,
          raterId: null,
          avgScore: 2.5,
          raterCount: 5,
          computedAt: "2026-12-06T09:00:00.000Z",
        },
      ],
    });

    expect(points).toHaveLength(1);
    expect(points[0].self.score).toBe(4.5);
    expect(points[0].peer.score).toBeNull();
    expect(points[0].mentor.score).toBeNull();
    expect(points[0].programTeam.score).toBeNull();
  });

  it("keeps mentor and program team as separate series, each with its own delta", () => {
    const row = (
      periodId: string,
      raterType: "mentor" | "program_team",
      avgScore: number,
      raterId: string | null = null,
    ): BaselineComparisonResultRow => ({
      periodId,
      participantId: USER_1,
      competencyId: "c-1",
      raterType,
      raterId,
      avgScore,
      raterCount: 1,
      computedAt: "2026-12-06T09:00:00.000Z",
    });
    const points = buildCompetencyTrend({
      periods: PERIODS,
      competencyId: "c-1",
      results: [
        row(P_MID, "mentor", 3),
        row(P_LAST, "mentor", 4),
        // A row of one mentor is not added to the mentor series.
        row(P_LAST, "mentor", 1, USER_2),
        row(P_LAST, "program_team", 2),
      ],
    });

    expect(points[2].mentor).toMatchObject({ score: 4, status: "comparable", deltaFromPrevious: 1 });
    expect(points[2].programTeam).toMatchObject({ score: 2, status: "comparable", deltaFromPrevious: null });
    expect(points[1].programTeam.status).toBe("missing");
  });
});

describe("periodsWithParticipantResults (TV3 E3c)", () => {
  it("keeps only periods where the participant has a competency result, in order", () => {
    const periods = [{ id: "base" }, { id: "s1" }, { id: "other-team" }, { id: "s2" }];
    const rows = [
      { periodId: "s2", competencyId: "c1", raterType: "self" as const },
      { periodId: "s1", competencyId: "c1", raterType: "teammate" as const },
      // Envanter: yetkinliğe bağlı satır yok.
      { periodId: "base", competencyId: null, raterType: "self" as const },
      { periodId: "other-team", competencyId: "c1", raterType: null },
    ];
    expect(periodsWithParticipantResults(periods, rows).map((p) => p.id)).toEqual(["s1", "s2"]);
  });
});

describe("buildCompetencyTrend: two evaluations of one sprint (Efe, 21 Ara)", () => {
  it("keeps them as separate points and tells them apart by round", () => {
    const period = (id: string, startsAt: string, round: number): BaselineComparisonPeriodRow => ({
      id,
      title: "Sprint 3 · Marketplace",
      source: "system",
      status: "closed",
      resultStatus: "published",
      startsAt,
      endsAt: startsAt,
      publishedAt: startsAt,
      sprintId: 3,
      teamId: 10,
      round,
    });
    const points = buildCompetencyTrend({
      periods: [period(P_MID, "2026-11-01T09:00:00.000Z", 1), period(P_LAST, "2026-11-20T09:00:00.000Z", 2)],
      results: [],
      competencyId: "c-1",
    });
    expect(points.map((point) => [point.periodId, point.periodTitle])).toEqual([
      [P_MID, "Sprint 3 · Marketplace · 1. değerlendirme"],
      [P_LAST, "Sprint 3 · Marketplace · 2. değerlendirme"],
    ]);
  });
});
