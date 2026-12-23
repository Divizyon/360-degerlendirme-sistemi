import { describe, expect, it } from "vitest";

import { hasMissingScore, unscoredSendBlocker } from "./sprint-wizard-scores";

describe("hasMissingScore", () => {
  it("flags a multiple choice question with an unscored option", () => {
    expect(hasMissingScore("multiple_choice", ["Nadiren", "Bazen"])).toBe(true);
    expect(hasMissingScore("multiple_choice", [{ label: "Evet", score: 5 }, { label: "Hayır", score: null }])).toBe(true);
  });

  it("passes a fully scored one and the other question types", () => {
    expect(hasMissingScore("multiple_choice", [{ label: "Evet", score: 5 }, { label: "Hayır", score: 1 }])).toBe(false);
    expect(hasMissingScore("scale", null)).toBe(false);
    expect(hasMissingScore("open_ended", null)).toBe(false);
  });
});

describe("unscoredSendBlocker", () => {
  const pool = [
    { id: "a", body: "Puansız soru", missingScore: true },
    { id: "b", body: "Puanlı soru", missingScore: false },
  ];

  it("names the unscored question the periods would get", () => {
    expect(unscoredSendBlocker(pool, ["a", "b"])).toContain("«Puansız soru»");
  });

  it("is null when the unscored question is not asked", () => {
    expect(unscoredSendBlocker(pool, ["b"])).toBeNull();
  });
});
