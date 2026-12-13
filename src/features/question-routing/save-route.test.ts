import { describe, expect, it, vi } from "vitest";

import { ROUTE_PROBLEM_MESSAGES, ROUTING_MESSAGES } from "./messages";
import type { RoutingQuestion } from "./routing-rules";
import { saveRoute, type PeriodRouting, type SaveRouteDeps } from "./save-route";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const Q1 = "5eed3000-0000-4000-8000-000000000011";
const Q2 = "5eed3000-0000-4000-8000-000000000012";
const Q3 = "5eed3000-0000-4000-8000-000000000013";
const OPTION = "5eed3000-0000-4000-8000-0000000000b1";

const questions: RoutingQuestion[] = [
  {
    id: Q1,
    position: 1,
    questionType: "multiple_choice",
    relations: ["self"],
    options: [{ id: OPTION, nextQuestionId: null, endsForm: false }],
  },
  { id: Q2, position: 2, questionType: "scale", relations: ["self"], options: [] },
  { id: Q3, position: 3, questionType: "scale", relations: ["mentor"], options: [] },
];

function makeDeps(overrides: Partial<SaveRouteDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canEditRoutes: vi.fn(async () => true),
    getPeriodRouting: vi.fn(async (): Promise<PeriodRouting | null> => ({ status: "draft", questions })),
    setRoute: vi.fn(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  } satisfies SaveRouteDeps;
}

describe("saveRoute", () => {
  it("saves a valid rule (AC1)", async () => {
    const deps = makeDeps();
    const result = await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: Q2 }, deps);
    expect(result).toEqual({ ok: true, data: { nextQuestionId: Q2, endsForm: false } });
    expect(deps.setRoute).toHaveBeenCalledWith(Q1, OPTION, { nextQuestionId: Q2, endsForm: false });
  });

  it("removes a rule with the default order value", async () => {
    const deps = makeDeps();
    const result = await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: "" }, deps);
    expect(result).toEqual({ ok: true, data: { nextQuestionId: null, endsForm: false } });
    expect(deps.setRoute).toHaveBeenCalledWith(Q1, OPTION, { nextQuestionId: null, endsForm: false });
  });

  it("saves 'Formu bitir' with an empty target (AC1)", async () => {
    const deps = makeDeps();
    const result = await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: "end" }, deps);
    expect(result).toEqual({ ok: true, data: { nextQuestionId: null, endsForm: true } });
    expect(deps.setRoute).toHaveBeenCalledWith(Q1, OPTION, { nextQuestionId: null, endsForm: true });
  });

  it("does not save an invalid rule and says why (AC2)", async () => {
    const deps = makeDeps();
    const result = await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: Q3 }, deps);
    const message = ROUTE_PROBLEM_MESSAGES.no_shared_relation;
    expect(result).toEqual({ ok: false, message, fieldErrors: { targetQuestionId: [message] } });
    expect(deps.setRoute).not.toHaveBeenCalled();
  });

  it("works only in a draft period", async () => {
    const deps = makeDeps({
      getPeriodRouting: vi.fn(async () => ({ status: "active" as const, questions })),
    });
    expect(await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: Q2 }, deps)).toEqual({
      ok: false,
      message: ROUTING_MESSAGES.periodNotDraft,
    });
  });

  it("checks the session and permission first", async () => {
    const noUser = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: Q2 }, noUser)).toEqual({
      ok: false,
      message: ROUTING_MESSAGES.notSignedIn,
    });
    expect(noUser.getPeriodRouting).not.toHaveBeenCalled();

    const noPermission = makeDeps({ canEditRoutes: vi.fn(async () => false) });
    expect(await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: Q2 }, noPermission)).toEqual({
      ok: false,
      message: ROUTING_MESSAGES.forbidden,
    });
  });

  it("refuses a question or option that is not in the period", async () => {
    expect(await saveRoute(PERIOD_ID, Q3, OPTION, { targetQuestionId: Q2 }, makeDeps())).toEqual({
      ok: false,
      message: ROUTING_MESSAGES.optionNotFound,
    });
    expect(
      await saveRoute(PERIOD_ID, OPTION, OPTION, { targetQuestionId: Q2 }, makeDeps()),
    ).toEqual({ ok: false, message: ROUTING_MESSAGES.questionNotFound });
    expect(
      await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: Q2 }, makeDeps({ getPeriodRouting: vi.fn(async () => null) })),
    ).toEqual({ ok: false, message: ROUTING_MESSAGES.periodNotFound });
  });

  it("refuses ids that are not uuids and bad form values", async () => {
    expect(await saveRoute("x", Q1, OPTION, { targetQuestionId: Q2 }, makeDeps())).toMatchObject({
      ok: false,
      message: ROUTING_MESSAGES.periodNotFound,
    });
    expect(await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: "q2" }, makeDeps())).toMatchObject({
      ok: false,
      message: ROUTING_MESSAGES.invalidForm,
    });
  });

  it("logs a database error and shows a generic message", async () => {
    const deps = makeDeps({
      setRoute: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    expect(await saveRoute(PERIOD_ID, Q1, OPTION, { targetQuestionId: Q2 }, deps)).toEqual({
      ok: false,
      message: ROUTING_MESSAGES.saveFailed,
    });
    expect(deps.logError).toHaveBeenCalled();
  });
});
