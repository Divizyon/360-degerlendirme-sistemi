import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  buildBaselineComparison,
  computeResultsFromPeriodScores,
  loadBaselineComparison,
  type BaselineComparisonPeriodRow,
  type BaselineComparisonResultRow,
  type LoadBaselineComparisonDeps,
  weightedTrackAverage,
} from "./baseline-comparison";
import {
  computeScoreDelta,
  formatSignedDelta,
  INCOMPARABLE_LABEL,
} from "./comparison-shared";
import type { PeriodScoreRow } from "./period-scores";

const USER_1 = "11111111-1111-4111-8111-111111111111";
const USER_2 = "22222222-2222-4222-8222-222222222222";
const BASELINE_PERIOD_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CURRENT_PERIOD_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PEER_IMPORT_PERIOD_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DRAFT_SYSTEM_PERIOD_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const BASELINE_PERIOD: BaselineComparisonPeriodRow = {
  id: BASELINE_PERIOD_ID,
  title: "Başlangıç Envanteri",
  source: "baseline_inventory",
  status: "draft",
  resultStatus: "pending",
  startsAt: "2026-09-01T09:00:00.000Z",
  endsAt: "2026-09-05T18:00:00.000Z",
  publishedAt: null,
  createdAt: "2026-09-06T09:00:00.000Z",
  scaleKey: "1-5",
};

const CURRENT_PERIOD: BaselineComparisonPeriodRow = {
  id: CURRENT_PERIOD_ID,
  title: "Sprint 14",
  source: "system",
  status: "closed",
  resultStatus: "published",
  startsAt: "2026-12-01T09:00:00.000Z",
  endsAt: "2026-12-05T18:00:00.000Z",
  publishedAt: "2026-12-06T09:00:00.000Z",
  scaleKey: "1-5",
};

describe("computeScoreDelta & formatSignedDelta (US 2.3.1 AC2, AC3, AC5)", () => {
  it("computes delta on matching scale and marks >= 0.5 as progress", () => {
    expect(
      computeScoreDelta({
        baselineScore: 3.1,
        currentScore: 3.6,
        baselineScaleKey: "1-5",
        currentScaleKey: "1-5",
      }),
    ).toEqual({ comparable: true, delta: 0.5, isProgress: true });

    expect(
      computeScoreDelta({
        baselineScore: 3.1,
        currentScore: 3.59,
        baselineScaleKey: "1-5",
        currentScaleKey: "1-5",
      }),
    ).toEqual({ comparable: true, delta: 0.49, isProgress: false });

    expect(formatSignedDelta(0.5)).toBe("+0,50");
    expect(formatSignedDelta(-0.3)).toBe("−0,30");
    expect(formatSignedDelta(null)).toBe(INCOMPARABLE_LABEL);
  });

  it("returns incomparable on scale mismatch or missing value (never treats missing as 0)", () => {
    expect(
      computeScoreDelta({
        baselineScore: 3.0,
        currentScore: 4.0,
        baselineScaleKey: "1-4",
        currentScaleKey: "1-5",
      }),
    ).toEqual({
      comparable: false,
      delta: null,
      isProgress: false,
      reason: "scale_mismatch",
    });

    expect(
      computeScoreDelta({
        baselineScore: null,
        currentScore: 4.0,
        baselineScaleKey: "1-5",
        currentScaleKey: "1-5",
      }),
    ).toEqual({
      comparable: false,
      delta: null,
      isProgress: false,
      reason: "missing",
    });
  });
});

