import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { loadLevelSettings, type LoadLevelSettingsDeps } from "./level-settings-load";
import { LEVEL_SETTINGS_LOCKED_MESSAGE, LEVEL_SETTINGS_MESSAGES } from "./level-settings-rules";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

function makeDeps(overrides: Partial<LoadLevelSettingsDeps> = {}): LoadLevelSettingsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, data: undefined })),
    getPeriod: vi.fn(async (): Promise<unknown> => ({
      id: PERIOD_ID,
      title: "Sprint 5",
      status: "draft",
      result_status: "pending",
    })),
    listScoreLevels: vi.fn(async (): Promise<unknown> => [
      { id: "l2", label: "Güçlü", min_score: 4, max_score: 5, rater_type: null },
      { id: "l1", label: "Gelişmeli", min_score: 1, max_score: 2.99, rater_type: null },
      { id: "l3", label: "Öz Yüksek", min_score: 3.5, max_score: 5, rater_type: "self" },
    ]),
    hasComputedResults: vi.fn(async () => false),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadLevelSettings", () => {
  it("returns authorization failure before reading the database", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });

    expect(await loadLevelSettings(PERIOD_ID, deps)).toEqual({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("rejects invalid period id or missing period", async () => {
    const deps = makeDeps();
    expect(await loadLevelSettings("not-a-uuid", deps)).toEqual({
      ok: false,
      message: LEVEL_SETTINGS_MESSAGES.periodNotFound,
    });

    const missing = makeDeps({ getPeriod: vi.fn(async () => null) });
    expect(await loadLevelSettings(PERIOD_ID, missing)).toEqual({
      ok: false,
      message: LEVEL_SETTINGS_MESSAGES.periodNotFound,
    });
  });

  it("loads and sorts levels for pending periods as editable", async () => {
    const deps = makeDeps();
    const result = await loadLevelSettings(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: {
        period: { id: PERIOD_ID, title: "Sprint 5", status: "draft", resultStatus: "pending" },
        levels: [
          { id: "l1", raterType: null, label: "Gelişmeli", minScore: 1, maxScore: 2.99 },
          { id: "l3", raterType: "self", label: "Öz Yüksek", minScore: 3.5, maxScore: 5 },
          { id: "l2", raterType: null, label: "Güçlü", minScore: 4, maxScore: 5 },
        ],
        editable: true,
        lockedReason: null,
        hasComputedResults: false,
      },
    });
  });

  it.each(["approved", "published"])("marks %s periods as read-only with the locked message", async (resultStatus) => {
    const deps = makeDeps({
      getPeriod: vi.fn(async () => ({
        id: PERIOD_ID,
        title: "Sprint 5",
        status: "closed",
        result_status: resultStatus,
      })),
      hasComputedResults: vi.fn(async () => true),
    });

    const result = await loadLevelSettings(PERIOD_ID, deps);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.editable).toBe(false);
    expect(result.data.lockedReason).toBe(LEVEL_SETTINGS_LOCKED_MESSAGE);
    expect(result.data.hasComputedResults).toBe(true);
  });
});
