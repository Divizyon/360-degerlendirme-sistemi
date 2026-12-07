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

const USER_1 = "11111111-1111-4111-8111-111111111111";
const USER_2 = "22222222-2222-4222-8222-222222222222";
const FORMS_PERIOD_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SYSTEM_PERIOD_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const FORMS_PERIOD: PeerComparisonPeriodRow = {
  id: FORMS_PERIOD_ID,
  title: "Sprint 10 (Google Forms)",
  source: "peer_import",
  status: "closed",
  resultStatus: "published",
  startsAt: "2026-10-01T09:00:00.000Z",
  endsAt: "2026-10-05T18:00:00.000Z",
  publishedAt: "2026-10-06T09:00:00.000Z",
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
        hiddenByThreshold: false,
        computedAt: "2026-10-06T09:00:00.000Z",
      },
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 4.1,
        raterCount: 5,
        hiddenByThreshold: false,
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
        hiddenByThreshold: false,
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
      viewerRole: "katilimci",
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

  it("AC4: hides delta & score from participant when < 3 raters (hidden_by_threshold), but reveals to program_ekibi", () => {
    const results: PeerResultRow[] = [
      {
        periodId: FORMS_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 3.2,
        raterCount: 2,
        hiddenByThreshold: true,
        computedAt: "2026-10-06T09:00:00.000Z",
      },
      {
        periodId: SYSTEM_PERIOD_ID,
        participantId: USER_1,
        competencyId: "c-1",
        raterId: null,
        avgScore: 4.0,
        raterCount: 4,
        hiddenByThreshold: false,
        computedAt: "2026-12-06T09:00:00.000Z",
      },
    ];

    const forParticipant = buildPeerComparison({
      firstPeriod: FORMS_PERIOD,
      secondPeriod: SYSTEM_PERIOD,
      results,
      questions: [],
      competencies: [{ id: "c-1", name: "İletişim" }],
      viewerRole: "katilimci",
    });
    expect(forParticipant.rows[0]).toMatchObject({
      comparable: false,
      delta: null,
      incomparableReason: "hidden",
    });
    expect(forParticipant.rows[0].first).toMatchObject({
      score: null,
      hidden: true,
    });

    const forProgramTeam = buildPeerComparison({
      firstPeriod: FORMS_PERIOD,
      secondPeriod: SYSTEM_PERIOD,
      results,
      questions: [],
      competencies: [{ id: "c-1", name: "İletişim" }],
      viewerRole: "program_ekibi",
    });
    expect(forProgramTeam.rows[0]).toMatchObject({
      comparable: true,
      delta: 0.8,
      raterCountDiffers: true,
    });
    expect(forProgramTeam.rows[0].first).toMatchObject({
      score: 3.2,
      hidden: false,
      belowThresholdForParticipant: true,
    });
  });
});

describe("loadPeerComparison (US 2.3.2 AC1 & authorization)", () => {
  function makeDeps(
    overrides: Partial<LoadPeerComparisonDeps> = {},
  ): LoadPeerComparisonDeps {
    return {
      getCurrentUser: vi.fn(async () => ({
        status: "ok" as const,
        user: { id: USER_1, role: "katilimci" as const },
      })),
      listParticipants: vi.fn(async () => [{ id: USER_1, name: "Ada Yılmaz" }]),
      getParticipant: vi.fn(async (id) => ({ id, name: "Ada Yılmaz" })),
      listPeriods: vi.fn(async () => [FORMS_PERIOD, SYSTEM_PERIOD]),
      listPeerResults: vi.fn(async () => []),
      listPeriodQuestions: vi.fn(async () => []),
      listCompetencies: vi.fn(async () => []),
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("includes imported Google Forms (peer_import) periods in selectable list (AC1)", async () => {
    const result = await loadPeerComparison({}, makeDeps());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.availablePeriods.map((p) => p.source)).toEqual([
        "peer_import",
        "system",
      ]);
      expect(result.data.firstPeriod?.id).toBe(FORMS_PERIOD_ID);
      expect(result.data.secondPeriod?.id).toBe(SYSTEM_PERIOD_ID);
    }
  });

  it("blocks participants from reading another participant's peer comparison", async () => {
    const deps = makeDeps();

    const result = await loadPeerComparison({ participantId: USER_2 }, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.listPeerResults).not.toHaveBeenCalled();
  });
});
