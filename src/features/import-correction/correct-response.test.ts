import { describe, expect, it, vi } from "vitest";

import { CORRECT_MESSAGES, correctImportedResponse, type CorrectResponseDeps } from "./correct-response";
import { CORRECTION_MESSAGES } from "./schemas";

const RESPONSE_ID = "11111111-1111-4111-8111-111111111111";
const OPTION_ID = "22222222-2222-4222-8222-222222222222";
const VALID_INPUT = { responseId: RESPONSE_ID, optionId: OPTION_ID, text: null, reason: "Dosyada yanlış sütun" };

function makeDeps(overrides: Partial<CorrectResponseDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canCorrect: vi.fn(async () => true),
    correct: vi.fn<CorrectResponseDeps["correct"]>(async () => null),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("correctImportedResponse", () => {
  it("sends the parsed correction to the database", async () => {
    const deps = makeDeps();
    expect(await correctImportedResponse(VALID_INPUT, deps)).toEqual({ ok: true, data: undefined });
    expect(deps.correct).toHaveBeenCalledWith(VALID_INPUT);
  });

  it("refuses without a session, before anything else", async () => {
    const deps = makeDeps({ getUserId: vi.fn(async () => null) });
    expect(await correctImportedResponse(VALID_INPUT, deps)).toEqual({ ok: false, message: CORRECT_MESSAGES.notSignedIn });
    expect(deps.canCorrect).not.toHaveBeenCalled();
    expect(deps.correct).not.toHaveBeenCalled();
  });

  it("refuses without imports:update", async () => {
    const deps = makeDeps({ canCorrect: vi.fn(async () => false) });
    expect(await correctImportedResponse(VALID_INPUT, deps)).toEqual({ ok: false, message: CORRECT_MESSAGES.forbidden });
    expect(deps.correct).not.toHaveBeenCalled();
  });

  it("refuses a correction without a reason (AC2)", async () => {
    const deps = makeDeps();
    expect(await correctImportedResponse({ ...VALID_INPUT, reason: "  " }, deps)).toEqual({
      ok: false,
      message: CORRECTION_MESSAGES.reasonRequired,
    });
    expect(deps.correct).not.toHaveBeenCalled();
  });

  it("shows the database's own rule message (e.g. published results, AC6)", async () => {
    const message = "Sonuçlar yayımlanmış; düzeltmeden önce yayından kaldırılmalı.";
    const deps = makeDeps({ correct: vi.fn(async () => ({ code: "P0001", message })) });
    expect(await correctImportedResponse(VALID_INPUT, deps)).toEqual({ ok: false, message });
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("maps a database permission error to the forbidden message", async () => {
    const deps = makeDeps({ correct: vi.fn(async () => ({ code: "42501", message: "Aktarılmış cevabı düzeltme izniniz yok." })) });
    expect(await correctImportedResponse(VALID_INPUT, deps)).toEqual({ ok: false, message: CORRECT_MESSAGES.forbidden });
  });

  it("hides unexpected database errors and logs them", async () => {
    const deps = makeDeps({ correct: vi.fn(async () => ({ code: "XX000", message: "internal error in deg360.responses" })) });
    expect(await correctImportedResponse(VALID_INPUT, deps)).toEqual({ ok: false, message: CORRECT_MESSAGES.saveFailed });
    expect(deps.logError).toHaveBeenCalled();
  });

  it("hides thrown errors and logs them", async () => {
    const deps = makeDeps({ canCorrect: vi.fn(async () => Promise.reject(new Error("network"))) });
    expect(await correctImportedResponse(VALID_INPUT, deps)).toEqual({ ok: false, message: CORRECT_MESSAGES.saveFailed });
    expect(deps.logError).toHaveBeenCalled();
  });
});