describe("buildBaselineComparison (US 2.3.1 AC1–AC5)", () => {
  it("separates self vs other sources, flags progress >= 0.5, and marks incomparable competencies", () => {
    const results: BaselineComparisonResultRow[] = [
      // c-1 (İletişim): self 3.0 -> 3.8 (+0.8, progress), teammate 3.2 -> 3.5 (+0.3, no progress)
      {
        periodId: BASELINE_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "self",
        raterId: null,
        avgScore: 3.0,
        raterCount: 1,
        computedAt: "2026-09-06T09:00:00.000Z",
      },
      {
        periodId: CURRENT_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "self",
        raterId: null,
        avgScore: 3.8,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
      {
        periodId: BASELINE_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 3.2,
        raterCount: 4,
        computedAt: "2026-09-06T09:00:00.000Z",
      },
      {
        periodId: CURRENT_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 3.5,
        raterCount: 4,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
      // c-2 (Liderlik): only in current (missing baseline -> Karşılaştırılamaz)
      {
        periodId: CURRENT_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-2",
        raterType: "self",
        raterId: null,
        avgScore: 4.1,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
      // c-3 (Takım Çalışması): different scale on baseline ("1-10" vs "1-5" -> Karşılaştırılamaz)
      {
        periodId: BASELINE_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-3",
        raterType: "self",
        raterId: null,
        avgScore: 7.5,
        raterCount: 1,
        computedAt: "2026-09-06T09:00:00.000Z",
        scaleKey: "1-10",
      },
      {
        periodId: CURRENT_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-3",
        raterType: "self",
        raterId: null,
        avgScore: 4.2,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
        scaleKey: "1-5",
      },
    ];

    const comparison = buildBaselineComparison({
      baselinePeriod: BASELINE_PERIOD,
      currentPeriod: CURRENT_PERIOD,
      results,
      competencies: [
        { id: "c-1", name: "İletişim" },
        { id: "c-2", name: "Liderlik" },
        { id: "c-3", name: "Takım Çalışması" },
      ],
    });

    expect(comparison.selfRows).toHaveLength(3);
    const selfByComp = Object.fromEntries(
      comparison.selfRows.map((row) => [row.competencyId, row]),
    );
    expect(selfByComp["c-1"]).toMatchObject({
      comparable: true,
      delta: 0.8,
      isProgress: true,
    });
    expect(selfByComp["c-1"].baseline?.sourceLabel).toContain("Başlangıç envanteri");
    expect(selfByComp["c-1"].current?.sourceLabel).toContain("360° Sistem");

    expect(selfByComp["c-2"]).toMatchObject({
      comparable: false,
      delta: null,
      incomparableReason: "missing",
    });
    expect(selfByComp["c-3"]).toMatchObject({
      comparable: false,
      delta: null,
      incomparableReason: "scale_mismatch",
    });

    expect(comparison.otherRows).toHaveLength(1);
    expect(comparison.otherRows[0]).toMatchObject({
      competencyId: "c-1",
      comparable: true,
      delta: 0.3,
      isProgress: false,
    });
  });

  it("weights the 'Diğerleri' track with the period's type weights (Efe, 21 Ara)", () => {
    const row = (raterType: "teammate" | "mentor" | "program_team", avgScore: number): BaselineComparisonResultRow => ({
      periodId: CURRENT_PERIOD_ID,
      participantId: USER_1,
      competencyId: "c-1",
      raterType,
      raterId: null,
      avgScore,
      raterCount: 4,
      computedAt: "2026-12-06T09:00:00.000Z",
    });
    const build = (typeWeights: Record<string, number> | undefined) =>
      buildBaselineComparison({
        baselinePeriod: null,
        currentPeriod: { ...CURRENT_PERIOD, typeWeights },
        results: [row("teammate", 3), row("mentor", 5), row("program_team", 1)],
        competencies: [{ id: "c-1", name: "İletişim" }],
      }).otherRows[0]?.current?.score;
    // Akran 30, Mentor 40: (3·30 + 5·40) / 70; program team has no weight, no share.
    expect(build({ self: 30, teammate: 30, mentor: 40 })).toBe(4.14);
    // No weights (e.g. an imported period): the plain average stays.
    expect(build(undefined)).toBe(3);
    expect(build({})).toBe(3);
  });

  it.each([
    [1, 2],
    [2, 1],
  ])(
    "shows teammate scores with %s and %s raters and their delta to every viewer alike",
    (baselineCount, currentCount) => {
      // PO, 22 Aralık 2026: değerlendirici sayısı şartı yok; rol farkı da kalmadı (viewerRole parametresi kaldırıldı).
      const results: BaselineComparisonResultRow[] = [
        {
          periodId: BASELINE_PERIOD_ID,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: "teammate",
          raterId: null,
          avgScore: 3.0,
          raterCount: baselineCount,
          computedAt: "2026-09-06T09:00:00.000Z",
        },
        {
          periodId: CURRENT_PERIOD_ID,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: "teammate",
          raterId: null,
          avgScore: 4.0,
          raterCount: currentCount,
          computedAt: "2026-12-06T09:00:00.000Z",
        },
      ];

      const comparison = buildBaselineComparison({
        baselinePeriod: BASELINE_PERIOD,
        currentPeriod: CURRENT_PERIOD,
        results,
        competencies: [{ id: "c-1", name: "İletişim" }],
      });
      expect(comparison.otherRows[0]).toMatchObject({
        comparable: true,
        delta: 1.0,
        isProgress: true,
        incomparableReason: null,
      });
      expect(comparison.otherRows[0].baseline).toMatchObject({ score: 3 });
      expect(comparison.otherRows[0].current).toMatchObject({ score: 4 });
    },
  );

  it("leaves a teammate side without a score empty (missing), never 0", () => {
    const results: BaselineComparisonResultRow[] = [
      {
        periodId: BASELINE_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: null,
        raterCount: 0,
        computedAt: "2026-09-06T09:00:00.000Z",
      },
      {
        periodId: CURRENT_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 4.0,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const comparison = buildBaselineComparison({
      baselinePeriod: BASELINE_PERIOD,
      currentPeriod: CURRENT_PERIOD,
      results,
      competencies: [{ id: "c-1", name: "İletişim" }],
    });
    expect(comparison.otherRows[0]).toMatchObject({
      baseline: null,
      comparable: false,
      delta: null,
      incomparableReason: "missing",
    });
    expect(comparison.otherRows[0].current).toMatchObject({ score: 4 });
  });
});

describe("computeResultsFromPeriodScores (US 2.1.2 / US 2.2.1 pipeline)", () => {
  it("computes weighted averages for baseline_inventory (self only) and peer_import (teammate, no threshold)", () => {
    const baselineRows = computeResultsFromPeriodScores({
      period: BASELINE_PERIOD,
      participantId: USER_1,
      questionWeights: new Map([
        ["q-1", 1],
        ["q-2", 3],
      ]),
      scoreRows: [
        // q-1 (weight 1): 2, q-2 (weight 3): 4 => (2*1 + 4*3) / 4 = 3.5
        {
          participant_id: USER_1,
          rater_type: "self",
          rater_key: "r-self",
          competency_id: "c-1",
          period_question_id: "q-1",
          score: 2,
        },
        {
          participant_id: USER_1,
          rater_type: "self",
          rater_key: "r-self",
          competency_id: "c-1",
          period_question_id: "q-2",
          score: 4,
        },
        // Non-self row in baseline_inventory is ignored (US 2.1.2 rule).
        {
          participant_id: USER_1,
          rater_type: "teammate",
          rater_key: "r-peer",
          competency_id: "c-1",
          period_question_id: "q-1",
          score: 5,
        },
        // Another participant's row is ignored.
        {
          participant_id: USER_2,
          rater_type: "self",
          rater_key: "r-other-user",
          competency_id: "c-1",
          period_question_id: "q-1",
          score: 1,
        },
      ],
    });

    expect(baselineRows).toEqual([
      {
        periodId: BASELINE_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "self",
        raterId: null,
        avgScore: 3.5,
        raterCount: 1,
        computedAt: "2026-09-05T18:00:00.000Z",
        scaleKey: "1-5",
      },
    ]);

    const peerPeriod: BaselineComparisonPeriodRow = {
      id: PEER_IMPORT_PERIOD_ID,
      title: "Akran Aktarımı",
      source: "peer_import",
      status: "draft",
      resultStatus: "pending",
      startsAt: "2026-11-01T09:00:00.000Z",
      endsAt: "2026-11-05T18:00:00.000Z",
      publishedAt: null,
      scaleKey: "1-5",
    };

    const peerRows = computeResultsFromPeriodScores({
      period: peerPeriod,
      participantId: USER_1,
      questionWeights: new Map([["q-p1", 1]]),
      scoreRows: [
        {
          participant_id: USER_1,
          rater_type: "teammate",
          rater_key: "peer-1",
          competency_id: "c-1",
          period_question_id: "q-p1",
          score: 4,
        },
        {
          participant_id: USER_1,
          rater_type: "teammate",
          rater_key: "peer-2",
          competency_id: "c-1",
          period_question_id: "q-p1",
          score: 5,
        },
      ],
    });

    expect(peerRows).toEqual([
      {
        periodId: PEER_IMPORT_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 4.5,
        raterCount: 2,
        computedAt: "2026-11-05T18:00:00.000Z",
        scaleKey: "1-5",
      },
    ]);
  });
});

describe("loadBaselineComparison authorization & data sources", () => {
  function makeDeps(
    overrides: Partial<LoadBaselineComparisonDeps> = {},
  ): LoadBaselineComparisonDeps {
    return {
      authorize: vi.fn(async () => ({ ok: true as const, userId: USER_1, role: "program_ekibi" as const })),
      listParticipants: vi.fn(async () => [
        { id: USER_1, name: "Ada Yılmaz" },
        { id: USER_2, name: "Deniz Kaya" },
      ]),
      getParticipant: vi.fn(async (id) => ({
        id,
        name: id === USER_1 ? "Ada Yılmaz" : "Deniz Kaya",
      })),
      listPeriods: vi.fn(async () => [BASELINE_PERIOD, CURRENT_PERIOD]),
      listParticipantResults: vi.fn(async () => []),
      listPeriodScores: vi.fn(async () => []),
      listQuestionWeights: vi.fn(async () => new Map<string, number>()),
      listCompetencies: vi.fn(async () => [{ id: "c-1", name: "İletişim" }]),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("blocks unauthorized users from accessing comparison before reading data", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });

    const result = await loadBaselineComparison({}, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.listParticipants).not.toHaveBeenCalled();
    expect(deps.listPeriods).not.toHaveBeenCalled();
    expect(deps.listPeriodScores).not.toHaveBeenCalled();
    expect(deps.listParticipantResults).not.toHaveBeenCalled();
  });

  it("reads draft baseline_inventory via get_period_scores, system via participant_results, and filters draft system periods", async () => {
    const draftSystemPeriod: BaselineComparisonPeriodRow = {
      id: DRAFT_SYSTEM_PERIOD_ID,
      title: "Taslak Sistem Dönemi",
      source: "system",
      status: "draft",
      resultStatus: "pending",
      startsAt: "2026-12-10T09:00:00.000Z",
      endsAt: "2026-12-15T18:00:00.000Z",
      publishedAt: null,
    };

    const deps = makeDeps({
      listPeriods: vi.fn(async () => [
        BASELINE_PERIOD,
        CURRENT_PERIOD,
        draftSystemPeriod,
      ]),
      listPeriodScores: vi.fn<LoadBaselineComparisonDeps["listPeriodScores"]>(
        async (): Promise<PeriodScoreRow[]> => [
          {
            participant_id: USER_2,
            rater_type: "self",
            rater_key: "self-u2",
            competency_id: "c-1",
            period_question_id: "q-b1",
            score: 3,
          },
        ],
      ),
      listQuestionWeights: vi.fn(async () => new Map([["q-b1", 1]])),
      listParticipantResults: vi.fn<
        LoadBaselineComparisonDeps["listParticipantResults"]
      >(async (): Promise<BaselineComparisonResultRow[]> => [
        {
          periodId: CURRENT_PERIOD_ID,
          participantId: USER_2,
          competencyId: "c-1",
          raterType: "self",
          raterId: null,
          avgScore: 3.7,
          raterCount: 1,
          computedAt: "2026-12-06T09:00:00.000Z",
        },
        {
          periodId: CURRENT_PERIOD_ID,
          participantId: USER_2,
          competencyId: "c-1",
          raterType: "teammate",
          raterId: null,
          avgScore: 4.1,
          raterCount: 4,
          computedAt: "2026-12-06T09:00:00.000Z",
        },
      ]),
    });

    const result = await loadBaselineComparison({ participantId: USER_2 }, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.canSelectParticipant).toBe(true);
      expect(result.data.selectedParticipant.id).toBe(USER_2);
      expect(result.data.baselinePeriod?.id).toBe(BASELINE_PERIOD_ID);
      expect(result.data.availableCurrentPeriods.map((p) => p.id)).toEqual([
        CURRENT_PERIOD_ID,
      ]);
      expect(result.data.selfRows).toHaveLength(1);
      expect(result.data.selfRows[0]).toMatchObject({
        competencyId: "c-1",
        track: "self",
        comparable: true,
        delta: 0.7,
        isProgress: true,
      });
      // AC4: teammate score stays in otherRows without mixing with baseline self score.
      expect(result.data.otherRows).toHaveLength(1);
      expect(result.data.otherRows[0]).toMatchObject({
        competencyId: "c-1",
        track: "other",
        baseline: null,
        comparable: false,
        incomparableReason: "missing",
      });
    }

    expect(deps.listPeriodScores).toHaveBeenCalledTimes(1);
    expect(deps.listPeriodScores).toHaveBeenCalledWith(BASELINE_PERIOD_ID);
    expect(deps.listQuestionWeights).toHaveBeenCalledWith(BASELINE_PERIOD_ID);
    expect(deps.listParticipantResults).toHaveBeenCalledWith(USER_2, [
      CURRENT_PERIOD_ID,
    ]);
  });

  it("reads draft peer_import via get_period_scores, defaults to first sorted participant, and keeps AC4 tracks separate", async () => {
    const peerImportPeriod: BaselineComparisonPeriodRow = {
      id: PEER_IMPORT_PERIOD_ID,
      title: "Akran Aktarımı 1",
      source: "peer_import",
      status: "draft",
      resultStatus: "pending",
      startsAt: "2026-12-07T09:00:00.000Z",
      endsAt: "2026-12-08T18:00:00.000Z",
      publishedAt: null,
    };

    const deps = makeDeps({
      listParticipants: vi.fn(async () => [
        { id: USER_2, name: "Zeynep Ak" },
        { id: USER_1, name: "Ada Yılmaz" },
      ]),
      listPeriods: vi.fn(async () => [BASELINE_PERIOD, peerImportPeriod]),
      listPeriodScores: vi.fn<LoadBaselineComparisonDeps["listPeriodScores"]>(
        async (periodId): Promise<PeriodScoreRow[]> => {
          if (periodId === BASELINE_PERIOD_ID) {
            return [
              {
                participant_id: USER_1,
                rater_type: "self",
                rater_key: "self-u1",
                competency_id: "c-1",
                period_question_id: "q-b1",
                score: 3,
              },
            ];
          }
          return [
            {
              participant_id: USER_1,
              rater_type: "teammate",
              rater_key: "peer-1",
              competency_id: "c-1",
              period_question_id: "q-p1",
              score: 4,
            },
            {
              participant_id: USER_1,
              rater_type: "teammate",
              rater_key: "peer-2",
              competency_id: "c-1",
              period_question_id: "q-p1",
              score: 5,
            },
            {
              participant_id: USER_1,
              rater_type: "teammate",
              rater_key: "peer-3",
              competency_id: "c-1",
              period_question_id: "q-p1",
              score: 3,
            },
          ];
        },
      ),
      listQuestionWeights: vi.fn(async () => new Map([["q-b1", 1], ["q-p1", 1]])),
    });

    const result = await loadBaselineComparison({}, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.selectedParticipant).toEqual({
        id: USER_1,
        name: "Ada Yılmaz",
      });
      expect(result.data.selectedCurrentPeriod?.id).toBe(PEER_IMPORT_PERIOD_ID);
      expect(result.data.selfRows).toHaveLength(1);
      expect(result.data.selfRows[0]).toMatchObject({
        track: "self",
        baseline: { score: 3 },
        current: null,
        comparable: false,
      });
      expect(result.data.otherRows).toHaveLength(1);
      expect(result.data.otherRows[0]).toMatchObject({
        track: "other",
        baseline: null,
        current: { score: 4 },
        comparable: false,
      });
    }

    expect(deps.listParticipantResults).not.toHaveBeenCalled();
    expect(deps.listPeriodScores).toHaveBeenCalledWith(BASELINE_PERIOD_ID);
    expect(deps.listPeriodScores).toHaveBeenCalledWith(PEER_IMPORT_PERIOD_ID);
  });

  it("ignores combined competency rows (raterType: null) so they do not mix into self track", () => {
    const { selfRows, otherRows } = buildBaselineComparison({
      baselinePeriod: BASELINE_PERIOD,
      currentPeriod: CURRENT_PERIOD,
      competencies: [{ id: "c-1", name: "İletişim" }],
      results: [
        {
          periodId: BASELINE_PERIOD_ID,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: "self",
          raterId: null,
          avgScore: 3.0,
          raterCount: 1,
          computedAt: "2026-09-06T09:00:00.000Z",
        },
        {
          periodId: CURRENT_PERIOD_ID,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: "self",
          raterId: null,
          avgScore: 4.0,
          raterCount: 1,
          computedAt: "2026-12-06T09:00:00.000Z",
        },
        {
          periodId: CURRENT_PERIOD_ID,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: null,
          raterId: null,
          avgScore: 2.0,
          raterCount: 5,
          computedAt: "2026-12-06T09:00:00.000Z",
        },
      ],
    });

    expect(selfRows).toHaveLength(1);
    expect(selfRows[0].current?.score).toBe(4.0);
    expect(selfRows[0].delta).toBe(1.0);
    expect(otherRows).toHaveLength(0);
  });
});

describe("weightedTrackAverage", () => {
  it("renormalises the weights over the given scores; no weight → plain average", () => {
    expect(weightedTrackAverage([4, 2], [40, 40])).toBe(3);
    expect(weightedTrackAverage([4, 2, 1], [30, 10, 0])).toBeCloseTo(3.5);
    expect(weightedTrackAverage([4, 2], [0, 0])).toBe(3);
  });
});
