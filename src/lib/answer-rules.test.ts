import { describe, expect, it } from "vitest";

import {
  ANSWER_TEXT_MESSAGES,
  checkAnswerText,
  countCharacters,
  OPEN_ENDED_MAX_LENGTH,
} from "./answer-rules";

describe("checkAnswerText (AC5)", () => {
  it("limit is 600", () => {
    expect(OPEN_ENDED_MAX_LENGTH).toBe(600);
  });

  it.each([1, 599, 600])("accepts an open ended answer of %i characters", (length) => {
    expect(checkAnswerText("open_ended", "a".repeat(length))).toEqual({
      ok: true,
      text: "a".repeat(length),
    });
  });

  it.each([601, 2000])("refuses an open ended answer of %i characters", (length) => {
    expect(checkAnswerText("open_ended", "a".repeat(length))).toEqual({
      ok: false,
      message: ANSWER_TEXT_MESSAGES.tooLong,
    });
  });

  it("does not count spaces at the start and end, and drops them", () => {
    expect(checkAnswerText("open_ended", `   ${"a".repeat(600)}\n `)).toEqual({
      ok: true,
      text: "a".repeat(600),
    });
  });

  it("counts characters like the database (an emoji is one)", () => {
    const answer = "🙂".repeat(600);
    expect(answer.length).toBe(1200);
    expect(countCharacters(answer)).toBe(600);
    expect(checkAnswerText("open_ended", answer).ok).toBe(true);
    expect(checkAnswerText("open_ended", `${answer}a`).ok).toBe(false);
  });

  it.each([null, undefined, "", "   "])("treats %j as no text", (text) => {
    expect(checkAnswerText("open_ended", text)).toEqual({ ok: true, text: null });
    expect(checkAnswerText("scale", text)).toEqual({ ok: true, text: null });
  });

  it.each(["scale", "multiple_choice"] as const)("refuses text on a %s question", (type) => {
    expect(checkAnswerText(type, "Yorum")).toEqual({
      ok: false,
      message: ANSWER_TEXT_MESSAGES.notAllowed,
    });
  });

  it("leaves true_false as it is", () => {
    expect(checkAnswerText("true_false", "x")).toEqual({ ok: true, text: "x" });
  });
});
