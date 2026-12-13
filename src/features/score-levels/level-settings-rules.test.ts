import { describe, expect, it } from "vitest";

import {
  checkLevelSettingsEditable,
  computeLevelSettingsDiff,
  type ExistingScoreLevel,
  LEVEL_SETTINGS_LOCKED_MESSAGE,
  LEVEL_SETTINGS_MESSAGES,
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
