import { describe, expect, it } from "vitest";

import { SCORE_MAX, SCORE_MIN } from "@/features/question-scores/schemas";

import {
  LEVEL_SETTINGS_MESSAGES,
  levelSettingsSchema,
  sortLevelRows,
} from "./level-settings-schemas";

const VALID_ID = "00000000-0000-4000-8000-000000000011";

describe("levelSettingsSchema", () => {
  it("accepts valid levels across general, self, teammate and mentor with Turkish comma decimals", () => {
    const parsed = levelSettingsSchema.safeParse({
      loadedIds: [VALID_ID],
      levels: [
        { id: VALID_ID, raterType: null, label: "Gelişmeli", minScore: `${SCORE_MIN}`, maxScore: "2,99" },
        { raterType: null, label: "Güçlü", minScore: 3, maxScore: SCORE_MAX },
        { raterType: "self", label: "Gelişmeli", minScore: "1,00", maxScore: "3,49" },
        { raterType: "teammate", label: "Güçlü", minScore: "3,5", maxScore: "5" },
        { raterType: "mentor", label: "Mentor Üst", minScore: "4,25", maxScore: "5,00" },
      ],
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.loadedIds).toEqual([VALID_ID]);
    expect(parsed.data.levels[0]).toEqual({
      id: VALID_ID,
      raterType: null,
      label: "Gelişmeli",
      minScore: 1,
      maxScore: 2.99,
    });
  });

  it("accepts an empty list (all levels removed)", () => {
    expect(levelSettingsSchema.safeParse({ loadedIds: [VALID_ID], levels: [] }).success).toBe(true);
  });

  it("rejects invalid guids in loadedIds", () => {
    const invalid = levelSettingsSchema.safeParse({
      loadedIds: ["not-a-guid"],
      levels: [],
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.invalidId);
    }
  });

  it("rejects blank labels and labels longer than 100 chars", () => {
    const blank = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [{ raterType: "self", label: "   ", minScore: 1, maxScore: 3 }],
    });
    expect(blank.success).toBe(false);
    if (!blank.success) {
      expect(blank.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.labelRequired);
    }

    const tooLong = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [{ raterType: "self", label: "A".repeat(101), minScore: 1, maxScore: 3 }],
    });
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(tooLong.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.labelTooLong);
    }
  });

  it("rejects out-of-scale scores, invalid numbers, >2 decimals, and min > max", () => {
    const belowMin = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [{ raterType: null, label: "Düşük", minScore: SCORE_MIN - 0.1, maxScore: 2 }],
    });
    expect(belowMin.success).toBe(false);
    if (!belowMin.success) {
      expect(belowMin.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.scoreRange);
    }

    const aboveMax = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [{ raterType: null, label: "Yüksek", minScore: 4, maxScore: SCORE_MAX + 0.01 }],
    });
    expect(aboveMax.success).toBe(false);
    if (!aboveMax.success) {
      expect(aboveMax.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.scoreRange);
    }

    const tooManyDecimals = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [{ raterType: null, label: "Hassas", minScore: "1,234", maxScore: "3" }],
    });
    expect(tooManyDecimals.success).toBe(false);
    if (!tooManyDecimals.success) {
      expect(tooManyDecimals.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.scorePrecision);
    }

    const inverted = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [{ raterType: "mentor", label: "Ters", minScore: 4, maxScore: 3 }],
    });
    expect(inverted.success).toBe(false);
    if (!inverted.success) {
      expect(inverted.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.minGreaterThanMax);
    }
  });

  it("rejects duplicate labels within the same section (case-insensitive) but allows them across sections", () => {
    const sameSection = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [
        { raterType: "teammate", label: "Güçlü", minScore: 1, maxScore: 2 },
        { raterType: "teammate", label: "güçlü", minScore: 3, maxScore: 5 },
      ],
    });
    expect(sameSection.success).toBe(false);
    if (!sameSection.success) {
      expect(sameSection.error.issues[0].message).toBe(LEVEL_SETTINGS_MESSAGES.duplicateLabel("Güçlü"));
    }

    const crossSection = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [
        { raterType: "self", label: "Güçlü", minScore: 3, maxScore: 5 },
        { raterType: "mentor", label: "Güçlü", minScore: 4, maxScore: 5 },
      ],
    });
    expect(crossSection.success).toBe(true);
  });

  it("rejects overlapping and touching intervals in the same section with the level name", () => {
    const overlapping = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [
        { raterType: "self", label: "Gelişmeli", minScore: 1, maxScore: 3 },
        { raterType: "self", label: "Orta", minScore: 2.5, maxScore: 4 },
      ],
    });
    expect(overlapping.success).toBe(false);
    if (!overlapping.success) {
      expect(overlapping.error.issues[0].message).toBe("Bu aralık 'Gelişmeli' seviyesiyle çakışıyor.");
    }

    const touching = levelSettingsSchema.safeParse({
      loadedIds: [],
      levels: [
        { raterType: null, label: "Düşük", minScore: 1, maxScore: 3 },
        { raterType: null, label: "Yüksek", minScore: 3, maxScore: 5 },
      ],
    });
    expect(touching.success).toBe(false);
    if (!touching.success) {
      expect(touching.error.issues[0].message).toBe("Bu aralık 'Düşük' seviyesiyle çakışıyor.");
    }
  });
});

describe("sortLevelRows", () => {
  it("orders levels by minScore ascending", () => {
    const sorted = sortLevelRows([
      { label: "Güçlü", minScore: 4, maxScore: 5 },
      { label: "Gelişmeli", minScore: 1, maxScore: 2.99 },
      { label: "Orta", minScore: 3, maxScore: 3.99 },
    ]);
    expect(sorted.map((r) => r.label)).toEqual(["Gelişmeli", "Orta", "Güçlü"]);
  });
});
