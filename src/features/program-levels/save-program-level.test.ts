import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { PROGRAM_LEVEL_MESSAGES } from "./rules";
import {
  deleteProgramLevel,
  type DeleteProgramLevelDeps,
  saveProgramLevel,
  type SaveProgramLevelDeps,
} from "./save-program-level";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const LEVEL_ID = "00000000-0000-4000-8000-000000000201";

function makeSaveDeps(overrides: Partial<SaveProgramLevelDeps> = {}): SaveProgramLevelDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    upsertProgramLevel: vi.fn(async () => {}),
    logError: vi.fn(),
    ...overrides,
  };
}

function makeDeleteDeps(overrides: Partial<DeleteProgramLevelDeps> = {}): DeleteProgramLevelDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    deleteProgramLevel: vi.fn(async () => true),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("saveProgramLevel", () => {
  it("checks authorization before validation or writing", async () => {
    const deps = makeSaveDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });

    expect(await saveProgramLevel({ periodId: PERIOD_ID, levelId: LEVEL_ID }, deps)).toEqual({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });
    expect(deps.upsertProgramLevel).not.toHaveBeenCalled();
  });

  it("validates periodId and levelId with Zod before calling database", async () => {
    const deps = makeSaveDeps();

    expect(await saveProgramLevel({ periodId: PERIOD_ID, levelId: "" }, deps)).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.levelRequired,
    });
    expect(deps.upsertProgramLevel).not.toHaveBeenCalled();
  });

  it("upserts program level on valid input", async () => {
    const deps = makeSaveDeps();
    const result = await saveProgramLevel({ periodId: PERIOD_ID, levelId: LEVEL_ID }, deps);

    expect(result).toEqual({
      ok: true,
      data: { periodId: PERIOD_ID, levelId: LEVEL_ID },
    });
    expect(deps.upsertProgramLevel).toHaveBeenCalledExactlyOnceWith(PERIOD_ID, LEVEL_ID);
  });

  it.each([
    ["55000", PROGRAM_LEVEL_MESSAGES.publishedLocked],
    ["23514", PROGRAM_LEVEL_MESSAGES.invalidLevelForPeriod],
    ["42501", PROGRAM_LEVEL_MESSAGES.forbidden],
  ])("maps Postgres code %s to Turkish user message without logging as unexpected", async (code, message) => {
    const deps = makeSaveDeps({
      upsertProgramLevel: vi.fn(async () => Promise.reject({ code, message: "db error" })),
    });

    expect(await saveProgramLevel({ periodId: PERIOD_ID, levelId: LEVEL_ID }, deps)).toEqual({
      ok: false,
      message,
    });
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("logs unexpected database errors and returns saveFailed", async () => {
    const error = new Error("connection lost");
    const deps = makeSaveDeps({
      upsertProgramLevel: vi.fn(async () => Promise.reject(error)),
    });

    expect(await saveProgramLevel({ periodId: PERIOD_ID, levelId: LEVEL_ID }, deps)).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.saveFailed,
    });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});

describe("deleteProgramLevel", () => {
  it("checks authorization and periodId before deleting", async () => {
    const denied = makeDeleteDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });
    expect(await deleteProgramLevel({ periodId: PERIOD_ID }, denied)).toEqual({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });
    expect(denied.deleteProgramLevel).not.toHaveBeenCalled();

    const invalid = makeDeleteDeps();
    expect(await deleteProgramLevel({ periodId: "bad" }, invalid)).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.periodInvalid,
    });
    expect(invalid.deleteProgramLevel).not.toHaveBeenCalled();
  });

  it("returns deleteNotFoundOrForbidden when no row is deleted", async () => {
    const empty = makeDeleteDeps({
      deleteProgramLevel: vi.fn(async () => false),
    });

    expect(await deleteProgramLevel({ periodId: PERIOD_ID }, empty)).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.deleteNotFoundOrForbidden,
    });
  });

  it("deletes program level and maps 55000 / 42501 errors", async () => {
    const deps = makeDeleteDeps();
    expect(await deleteProgramLevel({ periodId: PERIOD_ID }, deps)).toEqual({
      ok: true,
      data: { periodId: PERIOD_ID },
    });
    expect(deps.deleteProgramLevel).toHaveBeenCalledExactlyOnceWith(PERIOD_ID);

    const published = makeDeleteDeps({
      deleteProgramLevel: vi.fn(async () => Promise.reject({ code: "55000", message: "published" })),
    });
    expect(await deleteProgramLevel({ periodId: PERIOD_ID }, published)).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.publishedLocked,
    });
  });
});
