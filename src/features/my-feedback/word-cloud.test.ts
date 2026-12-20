import { describe, expect, it } from "vitest";

import { topWords } from "./word-cloud";

describe("topWords", () => {
  it("sık kelimeleri sayar, kısa ve sık bağlaçları atar", () => {
    const words = topWords(["İletişimi çok güçlü, iletişimi açık.", "Güçlü bir planlama ve iletişimi var."]);
    expect(words[0]).toEqual({ word: "iletişimi", count: 3 });
    expect(words.find((w) => w.word === "güçlü")?.count).toBe(2);
    expect(words.some((w) => w.word === "çok" || w.word === "bir" || w.word === "ve")).toBe(false);
  });

  it("yorum yoksa boş döner ve sınırı uygular", () => {
    expect(topWords([])).toEqual([]);
    expect(topWords(["alfa beta gama delta"], 2)).toHaveLength(2);
  });
});
