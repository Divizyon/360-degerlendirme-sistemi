import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  buildBaselineComparison,
  loadBaselineComparison,
  type BaselineComparisonPeriodRow,
  type BaselineComparisonResultRow,
  type LoadBaselineComparisonDeps,
} from "./baseline-comparison";
import {
  computeScoreDelta,
  formatSignedDelta,
  INCOMPARABLE_LABEL,
} from "./comparison-shared";

const USER_1 = "11111111-1111-4111-8111-111111111111";
const USER_2 = "22222222-2222-4222-8222-222222222222";
const BASELINE_PERIOD_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CURRENT_PERIOD_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const BASELINE_PERIOD: BaselineComparisonPeriodRow = {
  id: BASELINE_PERIOD_ID,
  title: "Başlangıç Envanteri",
  source: "baseline_inventory",
  status: "closed",
  resultStatus: "published",
  startsAt: "2026-09-01T09:00:00.000Z",
  endsAt: "2026-09-05T18:00:00.000Z",
  publishedAt: "2026-09-06T09:00:00.000Z",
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
      viewerRole: "katilimci",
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

  it("hides threshold-hidden teammate scores from participants but reveals them to program_ekibi", () => {
    const results: BaselineComparisonResultRow[] = [
      {
        periodId: BASELINE_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 3.0,
        raterCount: 4,
        hiddenByThreshold: false,
        computedAt: "2026-09-06T09:00:00.000Z",
      },
      {
        periodId: CURRENT_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "teammate",
        raterId: null,
        avgScore: 4.0,
        raterCount: 2,
        hiddenByThreshold: true,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const forParticipant = buildBaselineComparison({
      baselinePeriod: BASELINE_PERIOD,
      currentPeriod: CURRENT_PERIOD,
      results,
      competencies: [{ id: "c-1", name: "İletişim" }],
      viewerRole: "katilimci",
    });
    expect(forParticipant.otherRows[0]).toMatchObject({
      comparable: false,
      delta: null,
      incomparableReason: "hidden",
    });

    const forProgramTeam = buildBaselineComparison({
      baselinePeriod: BASELINE_PERIOD,
      currentPeriod: CURRENT_PERIOD,
      results,
      competencies: [{ id: "c-1", name: "İletişim" }],
      viewerRole: "program_ekibi",
    });
    expect(forProgramTeam.otherRows[0]).toMatchObject({
      comparable: true,
      delta: 1.0,
      isProgress: true,
    });
  });
});

describe("loadBaselineComparison authorization", () => {
  function makeDeps(
    overrides: Partial<LoadBaselineComparisonDeps> = {},
  ): LoadBaselineComparisonDeps {
    return {
      getCurrentUser: vi.fn(async () => ({
        status: "ok" as const,
        user: { id: USER_1, role: "katilimci" as const },
      })),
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
      listCompetencies: vi.fn(async () => []),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("blocks a participant from viewing another participant's comparison", async () => {
    const deps = makeDeps();

    const result = await loadBaselineComparison({ participantId: USER_2 }, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.listParticipantResults).not.toHaveBeenCalled();
  });

  it("allows program_ekibi to inspect any participant", async () => {
    const deps = makeDeps({
      getCurrentUser: vi.fn(async () => ({
        status: "ok" as const,
        user: { id: USER_1, role: "program_ekibi" as const },
      })),
    });

    const result = await loadBaselineComparison({ participantId: USER_2 }, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.canSelectParticipant).toBe(true);
      expect(result.data.selectedParticipant.id).toBe(USER_2);
    }
  });
});
