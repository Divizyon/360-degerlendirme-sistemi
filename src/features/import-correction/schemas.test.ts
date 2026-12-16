import { describe, expect, it } from "vitest";

import { CORRECTION_MESSAGES, correctionSchema, MAX_TEXT_LENGTH } from "./schemas";

const RESPONSE_ID = "11111111-1111-4111-8111-111111111111";
const OPTION_ID = "22222222-2222-4222-8222-222222222222";

function parse(input: Record<string, unknown>) {
  return correctionSchema.safeParse({ responseId: RESPONSE_ID, optionId: null, text: null, reason: "Dosyada hata", ...input });
}

function firstMessage(input: Record<string, unknown>) {
  const result = parse(input);
  return result.success ? null : result.error.issues[0]?.message;
}

describe("correctionSchema", () => {
  it("accepts a new option with a reason", () => {
    expect(parse({ optionId: OPTION_ID }).data).toEqual({
      responseId: RESPONSE_ID,
      optionId: OPTION_ID,
      text: null,
      reason: "Dosyada hata",
    });
  });

  it("trims the text and the reason", () => {
    expect(parse({ text: "  yeni yorum ", reason: "  Yazım hatası " }).data).toMatchObject({
      text: "yeni yorum",
      reason: "Yazım hatası",
    });
  });

  it("treats blank text as no answer", () => {
    expect(parse({ text: "   " }).data?.text).toBeNull();
  });

  it("requires a reason (AC2)", () => {
    expect(firstMessage({ reason: "" })).toBe(CORRECTION_MESSAGES.reasonRequired);
    expect(firstMessage({ reason: "   " })).toBe(CORRECTION_MESSAGES.reasonRequired);
    expect(firstMessage({ reason: undefined })).toBe(CORRECTION_MESSAGES.reasonRequired);
  });

  it("refuses text over the database limit", () => {
    expect(firstMessage({ text: "a".repeat(MAX_TEXT_LENGTH + 1) })).toBe(CORRECTION_MESSAGES.textTooLong);
    expect(parse({ text: "a".repeat(MAX_TEXT_LENGTH) }).success).toBe(true);
  });

  it("refuses ids that are not uuids", () => {
    expect(firstMessage({ responseId: "x" })).toBe(CORRECTION_MESSAGES.invalidResponse);
    expect(firstMessage({ optionId: "x" })).toBe(CORRECTION_MESSAGES.invalidOption);
    expect(firstMessage({ optionIds: ["x"] })).toBe(CORRECTION_MESSAGES.invalidOption);
  });

  it("keeps several options only when they are sent", () => {
    expect(parse({ optionIds: [OPTION_ID] }).data?.optionIds).toEqual([OPTION_ID]);
    expect(parse({ optionIds: [] }).data?.optionIds).toEqual([]);
    expect(parse({}).data).not.toHaveProperty("optionIds");
  });

  it("has no field for the participant or the rater (AC7)", () => {
    const result = parse({ assignmentId: RESPONSE_ID, raterId: RESPONSE_ID });
    expect(result.data).not.toHaveProperty("assignmentId");
    expect(result.data).not.toHaveProperty("raterId");
  });
});
