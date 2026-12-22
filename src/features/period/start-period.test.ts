import { describe, expect, it, vi, type Mock } from "vitest";

import {
  START_PROBLEM_MESSAGES,
  type ReadinessQuestion,
} from "@/features/question-order/start-readiness";
import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  findStartBlockers,
  RAISE_EXCEPTION,
  START_PERIOD_MESSAGES,
  startPeriod,
  type StartPeriodDeps,
} from "./start-period";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const SEED_PERIOD_ID = "11111111-1111-1111-1111-111111111111";
const RATER_A = "00000000-0000-4000-8000-000000000201";
const RATER_B = "00000000-0000-4000-8000-000000000202";
const RATER_C = "00000000-0000-4000-8000-000000000203";

function makeReadyQuestions(): ReadinessQuestion[] {
  return [
    {
      id: "q1",
      position: 1,
      questionType: "multiple_choice",
      relations: ["self", "teammate"],
      options: [
        { id: "o1", nextQuestionId: "q3", endsForm: false, score: 5 },
        { id: "o2", nextQuestionId: null, endsForm: false, score: 1 },
      ],
    },
    {
      id: "q2",
      position: 2,
      questionType: "scale",
      relations: ["self", "teammate"],
      options: [1, 2, 3, 4, 5].map((score) => ({
        id: `s${score}`,
        nextQuestionId: null,
        endsForm: false,
        score,
      })),
    },
    {
      id: "q3",
      position: 3,
      questionType: "open_ended",
      relations: ["self", "teammate"],
      options: [],
    },
  ];
}

type Deps = Required<StartPeriodDeps>;
type FakeDeps = { [K in keyof Deps]: Mock<Deps[K]> };

function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    authorize: vi.fn<Deps["authorize"]>(async () => ({
      ok: true,
      userId: "user-1",
    })),
    getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({
      id: PERIOD_ID,
      source: "system",
      status: "draft",
    })),
    listQuestions: vi.fn<Deps["listQuestions"]>(async () =>
      makeReadyQuestions(),
    ),
    countActiveAssignments: vi.fn<Deps["countActiveAssignments"]>(async () => 3),
    activateDraftPeriod: vi.fn<Deps["activateDraftPeriod"]>(async (id) => ({
      id,
    })),
    listActiveRaterIds: vi.fn<Deps["listActiveRaterIds"]>(async () => [
      RATER_A,
      RATER_B,
      RATER_A,
    ]),
    listWaitingRaterIds: vi.fn<Deps["listWaitingRaterIds"]>(async () => []),
    listNotifiedUserIds: vi.fn<Deps["listNotifiedUserIds"]>(async () => []),
    insertPeriodStartedNotifications: vi.fn<
      Deps["insertPeriodStartedNotifications"]
    >(async () => undefined),
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

function denied(message: string) {
  return vi.fn<Deps["authorize"]>(async () => ({ ok: false, message }));
}

describe("findStartBlockers", () => {
  it("returns empty list when period is draft, questions are valid, and assignments exist", () => {
    expect(
      findStartBlockers({
        status: "draft",
        questions: makeReadyQuestions(),
        activeAssignmentCount: 1,
      }),
    ).toEqual([]);
  });

  it.each(["active", "closed"] as const)(
    "returns not_draft when period status is %s (AC1)",
    (status) => {
      expect(
        findStartBlockers({
          status,
          questions: makeReadyQuestions(),
          activeAssignmentCount: 5,
        }),
      ).toEqual([{ kind: "not_draft", message: START_PERIOD_MESSAGES.notDraft }]);
    },
  );

  it("returns no_assignments when activeAssignmentCount is 0 (AC2)", () => {
    expect(
      findStartBlockers({
        status: "draft",
        questions: makeReadyQuestions(),
        activeAssignmentCount: 0,
      }),
    ).toEqual([
      {
        kind: "no_assignments",
        message: "Dönemde hiç atama yok. Atama yapmadan dönem başlatılamaz.",
      },
    ]);
  });

  it("collects both question problems and missing assignments on a draft period (AC2)", () => {
    expect(
      findStartBlockers({
        status: "draft",
        questions: [],
        activeAssignmentCount: 0,
      }),
    ).toEqual([
      { kind: "no_questions", message: START_PROBLEM_MESSAGES.no_questions },
      { kind: "no_assignments", message: START_PERIOD_MESSAGES.noAssignments },
    ]);
  });

  it("includes missing_scores, missing_type, and invalid_routes from findStartProblems", () => {
    const questions = makeReadyQuestions();
    questions[0] = {
      ...questions[0],
      options: [{ id: "o1", nextQuestionId: "q3", endsForm: false, score: null }],
    };
    questions[1] = { ...questions[1], questionType: "true_false" };
    questions[2] = { ...questions[2], position: 0 };

    expect(
      findStartBlockers({
        status: "draft",
        questions,
        activeAssignmentCount: 2,
      }).map((blocker) => blocker.kind),
    ).toEqual(["missing_type", "missing_scores", "invalid_routes"]);
  });
});

