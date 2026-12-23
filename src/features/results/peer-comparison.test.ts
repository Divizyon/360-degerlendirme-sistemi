import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  buildPeerComparison,
  loadPeerComparison,
  type LoadPeerComparisonDeps,
  type PeerComparisonPeriodRow,
  type PeerQuestionRow,
  type PeerResultRow,
} from "./peer-comparison";
import type { PeriodScoreRow } from "./period-scores";

const USER_1 = "11111111-1111-4111-8111-111111111111";
const USER_2 = "22222222-2222-4222-8222-222222222222";
const FORMS_PERIOD_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SYSTEM_PERIOD_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const DRAFT_SYSTEM_PERIOD_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const FORMS_PERIOD: PeerComparisonPeriodRow = {
  id: FORMS_PERIOD_ID,
  title: "Sprint 10 (Google Forms)",
  source: "peer_import",
  status: "draft",
  resultStatus: "pending",
  startsAt: "2026-10-01T09:00:00.000Z",
  endsAt: "2026-10-05T18:00:00.000Z",
  publishedAt: null,
};

const SYSTEM_PERIOD: PeerComparisonPeriodRow = {
  id: SYSTEM_PERIOD_ID,
  title: "Sprint 14",
  source: "system",
  status: "closed",
  resultStatus: "published",
  startsAt: "2026-12-01T09:00:00.000Z",
  endsAt: "2026-12-05T18:00:00.000Z",
  publishedAt: "2026-12-06T09:00:00.000Z",
};

