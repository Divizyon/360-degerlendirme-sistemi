import { describe, expect, it } from "vitest";

import { SCALE_OPTIONS } from "./evaluation-scale-picker";

describe("SCALE_OPTIONS", () => {
  it("defines the five ordered scale scores and their labels", () => {
    expect(SCALE_OPTIONS).toEqual([
      { score: 1, label: "Hiç katılmıyorum" },
      { score: 2, label: "Katılmıyorum" },
      { score: 3, label: "Kararsızım" },
      { score: 4, label: "Katılıyorum" },
      { score: 5, label: "Tamamen katılıyorum" },
    ]);
  });
});
