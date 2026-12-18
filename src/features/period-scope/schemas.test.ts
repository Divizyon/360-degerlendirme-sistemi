import { describe, expect, it } from "vitest";

import { PERIOD_SCOPE_MESSAGES, REMOVE_REASON_MAX_LENGTH } from "./rules";
import { addParticipantSchema, removeParticipantSchema } from "./schemas";

const PERIOD = "00000000-0000-4000-8000-000000000001";
const PARTICIPANT = "00000000-0000-4000-8000-000000000002";

function messages(result: { success: false; error: { issues: readonly { message: string }[] } }) {
  return result.error.issues.map((issue) => issue.message);
}

describe("addParticipantSchema", () => {
  it("accepts a period and a participant id", () => {
    const result = addParticipantSchema.safeParse({ periodId: PERIOD, participantId: PARTICIPANT });
    expect(result.success).toBe(true);
  });

  it("asks to pick a participant when the id is empty", () => {
    const result = addParticipantSchema.safeParse({ periodId: PERIOD, participantId: "" });
    expect(result.success).toBe(false);
    if (!result.success) expect(messages(result)).toEqual([PERIOD_SCOPE_MESSAGES.participantRequired]);
  });

  it("asks to pick a participant when the id is missing", () => {
    const result = addParticipantSchema.safeParse({ periodId: PERIOD });
    expect(result.success).toBe(false);
    if (!result.success) expect(messages(result)).toContain(PERIOD_SCOPE_MESSAGES.participantRequired);
  });

  it("rejects ids that are not uuids", () => {
    const result = addParticipantSchema.safeParse({ periodId: "abc", participantId: "xyz" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(messages(result)).toEqual(
        expect.arrayContaining([PERIOD_SCOPE_MESSAGES.periodInvalid, PERIOD_SCOPE_MESSAGES.participantInvalid]),
      );
    }
  });
});

describe("removeParticipantSchema", () => {
  it("makes the reason optional and drops an empty one", () => {
    const result = removeParticipantSchema.safeParse({ periodId: PERIOD, participantId: PARTICIPANT, reason: "   " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.reason).toBeUndefined();
  });

  it("trims the reason", () => {
    const result = removeParticipantSchema.safeParse({
      periodId: PERIOD,
      participantId: PARTICIPANT,
      reason: "  Ekipten ayrıldı  ",
    });
    expect(result.success && result.data.reason).toBe("Ekipten ayrıldı");
  });

  it("rejects a reason that is too long", () => {
    const result = removeParticipantSchema.safeParse({
      periodId: PERIOD,
      participantId: PARTICIPANT,
      reason: "a".repeat(REMOVE_REASON_MAX_LENGTH + 1),
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(messages(result)).toEqual([PERIOD_SCOPE_MESSAGES.reasonTooLong]);
  });

  it("rejects invalid ids", () => {
    const result = removeParticipantSchema.safeParse({ periodId: PERIOD, participantId: "abc" });
    expect(result.success).toBe(false);
  });
});