describe("buildPeerComparison (US 2.3.2 AC2–AC5)", () => {
  it("computes deltas, warns on differing rater counts or question sets, and never treats missing as 0", () => {
    const results: PeerResultRow[] = [
      {
        periodId: FORMS_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 3.4,
        raterCount: 4,
        computedAt: "2026-10-06T09:00:00.000Z",
      },
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 4.1,
        raterCount: 5,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
      // c-2: missing in first period -> must NOT be treated as 0 (AC5)
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-2",
        raterId: null,
        avgScore: 3.8,
        raterCount: 4,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const questions: PeerQuestionRow[] = [
      {
        periodId: SYSTEM_PERIOD_ID,
        competencyId: "c-1",
        bankQuestionId: "q-1",
        body: "İletişimi açık mıdır?",
        raterTypes: ["teammate"],
      },
    ];

    const { rows, warnings } = buildPeerComparison({
      firstPeriod: FORMS_PERIOD,
      secondPeriod: SYSTEM_PERIOD,
      results,
      questions,
      competencies: [
        { id: "c-1", name: "İletişim" },
        { id: "c-2", name: "Liderlik" },
      ],
    });

    expect(warnings).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      competencyId: "c-1",
      comparable: true,
      delta: 0.7,
      raterCountDiffers: true,
      questionSetDiffers: true,
    });
    expect(rows[1]).toMatchObject({
      competencyId: "c-2",
      first: null,
      comparable: false,
      delta: null,
      incomparableReason: "missing",
    });
  });

  // AC4 (PO, 22 Aralık 2026): değerlendirici sayısı şartı yok, rol farkı da yok (viewerRole kaldırıldı).
  it("AC4: shows score and delta with 1-2 raters and still flags differing rater counts", () => {
    const results: PeerResultRow[] = [
      {
        periodId: FORMS_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 3.2,
        raterCount: 2,
        computedAt: "2026-10-06T09:00:00.000Z",
      },
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 4.0,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const { rows } = buildPeerComparison({
      firstPeriod: FORMS_PERIOD,
      secondPeriod: SYSTEM_PERIOD,
      results,
      questions: [],
      competencies: [{ id: "c-1", name: "İletişim" }],
    });
    expect(rows[0]).toMatchObject({
      comparable: true,
      delta: 0.8,
      isProgress: true,
      incomparableReason: null,
      raterCountDiffers: true,
    });
    expect(rows[0].first).toEqual({ score: 3.2, raterCount: 2, dateIso: "2026-10-06T09:00:00.000Z" });
    expect(rows[0].second).toEqual({ score: 4.0, raterCount: 1, dateIso: "2026-12-06T09:00:00.000Z" });
    expect(rows[0]).not.toHaveProperty("belowThreshold");
  });

  it("AC4: computes a negative/non-progress delta when both periods have fewer than 3 raters", () => {
    const results: PeerResultRow[] = [
      {
        periodId: FORMS_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 4.2,
        raterCount: 2,
        computedAt: "2026-10-06T09:00:00.000Z",
      },
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 3.9,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const { rows } = buildPeerComparison({
      firstPeriod: FORMS_PERIOD,
      secondPeriod: SYSTEM_PERIOD,
      results,
      questions: [],
      competencies: [{ id: "c-1", name: "İletişim" }],
    });
    expect(rows[0]).toMatchObject({
      comparable: true,
      delta: -0.3,
      isProgress: false,
      incomparableReason: null,
    });
  });

  it("AC5: leaves a period without a score empty (missing), not 0, and does not compare rater counts", () => {
    const results: PeerResultRow[] = [
      {
        periodId: FORMS_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: null,
        raterCount: 0,
        computedAt: "2026-10-06T09:00:00.000Z",
      },
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 4.0,
        raterCount: 1,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const { rows } = buildPeerComparison({
      firstPeriod: FORMS_PERIOD,
      secondPeriod: SYSTEM_PERIOD,
      results,
      questions: [],
      competencies: [{ id: "c-1", name: "İletişim" }],
    });
    expect(rows[0]).toMatchObject({
      comparable: false,
      delta: null,
      incomparableReason: "missing",
      raterCountDiffers: false,
    });
    expect(rows[0].first).toMatchObject({ score: null, raterCount: 0 });
  });

  it("still marks scale_mismatch as incomparable with few raters", () => {
    const results: PeerResultRow[] = [
      {
        periodId: FORMS_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 3.0,
        raterCount: 2,
        computedAt: "2026-10-06T09:00:00.000Z",
        scaleKey: "1-4",
      },
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 4.0,
        raterCount: 4,
        computedAt: "2026-12-06T09:00:00.000Z",
        scaleKey: "1-5",
      },
    ];

    const { rows } = buildPeerComparison({
      firstPeriod: FORMS_PERIOD,
      secondPeriod: SYSTEM_PERIOD,
      results,
      questions: [],
      competencies: [{ id: "c-1", name: "İletişim" }],
    });
    expect(rows[0]).toMatchObject({
      comparable: false,
      delta: null,
      incomparableReason: "scale_mismatch",
    });
  });
});

describe("loadPeerComparison (US 2.3.2 AC1, AC4 & program_ekibi authorization)", () => {
  function makeDeps(
    overrides: Partial<LoadPeerComparisonDeps> = {},
  ): LoadPeerComparisonDeps {
    return {
      authorize: vi.fn(async () => ({ ok: true as const, userId: USER_1, role: "program_ekibi" as const })),
      listParticipants: vi.fn(async () => [
        { id: USER_1, name: "Ada Yılmaz" },
        { id: USER_2, name: "Zeynep Ak" },
      ]),
      getParticipant: vi.fn(async (id) => ({
        id,
        name: id === USER_1 ? "Ada Yılmaz" : "Zeynep Ak",
      })),
      listPeriods: vi.fn(async () => [FORMS_PERIOD, SYSTEM_PERIOD]),
      listPeerResults: vi.fn<LoadPeerComparisonDeps["listPeerResults"]>(
        async (): Promise<PeerResultRow[]> => [],
      ),
      listPeriodScores: vi.fn<LoadPeerComparisonDeps["listPeriodScores"]>(
        async (): Promise<PeriodScoreRow[]> => [],
      ),
      listQuestionWeights: vi.fn<LoadPeerComparisonDeps["listQuestionWeights"]>(
        async () => new Map<string, number>(),
      ),
      listPeriodQuestions: vi.fn(async () => []),
      listCompetencies: vi.fn(async () => [{ id: "c-1", name: "İletişim" }]),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("blocks unauthorized users from accessing peer comparison before querying data", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });

    const result = await loadPeerComparison({ participantId: USER_2 }, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.listParticipants).not.toHaveBeenCalled();
    expect(deps.listPeriods).not.toHaveBeenCalled();
    expect(deps.listPeriodScores).not.toHaveBeenCalled();
    expect(deps.listPeerResults).not.toHaveBeenCalled();
  });

  it("includes draft peer_import via get_period_scores, excludes draft system periods, and counts raters by rater_key", async () => {
    const draftSystemPeriod: PeerComparisonPeriodRow = {
      id: DRAFT_SYSTEM_PERIOD_ID,
      title: "Taslak Sistem",
      source: "system",
      status: "draft",
      resultStatus: "pending",
      startsAt: "2026-12-10T09:00:00.000Z",
      endsAt: "2026-12-15T18:00:00.000Z",
      publishedAt: null,
    };

    const deps = makeDeps({
      listParticipants: vi.fn(async () => [
        { id: USER_2, name: "Zeynep Ak" },
        { id: USER_1, name: "Ada Yılmaz" },
      ]),
      listPeriods: vi.fn(async () => [
        FORMS_PERIOD,
        SYSTEM_PERIOD,
        draftSystemPeriod,
      ]),
      // 3 distinct rater_key values with rater_id null -> raterCount 3
      listPeriodScores: vi.fn<LoadPeerComparisonDeps["listPeriodScores"]>(
        async (): Promise<PeriodScoreRow[]> => [
          {
            participant_id: USER_1,
            rater_type: "teammate",
            rater_key: "anon-1",
            competency_id: "c-1",
            period_question_id: "q-1",
            score: 2,
            rater_id: null,
          },
          {
            participant_id: USER_1,
            rater_type: "teammate",
            rater_key: "anon-2",
            competency_id: "c-1",
            period_question_id: "q-1",
            score: 4,
            rater_id: null,
          },
          {
            participant_id: USER_1,
            rater_type: "teammate",
            rater_key: "anon-3",
            competency_id: "c-1",
            period_question_id: "q-2",
            score: 4,
            rater_id: null,
          },
        ],
      ),
      // q-1 weight 1 (avg 3), q-2 weight 3 (avg 4) => (3*1 + 4*3)/4 = 3.75
      listQuestionWeights: vi.fn<LoadPeerComparisonDeps["listQuestionWeights"]>(
        async () =>
          new Map([
            ["q-1", 1],
            ["q-2", 3],
          ]),
      ),
      listPeerResults: vi.fn<LoadPeerComparisonDeps["listPeerResults"]>(
        async (): Promise<PeerResultRow[]> => [
          {
            periodId: SYSTEM_PERIOD_ID,
            participantId: USER_1,
            competencyId: "c-1",
            raterId: null,
            avgScore: 4.25,
            raterCount: 4,
            computedAt: "2026-12-06T09:00:00.000Z",
          },
        ],
      ),
    });

    const result = await loadPeerComparison({}, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.selectedParticipant).toEqual({
        id: USER_1,
        name: "Ada Yılmaz",
      });
      expect(result.data.availablePeriods.map((p) => p.id)).toEqual([
        FORMS_PERIOD_ID,
        SYSTEM_PERIOD_ID,
      ]);
      expect(result.data.rows[0]).toMatchObject({
        competencyId: "c-1",
        comparable: true,
        delta: 0.5,
        isProgress: true,
        raterCountDiffers: true,
      });
      expect(result.data.rows[0].first).toMatchObject({
        score: 3.75,
        raterCount: 3,
      });
    }

    expect(deps.listPeriodScores).toHaveBeenCalledExactlyOnceWith(FORMS_PERIOD_ID);
    expect(deps.listQuestionWeights).toHaveBeenCalledExactlyOnceWith(
      FORMS_PERIOD_ID,
    );
    // Once to find the default periods, once for the chosen ones; never for the import or the draft.
    for (const call of vi.mocked(deps.listPeerResults).mock.calls) expect(call).toEqual([USER_1, [SYSTEM_PERIOD_ID]]);
  });

  it("opens on the latest two periods with a result; an empty choice says that others have one (Efe, 23 Ara)", async () => {
    const period = (n: number): PeerComparisonPeriodRow => ({
      ...SYSTEM_PERIOD,
      id: `00000000-0000-4000-8000-00000000000${n}`,
      startsAt: `2026-12-0${n}T09:00:00.000Z`,
      endsAt: `2026-12-0${n}T18:00:00.000Z`,
      // Published in the opposite order: it must not matter.
      publishedAt: `2026-12-2${9 - n}T19:00:00.000Z`,
    });
    const [p1, p2, p3, p4] = [1, 2, 3, 4].map(period);
    const withResult = new Set([p1.id, p3.id]);
    const deps = makeDeps({
      listPeriods: vi.fn(async () => [p1, p2, p3, p4]),
      listPeerResults: vi.fn<LoadPeerComparisonDeps["listPeerResults"]>(async (participantId, ids) =>
        ids
          .filter((id) => withResult.has(id))
          .map((periodId) => ({ periodId, participantId, competencyId: "c-1", raterId: null, avgScore: 3, raterCount: 4, computedAt: p1.endsAt })),
      ),
    });

    const byDefault = await loadPeerComparison({ participantId: USER_1 }, deps);
    expect(byDefault.ok && [byDefault.data.firstPeriod?.id, byDefault.data.secondPeriod?.id]).toEqual([p1.id, p3.id]);
    expect(byDefault.ok && byDefault.data.hasOtherResults).toBe(false);

    // Picked the other way round: the earlier one is still "Önceki", so the arrows show time.
    const reversed = await loadPeerComparison({ participantId: USER_1, firstPeriodId: p3.id, secondPeriodId: p1.id }, deps);
    expect(reversed.ok && [reversed.data.firstPeriod?.id, reversed.data.secondPeriod?.id]).toEqual([p1.id, p3.id]);

    const chosen = await loadPeerComparison({ participantId: USER_1, firstPeriodId: p2.id, secondPeriodId: p4.id }, deps);
    expect(chosen.ok && [chosen.data.firstPeriod?.id, chosen.data.secondPeriod?.id]).toEqual([p2.id, p4.id]);
    expect(chosen.ok && chosen.data.rows).toEqual([]);
    expect(chosen.ok && chosen.data.hasOtherResults).toBe(true);
  });

  it("AC4: counts 2 distinct rater_key values (multiple questions, rater_id null) as 2 raters and still shows score and delta", async () => {
    const deps = makeDeps({
      listPeriodScores: vi.fn<LoadPeerComparisonDeps["listPeriodScores"]>(
        async (): Promise<PeriodScoreRow[]> => [
          {
            participant_id: USER_1,
            rater_type: "teammate",
            rater_key: "anon-1",
            competency_id: "c-1",
            period_question_id: "q-1",
            score: 3,
            rater_id: null,
          },
          {
            participant_id: USER_1,
            rater_type: "teammate",
            rater_key: "anon-1",
            competency_id: "c-1",
            period_question_id: "q-2",
            score: 4,
            rater_id: null,
          },
          {
            participant_id: USER_1,
            rater_type: "teammate",
            rater_key: "anon-2",
            competency_id: "c-1",
            period_question_id: "q-1",
            score: 3,
            rater_id: null,
          },
        ],
      ),
      listQuestionWeights: vi.fn<LoadPeerComparisonDeps["listQuestionWeights"]>(
        async () =>
          new Map([
            ["q-1", 1],
            ["q-2", 1],
          ]),
      ),
      listPeerResults: vi.fn<LoadPeerComparisonDeps["listPeerResults"]>(
        async (): Promise<PeerResultRow[]> => [
          {
            periodId: SYSTEM_PERIOD_ID,
            participantId: USER_1,
            competencyId: "c-1",
            raterId: null,
            avgScore: 4.5,
            raterCount: 4,
            computedAt: "2026-12-06T09:00:00.000Z",
          },
        ],
      ),
    });

    const result = await loadPeerComparison({ participantId: USER_1 }, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.rows[0]).toMatchObject({
        competencyId: "c-1",
        comparable: true,
        delta: 1,
        isProgress: true,
        incomparableReason: null,
      });
      expect(result.data.rows[0].first).toEqual({
        score: 3.5,
        raterCount: 2,
        dateIso: expect.any(String),
      });
    }
  });
});
