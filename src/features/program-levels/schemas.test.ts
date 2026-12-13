import { describe, expect, it } from "vitest";

import { PROGRAM_LEVEL_MESSAGES } from "./rules";
import { deleteProgramLevelSchema, saveProgramLevelSchema } from "./schemas";

const VALID_PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const VALID_LEVEL_ID = "00000000-0000-4000-8000-000000000201";

describe("saveProgramLevelSchema", () => {
  it("accepts valid periodId and levelId uuids", () => {
    const parsed = saveProgramLevelSchema.safeParse({
      periodId: VALID_PERIOD_ID,
      levelId: VALID_LEVEL_ID,
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data).toEqual({
      periodId: VALID_PERIOD_ID,
      levelId: VALID_LEVEL_ID,
    });
  });

  it("rejects empty or invalid levelId with Turkish message", () => {
    const emptyLevel = saveProgramLevelSchema.safeParse({
      periodId: VALID_PERIOD_ID,
      levelId: "",
    });
    expect(emptyLevel.success).toBe(false);
    if (!emptyLevel.success) {
      expect(emptyLevel.error.issues[0].message).toBe(PROGRAM_LEVEL_MESSAGES.levelRequired);
    }

    const badLevel = saveProgramLevelSchema.safeParse({
      periodId: VALID_PERIOD_ID,
      levelId: "not-a-uuid",
    });
    expect(badLevel.success).toBe(false);
    if (!badLevel.success) {
      expect(badLevel.error.issues[0].message).toBe(PROGRAM_LEVEL_MESSAGES.levelRequired);
    }
  });

  it("rejects invalid periodId", () => {
    const badPeriod = saveProgramLevelSchema.safeParse({
      periodId: "bad-id",
      levelId: VALID_LEVEL_ID,
    });
    expect(badPeriod.success).toBe(false);
    if (!badPeriod.success) {
      expect(badPeriod.error.issues[0].message).toBe(PROGRAM_LEVEL_MESSAGES.periodInvalid);
    }
  });
});

describe("deleteProgramLevelSchema", () => {
  it("accepts valid periodId and rejects invalid ones", () => {
    expect(deleteProgramLevelSchema.safeParse({ periodId: VALID_PERIOD_ID }).success).toBe(true);

    const invalid = deleteProgramLevelSchema.safeParse({ periodId: "x" });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0].message).toBe(PROGRAM_LEVEL_MESSAGES.periodInvalid);
    }
  });
});
