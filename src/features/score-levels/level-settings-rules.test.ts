import { describe, expect, it } from "vitest";

import {
  buildSaveScoreLevelsArgs,
  checkLevelSettingsEditable,
  computeLevelSettingsDiff,
  type ExistingScoreLevel,
  isKnownLevelSettingsDbError,
  LEVEL_SETTINGS_LOCKED_MESSAGE,
  LEVEL_SETTINGS_MESSAGES,
  mapLevelSettingsDbError,
} from "./level-settings-rules";

const existing: ExistingScoreLevel[] = [
  { id: "id-1", raterType: null, label: "Gelişmeli", minScore: 1, maxScore: 2.99 },
  { id: "id-2", raterType: null, label: "Güçlü", minScore: 3, maxScore: 5 },
  { id: "id-3", raterType: "self", label: "Öz Yüksek", minScore: 4, maxScore: 5 },
];

const allLoadedIds = ["id-1", "id-2", "id-3"];

describe("checkLevelSettingsEditable", () => {
  it("allows editing while result_status is pending", () => {
    expect(checkLevelSettingsEditable("pending")).toEqual({ ok: true });
  });

  it.each(["approved", "published", "unknown"])("locks editing when result_status is %s", (status) => {
    expect(checkLevelSettingsEditable(status)).toEqual({
      ok: false,
      message: LEVEL_SETTINGS_LOCKED_MESSAGE,
    });
  });
});

describe("computeLevelSettingsDiff", () => {
  it("updates changed existing rows by id, skips unchanged rows, inserts new rows and deletes only removed ids", () => {
    const result = computeLevelSettingsDiff(
      existing,
      [
        // id-1 değişmedi -> toUpdate'e girmez, silinmez
        { id: "id-1", raterType: null, label: "Gelişmeli", minScore: 1, maxScore: 2.99 },
        // id-2 değişti -> id ile güncellenir
        { id: "id-2", raterType: null, label: "Çok Güçlü", minScore: 3, maxScore: 5 },
        // id-3 gönderilmedi -> silinir
        // yeni satır -> eklenir
        { id: undefined, raterType: "teammate", label: "Akran Orta", minScore: 2, maxScore: 4 },
      ],
      allLoadedIds,
    );

    expect(result).toEqual({
      ok: true,
      diff: {
        toUpdate: [{ id: "id-2", raterType: null, label: "Çok Güçlü", minScore: 3, maxScore: 5 }],
        toInsert: [{ raterType: "teammate", label: "Akran Orta", minScore: 2, maxScore: 4 }],
        toDeleteIds: ["id-3"],
      },
    });
  });

  it("rejects with staleList when raterType of an existing id is changed", () => {
    const result = computeLevelSettingsDiff(
      existing,
      [
        { id: "id-1", raterType: "self", label: "Gelişmeli", minScore: 1, maxScore: 2.99 },
        { id: "id-2", raterType: null, label: "Güçlü", minScore: 3, maxScore: 5 },
        { id: "id-3", raterType: "self", label: "Öz Yüksek", minScore: 4, maxScore: 5 },
      ],
      allLoadedIds,
    );

    expect(result).toEqual({ ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList });
  });

  it("rejects with staleList when database has rows not present in loadedIds", () => {
    const result = computeLevelSettingsDiff(
      existing,
      [
        { id: "id-1", raterType: null, label: "Gelişmeli", minScore: 1, maxScore: 2.99 },
        { id: "id-2", raterType: null, label: "Güçlü", minScore: 3, maxScore: 5 },
      ],
      ["id-1", "id-2"],
    );

    expect(result).toEqual({ ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList });
  });

  it("rejects unknown or duplicate ids", () => {
    expect(
      computeLevelSettingsDiff(
        existing,
        [{ id: "missing-id", raterType: null, label: "X", minScore: 1, maxScore: 2 }],
        allLoadedIds,
      ),
    ).toEqual({ ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList });

    expect(
      computeLevelSettingsDiff(
        existing,
        [
          { id: "id-1", raterType: null, label: "A", minScore: 1, maxScore: 2 },
          { id: "id-1", raterType: null, label: "B", minScore: 3, maxScore: 4 },
        ],
        allLoadedIds,
      ),
    ).toEqual({ ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList });
  });
});

describe("buildSaveScoreLevelsArgs", () => {
  it("maps diff fields to snake_case RPC arguments and keeps rater_type only on p_to_insert", () => {
    const periodId = "00000000-0000-4000-8000-000000000101";
    const args = buildSaveScoreLevelsArgs(periodId, {
      toUpdate: [{ id: "id-2", raterType: "self", label: "Çok Güçlü", minScore: 3, maxScore: 5 }],
      toInsert: [
        { raterType: "teammate", label: "Akran Orta", minScore: 2, maxScore: 4 },
        { raterType: null, label: "Genel Düşük", minScore: 1, maxScore: 1.99 },
      ],
      toDeleteIds: ["id-3"],
    });

    expect(args).toEqual({
      p_period_id: periodId,
      p_to_delete: ["id-3"],
      p_to_update: [{ id: "id-2", label: "Çok Güçlü", min_score: 3, max_score: 5 }],
      p_to_insert: [
        { label: "Akran Orta", min_score: 2, max_score: 4, rater_type: "teammate" },
        { label: "Genel Düşük", min_score: 1, max_score: 1.99, rater_type: null },
      ],
    });
    expect("rater_type" in (args.p_to_update as Record<string, unknown>[])[0]).toBe(false);
  });

  it("returns empty arrays for an empty diff", () => {
    const periodId = "00000000-0000-4000-8000-000000000101";
    expect(
      buildSaveScoreLevelsArgs(periodId, {
        toUpdate: [],
        toInsert: [],
        toDeleteIds: [],
      }),
    ).toEqual({
      p_period_id: periodId,
      p_to_delete: [],
      p_to_update: [],
      p_to_insert: [],
    });
  });
});

describe("mapLevelSettingsDbError and isKnownLevelSettingsDbError", () => {
  it.each([
    ["23503", LEVEL_SETTINGS_MESSAGES.levelUsedByProgram],
    ["40001", LEVEL_SETTINGS_MESSAGES.staleList],
    ["55000", LEVEL_SETTINGS_LOCKED_MESSAGE],
    ["P0002", LEVEL_SETTINGS_MESSAGES.periodNotFound],
  ])("maps known error code %s to expected Turkish message and marks it known", (code, expectedMessage) => {
    const error = { code, message: "db error" };
    expect(isKnownLevelSettingsDbError(error)).toBe(true);
    expect(mapLevelSettingsDbError(error, LEVEL_SETTINGS_MESSAGES.saveFailed)).toBe(expectedMessage);
  });

  it("returns fallback and false for unknown codes or non-error values", () => {
    const fallback = LEVEL_SETTINGS_MESSAGES.saveFailed;
    expect(isKnownLevelSettingsDbError({ code: "42501" })).toBe(false);
    expect(mapLevelSettingsDbError({ code: "42501" }, fallback)).toBe(fallback);

    expect(isKnownLevelSettingsDbError(new Error("boom"))).toBe(false);
    expect(mapLevelSettingsDbError(new Error("boom"), fallback)).toBe(fallback);

    expect(isKnownLevelSettingsDbError(null)).toBe(false);
    expect(mapLevelSettingsDbError(null, fallback)).toBe(fallback);
  });
});
