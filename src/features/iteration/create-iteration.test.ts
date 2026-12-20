import { describe, expect, it, vi } from "vitest";

import {
  createIteration,
  INSUFFICIENT_PRIVILEGE,
  UNIQUE_VIOLATION,
  type CreateIterationDeps,
} from "./create-iteration";
import { ITERATION_MESSAGES } from "./schemas";

const INPUT = {
  name: "Güz 2026 Dönemi",
  startsOn: "2026-09-14",
  endsOn: "2027-01-22",
  sprints: [
    { name: "Sprint 1", startsOn: "2026-09-14", endsOn: "2026-09-27" },
    { name: "Sprint 2", startsOn: "2026-09-28", endsOn: "2026-10-11" },
  ],
};

function fakeDeps(overrides: Partial<CreateIterationDeps> = {}) {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "u1" })),
    insertIteration: vi.fn(async () => ({ id: 42 })),
    insertSprints: vi.fn(async () => undefined),
    deleteIteration: vi.fn(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  };
}

function dbError(code: string) {
  return Object.assign(new Error("db"), { code });
}

describe("createIteration", () => {
  it("checks permission before reading the input or writing", async () => {
    const deps = fakeDeps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Yetki yok" })) });
    expect(await createIteration(INPUT, deps)).toEqual({ ok: false, message: "Yetki yok" });
    expect(deps.insertIteration).not.toHaveBeenCalled();
  });

  it("returns field errors from the shared schema without writing", async () => {
    const deps = fakeDeps();
    const result = await createIteration({ ...INPUT, endsOn: "2026-09-01" }, deps);
    expect(result).toMatchObject({
      ok: false,
      message: ITERATION_MESSAGES.invalidForm,
      fieldErrors: { endsOn: [ITERATION_MESSAGES.endBeforeStart] },
    });
    expect(deps.insertIteration).not.toHaveBeenCalled();
  });

  it("saves the iteration, then its sprints with the new id, and returns the id", async () => {
    const deps = fakeDeps();
    expect(await createIteration(INPUT, deps)).toEqual({ ok: true, data: { id: 42 } });
    expect(deps.insertIteration).toHaveBeenCalledWith({
      name: "Güz 2026 Dönemi",
      starts_on: "2026-09-14",
      ends_on: "2027-01-22",
    });
    expect(deps.insertSprints).toHaveBeenCalledWith([
      { iteration_id: 42, name: "Sprint 1", starts_on: "2026-09-14", ends_on: "2026-09-27" },
      { iteration_id: 42, name: "Sprint 2", starts_on: "2026-09-28", ends_on: "2026-10-11" },
    ]);
  });

  it("skips the sprint insert when there are no sprints", async () => {
    const deps = fakeDeps();
    expect(await createIteration({ ...INPUT, sprints: [] }, deps)).toEqual({ ok: true, data: { id: 42 } });
    expect(deps.insertSprints).not.toHaveBeenCalled();
  });

  it("turns a taken name (unique violation) into 'Bu adda bir dönem var.' on the name field", async () => {
    const deps = fakeDeps({ insertIteration: vi.fn(async () => Promise.reject(dbError(UNIQUE_VIOLATION))) });
    expect(await createIteration(INPUT, deps)).toEqual({
      ok: false,
      message: "Bu adda bir dönem var.",
      fieldErrors: { name: ["Bu adda bir dönem var."] },
    });
  });

  it("shows the permission message when RLS refuses the insert", async () => {
    const deps = fakeDeps({ insertIteration: vi.fn(async () => Promise.reject(dbError(INSUFFICIENT_PRIVILEGE))) });
    expect(await createIteration(INPUT, deps)).toEqual({ ok: false, message: ITERATION_MESSAGES.forbidden });
  });

  it("removes the iteration again when its sprints cannot be saved", async () => {
    const deps = fakeDeps({ insertSprints: vi.fn(async () => Promise.reject(dbError("23514"))) });
    expect(await createIteration(INPUT, deps)).toEqual({ ok: false, message: ITERATION_MESSAGES.sprintsFailed });
    expect(deps.deleteIteration).toHaveBeenCalledWith(42);
    expect(deps.logError).toHaveBeenCalled();
  });

  it("still answers when the cleanup fails too, and logs both errors", async () => {
    const deps = fakeDeps({
      insertSprints: vi.fn(async () => Promise.reject(dbError(INSUFFICIENT_PRIVILEGE))),
      deleteIteration: vi.fn(async () => Promise.reject(new Error("cleanup"))),
    });
    expect(await createIteration(INPUT, deps)).toEqual({ ok: false, message: ITERATION_MESSAGES.forbidden });
    expect(deps.logError).toHaveBeenCalledTimes(2);
  });

  it("logs an unexpected error and shows a generic message", async () => {
    const deps = fakeDeps({ insertIteration: vi.fn(async () => Promise.reject(new Error("network"))) });
    expect(await createIteration(INPUT, deps)).toEqual({ ok: false, message: ITERATION_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalled();
  });
});
