import { describe, expect, it, vi } from "vitest";

import {
  loadScoringSettings,
  SCORING_SETTINGS_MESSAGES,
  type LoadScoringSettingsDeps,
} from "./load-scoring-settings";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";

function createDeps(overrides: Partial<LoadScoringSettingsDeps> = {}): LoadScoringSettingsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: "Sprint 3 · Çınar" })),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadScoringSettings", () => {
  it("returns the authorization error without loading the period", async () => {
    const getPeriod = vi.fn();
    const deps = createDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: "Bu işlem için yetkiniz yok." })),
      getPeriod,
    });

    const result = await loadScoringSettings(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: "Bu işlem için yetkiniz yok." });
    expect(getPeriod).not.toHaveBeenCalled();
  });

  it("returns periodNotFound for an invalid period id without querying", async () => {
    const getPeriod = vi.fn();
    const deps = createDeps({ getPeriod });

    const result = await loadScoringSettings("not-a-guid", deps);

    expect(result).toEqual({ ok: false, message: SCORING_SETTINGS_MESSAGES.periodNotFound });
    expect(getPeriod).not.toHaveBeenCalled();
  });

  it("returns periodNotFound when the period does not exist", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () => null),
    });

    const result = await loadScoringSettings(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: SCORING_SETTINGS_MESSAGES.periodNotFound });
  });

  it("returns the period id and title for a valid period", async () => {
    const result = await loadScoringSettings(PERIOD_ID, createDeps());

    expect(result).toEqual({
      ok: true,
      data: {
        period: {
          id: PERIOD_ID,
          title: "Sprint 3 · Çınar",
        },
      },
    });
  });

  it("allows a null period title", async () => {
    const deps = createDeps({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, title: null })),
    });

    const result = await loadScoringSettings(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: {
        period: {
          id: PERIOD_ID,
          title: null,
        },
      },
    });
  });

  it("logs unexpected errors and returns loadFailed", async () => {
    const error = new Error("DB down");
    const logError = vi.fn();
    const deps = createDeps({
      getPeriod: vi.fn(async () => {
        throw error;
      }),
      logError,
    });

    const result = await loadScoringSettings(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: SCORING_SETTINGS_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalledWith(error);
  });
});
