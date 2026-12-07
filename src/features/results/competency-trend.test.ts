import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import type {
  BaselineComparisonPeriodRow,
  BaselineComparisonResultRow,
} from "./baseline-comparison";
import {
  buildCompetencyTrend,
  loadCompetencyTrend,
  type LoadCompetencyTrendDeps,
} from "./competency-trend";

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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const points = buildCompetencyTrend({
      periods: PERIODS,
      results,
      competencyId: "c-1",
      viewerRole: "katilimci",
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

  it("AC4: marks scale-mismatched and threshold-hidden periods with score: null to break the chart line", () => {
    const results: BaselineComparisonResultRow[] = [
      {
        periodId: P_BASE,
        participantId: USER_1,
        competencyId: "c-1",
        raterType: "self",
        raterId: null,
        avgScore: 8.0,
        raterCount: 1,
        hiddenByThreshold: false,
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
        hiddenByThreshold: true,
        computedAt: "2026-10-21T09:00:00.000Z",
      },
    ];

    const forParticipant = buildCompetencyTrend({
      periods: PERIODS,
      results,
      competencyId: "c-1",
      viewerRole: "katilimci",
    });

    expect(forParticipant[0].self).toMatchObject({
      score: null,
      status: "scale_mismatch",
    });
    expect(forParticipant[1].peer).toMatchObject({
      score: null,
      status: "hidden",
    });

    const forProgramTeam = buildCompetencyTrend({
      periods: PERIODS,
      results,
      competencyId: "c-1",
      viewerRole: "program_ekibi",
    });
    expect(forProgramTeam[1].peer).toMatchObject({
      score: 3.5,
      status: "comparable",
    });
  });
});

describe("loadCompetencyTrend (US 2.3.4 AC2 & authorization)", () => {
  function makeDeps(
    overrides: Partial<LoadCompetencyTrendDeps> = {},
  ): LoadCompetencyTrendDeps {
    return {
      getCurrentUser: vi.fn(async () => ({
        status: "ok" as const,
        user: { id: USER_1, role: "katilimci" as const },
      })),
      listParticipants: vi.fn(async () => [{ id: USER_1, name: "Ada Yılmaz" }]),
      getParticipant: vi.fn(async (id) => ({ id, name: "Ada Yılmaz" })),
      listPeriods: vi.fn(async () => PERIODS),
      listParticipantResults: vi.fn(async () => [
        {
          periodId: P_BASE,
          participantId: USER_1,
          competencyId: "c-1",
          raterType: "self" as const,
          raterId: null,
          avgScore: 3.2,
          raterCount: 1,
          hiddenByThreshold: false,
          computedAt: "2026-09-06T09:00:00.000Z",
        },
        {
          periodId: P_BASE,
          participantId: USER_1,
          competencyId: "c-2",
          raterType: "self" as const,
          raterId: null,
          avgScore: 4.0,
          raterCount: 1,
          hiddenByThreshold: false,
          computedAt: "2026-09-06T09:00:00.000Z",
        },
      ]),
      listCompetencies: vi.fn(async () => [
        { id: "c-1", name: "İletişim" },
        { id: "c-2", name: "Liderlik" },
      ]),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("allows selecting a specific competency (AC2)", async () => {
    const result = await loadCompetencyTrend({ competencyId: "c-2" }, makeDeps());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.selectedCompetency).toEqual({
        id: "c-2",
        name: "Liderlik",
      });
      expect(result.data.points[0].self.score).toBe(4.0);
    }
  });

  it("blocks participants from inspecting another participant's trend", async () => {
    const deps = makeDeps();
    const result = await loadCompetencyTrend({ participantId: USER_2 }, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.listParticipantResults).not.toHaveBeenCalled();
  });
});
