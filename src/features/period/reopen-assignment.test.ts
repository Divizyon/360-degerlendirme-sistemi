import { describe, expect, it, vi } from "vitest";

import { MAX_REASON_LENGTH, REOPEN_MESSAGES, reopenAssignment, type ReopenAssignmentDeps } from "./reopen-assignment";

const ASSIGNMENT_ID = "5eed3000-0000-4000-8000-0000000000a1";

function makeDeps(overrides: Partial<ReopenAssignmentDeps> = {}) {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    reopen: vi.fn<ReopenAssignmentDeps["reopen"]>(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  } satisfies ReopenAssignmentDeps;
}

const dbError = (code: string, message: string) => Object.assign(new Error(message), { code });

describe("reopenAssignment (US 1.5.1 AC5)", () => {
  it("reopens with the trimmed reason", async () => {
    const deps = makeDeps();
    const result = await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "  Yanlış gönderildi  " }, deps);
    expect(result).toEqual({ ok: true, data: undefined });
    expect(deps.reopen).toHaveBeenCalledWith(ASSIGNMENT_ID, "Yanlış gönderildi");
  });

  it("stops at the permission check without touching the database", async () => {
    const deps = makeDeps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Yetkiniz yok." })) });
    expect(await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "x" }, deps)).toEqual({
      ok: false,
      message: "Yetkiniz yok.",
    });
    expect(deps.reopen).not.toHaveBeenCalled();
  });

  it("requires a reason", async () => {
    const deps = makeDeps();
    for (const reason of ["", "   ", undefined]) {
      const result = await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason }, deps);
      expect(result).toMatchObject({ ok: false, message: REOPEN_MESSAGES.reasonRequired });
    }
    expect(deps.reopen).not.toHaveBeenCalled();
  });

  it("limits the reason length", async () => {
    const deps = makeDeps();
    expect(await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "a".repeat(MAX_REASON_LENGTH) }, deps)).toMatchObject({ ok: true });
    expect(await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "a".repeat(MAX_REASON_LENGTH + 1) }, deps)).toMatchObject({
      ok: false,
      message: REOPEN_MESSAGES.reasonTooLong,
    });
  });

  it("refuses an id that is not a uuid", async () => {
    const deps = makeDeps();
    expect(await reopenAssignment({ assignmentId: "x", reason: "y" }, deps)).toMatchObject({
      ok: false,
      message: REOPEN_MESSAGES.invalid,
    });
  });

  it("shows the database's own message when a rule refuses (closed period, own form...)", async () => {
    const deps = makeDeps({
      reopen: vi.fn(async () => {
        throw dbError("P0001", "Dönem kapandı; form geri açılamaz.");
      }),
    });
    expect(await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "x" }, deps)).toEqual({
      ok: false,
      message: "Dönem kapandı; form geri açılamaz.",
    });
  });

  it("turns 42501 (own form, no permission) into the forbidden message", async () => {
    const deps = makeDeps({
      reopen: vi.fn(async () => {
        throw dbError("42501", "Kendi formunuzu geri açamazsınız.");
      }),
    });
    expect(await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "x" }, deps)).toEqual({
      ok: false,
      message: REOPEN_MESSAGES.forbidden,
    });
  });

  it("hides any other database error and logs it", async () => {
    const deps = makeDeps({
      reopen: vi.fn(async () => {
        throw dbError("XX000", "internal");
      }),
    });
    expect(await reopenAssignment({ assignmentId: ASSIGNMENT_ID, reason: "x" }, deps)).toEqual({
      ok: false,
      message: REOPEN_MESSAGES.failed,
    });
    expect(deps.logError).toHaveBeenCalledTimes(1);
  });
});
