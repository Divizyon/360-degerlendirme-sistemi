import { describe, expect, it, vi } from "vitest";

import {
  ASSIGNMENT_FORM_MESSAGES,
  type AssignmentFormDeps,
  loadMyResponses,
  openAssignment,
  submitAssignment,
} from "./assignment-form";

const ASSIGNMENT_ID = "5eed3000-0000-4000-8000-0000000000a1";

function makeDeps(overrides: Partial<AssignmentFormDeps> = {}) {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    open: vi.fn<AssignmentFormDeps["open"]>(async () => undefined),
    getMyResponses: vi.fn<AssignmentFormDeps["getMyResponses"]>(async () => []),
    submit: vi.fn<AssignmentFormDeps["submit"]>(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  } satisfies AssignmentFormDeps;
}

const dbError = (code: string, message: string) => Object.assign(new Error(message), { code });

describe("assignment form", () => {
  it("opens, loads and submits through the database functions", async () => {
    const saved = [
      { period_question_id: "q1", option_id: "o1", text_answer: "", cannot_evaluate: false, duration_ms: 5 },
    ];
    const deps = makeDeps({ getMyResponses: vi.fn(async () => saved) });

    expect(await openAssignment(ASSIGNMENT_ID, deps)).toEqual({ ok: true, data: undefined });
    expect(await loadMyResponses(ASSIGNMENT_ID, deps)).toEqual({ ok: true, data: saved });
    expect(await submitAssignment(ASSIGNMENT_ID, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.open).toHaveBeenCalledWith(ASSIGNMENT_ID);
    expect(deps.getMyResponses).toHaveBeenCalledWith(ASSIGNMENT_ID);
    expect(deps.submit).toHaveBeenCalledWith(ASSIGNMENT_ID);
  });

  it("stops at the session check without touching the database", async () => {
    const deps = makeDeps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Giriş yapın." })) });
    expect(await submitAssignment(ASSIGNMENT_ID, deps)).toEqual({ ok: false, message: "Giriş yapın." });
    expect(deps.submit).not.toHaveBeenCalled();
  });

  it("refuses an id that is not a uuid", async () => {
    const deps = makeDeps();
    expect(await openAssignment("1; drop table", deps)).toEqual({
      ok: false,
      message: ASSIGNMENT_FORM_MESSAGES.invalid,
    });
    expect(deps.open).not.toHaveBeenCalled();
  });

  it("turns 42501 into the forbidden message", async () => {
    const deps = makeDeps({
      submit: vi.fn(async () => {
        throw dbError("42501", "Bu formu gönderme izniniz yok.");
      }),
    });
    expect(await submitAssignment(ASSIGNMENT_ID, deps)).toEqual({
      ok: false,
      message: ASSIGNMENT_FORM_MESSAGES.forbidden,
    });
  });

  it("shows the database's own message when a rule refuses the submit (closed period, second submit)", async () => {
    for (const message of ["Dönem kapandı.", "Bu form zaten gönderildi."]) {
      const deps = makeDeps({
        submit: vi.fn(async () => {
          throw dbError("P0001", message);
        }),
      });
      expect(await submitAssignment(ASSIGNMENT_ID, deps)).toEqual({ ok: false, message });
    }
  });

  it("hides any other database error behind a general message and logs it", async () => {
    const deps = makeDeps({
      getMyResponses: vi.fn(async () => {
        throw dbError("XX000", "relation deg360.responses broke");
      }),
    });
    expect(await loadMyResponses(ASSIGNMENT_ID, deps)).toEqual({
      ok: false,
      message: ASSIGNMENT_FORM_MESSAGES.loadFailed,
    });
    expect(deps.logError).toHaveBeenCalledTimes(1);
  });
});