describe("startPeriod", () => {
  it.each([
    AUTH_MESSAGES.notSignedIn,
    AUTH_MESSAGES.noRole,
    AUTH_MESSAGES.forbidden,
  ])(
    "returns authorization denial (%s) before validating id or touching database",
    async (message) => {
      const deps = fakeDeps({ authorize: denied(message) });

      const result = await startPeriod("not-a-uuid", deps);

      expect(result).toEqual({ ok: false, message });
      expect(deps.getPeriod).not.toHaveBeenCalled();
      expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
      expect(deps.logError).not.toHaveBeenCalled();
    },
  );

  it.each([["not-a-uuid"], [""], [42], [null], [undefined]])(
    "returns notFound for non-guid periodId (%s) without querying database",
    async (badId) => {
      const deps = fakeDeps();

      const result = await startPeriod(badId, deps);

      expect(result).toEqual({
        ok: false,
        message: START_PERIOD_MESSAGES.notFound,
      });
      expect(deps.getPeriod).not.toHaveBeenCalled();
      expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
    },
  );

  it("never starts an import period (US 2.2.1)", async () => {
    const deps = fakeDeps({
      getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({
        id: PERIOD_ID,
        source: "peer_import",
        status: "draft",
      })),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: START_PERIOD_MESSAGES.importPeriod });
    expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
  });

  it("shows only the import blocker for an import period (US 2.2.1)", () => {
    expect(
      findStartBlockers({ source: "peer_import", status: "draft", questions: [], activeAssignmentCount: 3 }),
    ).toEqual([{ kind: "import_period", message: START_PERIOD_MESSAGES.importPeriod }]);
  });

  describe("inventory period (CU-z8r3fece71)", () => {
    const unscored: ReadinessQuestion[] = [
      {
        id: "q1",
        position: 1,
        questionType: "multiple_choice",
        relations: ["self"],
        options: [{ id: "o1", nextQuestionId: null, endsForm: false, score: null }],
      },
    ];
    const base = { source: "baseline_inventory", status: "draft", questions: unscored, activeAssignmentCount: 2 } as const;

    it("accepts options without a score", () => {
      expect(findStartBlockers(base)).toEqual([]);
      expect(findStartBlockers({ ...base, source: "system" })).not.toEqual([]);
    });

    it("needs questions and imported answers", () => {
      expect(findStartBlockers({ ...base, questions: [], activeAssignmentCount: 0 })).toEqual([
        expect.objectContaining({ kind: "no_questions" }),
        { kind: "no_assignments", message: START_PERIOD_MESSAGES.noInventoryAnswers },
      ]);
    });

    it("notifies nobody when every answer came from a file", async () => {
      const deps = fakeDeps({
        getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({
          id: PERIOD_ID,
          source: "baseline_inventory",
          status: "draft",
        })),
      });

      expect(await startPeriod(PERIOD_ID, deps)).toEqual({ ok: true, data: { notified: 0, notifyFailed: false } });
      expect(deps.activateDraftPeriod).toHaveBeenCalledWith(PERIOD_ID);
      expect(deps.insertPeriodStartedNotifications).not.toHaveBeenCalled();
    });

    it("notifies the people who still have the form to fill in", async () => {
      const deps = fakeDeps({
        getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({ id: PERIOD_ID, source: "end_inventory", status: "draft" })),
        listWaitingRaterIds: vi.fn<Deps["listWaitingRaterIds"]>(async () => [RATER_C]),
      });

      expect(await startPeriod(PERIOD_ID, deps)).toEqual({ ok: true, data: { notified: 1, notifyFailed: false } });
      expect(deps.insertPeriodStartedNotifications).toHaveBeenCalledWith(PERIOD_ID, [RATER_C]);
    });
  });

  it("returns notFound when the period does not exist", async () => {
    const deps = fakeDeps({
      getPeriod: vi.fn<Deps["getPeriod"]>(async () => null),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: START_PERIOD_MESSAGES.notFound,
    });
    expect(deps.listQuestions).not.toHaveBeenCalled();
    expect(deps.countActiveAssignments).not.toHaveBeenCalled();
    expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
  });

  it.each(["active", "closed"] as const)(
    "refuses to start a %s period without running readiness queries or update (AC1)",
    async (status) => {
      const deps = fakeDeps({
        getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({
          id: PERIOD_ID,
          source: "system",
          status,
        })),
      });

      const result = await startPeriod(PERIOD_ID, deps);

      expect(result).toEqual({
        ok: false,
        message: START_PERIOD_MESSAGES.notDraft,
      });
      expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
      expect(deps.insertPeriodStartedNotifications).not.toHaveBeenCalled();
    },
  );

  it("refuses to start when questions are missing and returns the Turkish reason (AC2)", async () => {
    const deps = fakeDeps({
      listQuestions: vi.fn<Deps["listQuestions"]>(async () => []),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: START_PROBLEM_MESSAGES.no_questions,
    });
    expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
  });

  it("refuses to start when activeAssignmentCount is 0 and returns the Turkish reason (AC2)", async () => {
    const deps = fakeDeps({
      countActiveAssignments: vi.fn<Deps["countActiveAssignments"]>(async () => 0),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: START_PERIOD_MESSAGES.noAssignments,
    });
    expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
  });

  it("joins multiple blocker messages when both questions and assignments block the start", async () => {
    const deps = fakeDeps({
      listQuestions: vi.fn<Deps["listQuestions"]>(async () => []),
      countActiveAssignments: vi.fn<Deps["countActiveAssignments"]>(async () => 0),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: `${START_PROBLEM_MESSAGES.no_questions} ${START_PERIOD_MESSAGES.noAssignments}`,
    });
    expect(deps.activateDraftPeriod).not.toHaveBeenCalled();
  });

  it("activates a ready draft period (including seed guid) and notifies distinct missing raters (AC3, AC4)", async () => {
    const deps = fakeDeps({
      getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({
        id: SEED_PERIOD_ID,
        source: "system",
        status: "draft",
      })),
      listActiveRaterIds: vi.fn<Deps["listActiveRaterIds"]>(async () => [
        RATER_A,
        RATER_B,
        RATER_A,
        RATER_C,
      ]),
      listNotifiedUserIds: vi.fn<Deps["listNotifiedUserIds"]>(async () => [
        RATER_B,
      ]),
    });

    const result = await startPeriod(SEED_PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: { notified: 2, notifyFailed: false },
    });
    expect(deps.activateDraftPeriod).toHaveBeenCalledWith(SEED_PERIOD_ID);
    expect(deps.insertPeriodStartedNotifications).toHaveBeenCalledWith(
      SEED_PERIOD_ID,
      [RATER_A, RATER_C],
    );
  });

  it("skips notification insert when all distinct raters already have period_started notification", async () => {
    const deps = fakeDeps({
      listActiveRaterIds: vi.fn<Deps["listActiveRaterIds"]>(async () => [
        RATER_A,
        RATER_A,
      ]),
      listNotifiedUserIds: vi.fn<Deps["listNotifiedUserIds"]>(async () => [
        RATER_A,
      ]),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: { notified: 0, notifyFailed: false },
    });
    expect(deps.insertPeriodStartedNotifications).not.toHaveBeenCalled();
  });

  it("skips notification lookup and insert when active assignments have no rater_id", async () => {
    const deps = fakeDeps({
      listActiveRaterIds: vi.fn<Deps["listActiveRaterIds"]>(async () => []),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: { notified: 0, notifyFailed: false },
    });
    expect(deps.listNotifiedUserIds).not.toHaveBeenCalled();
    expect(deps.insertPeriodStartedNotifications).not.toHaveBeenCalled();
  });

  it("returns changedConcurrently when conditional update matches no draft row", async () => {
    const deps = fakeDeps({
      activateDraftPeriod: vi.fn<Deps["activateDraftPeriod"]>(async () => null),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: START_PERIOD_MESSAGES.changedConcurrently,
    });
    expect(deps.listActiveRaterIds).not.toHaveBeenCalled();
    expect(deps.insertPeriodStartedNotifications).not.toHaveBeenCalled();
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("returns a clean Turkish message when database trigger raises P0001", async () => {
    const triggerError = Object.assign(
      new Error(
        "Dönem etkinleştirilemez: 1 doğru/yanlış sorusunun puanı eksik (soru sırası: 2).",
      ),
      { code: RAISE_EXCEPTION },
    );
    const deps = fakeDeps({
      activateDraftPeriod: vi.fn<Deps["activateDraftPeriod"]>(async () => {
        throw triggerError;
      }),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: START_PERIOD_MESSAGES.triggerBlocked,
    });
    expect(deps.insertPeriodStartedNotifications).not.toHaveBeenCalled();
  });

  it("does not roll back start when notification insert fails, returning notifyFailed: true", async () => {
    const notifyError = new Error("notifications insert failed");
    const deps = fakeDeps({
      insertPeriodStartedNotifications: vi.fn<
        Deps["insertPeriodStartedNotifications"]
      >(async () => {
        throw notifyError;
      }),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: { notified: 0, notifyFailed: true },
    });
    expect(deps.logError).toHaveBeenCalledWith(notifyError);
  });

  it("hides unexpected database errors behind generic Turkish message and logs them", async () => {
    const dbError = new Error("connection reset by peer");
    const deps = fakeDeps({
      activateDraftPeriod: vi.fn<Deps["activateDraftPeriod"]>(async () => {
        throw dbError;
      }),
    });

    const result = await startPeriod(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: false,
      message: START_PERIOD_MESSAGES.unexpected,
    });
    expect(deps.logError).toHaveBeenCalledWith(dbError);
  });
});
