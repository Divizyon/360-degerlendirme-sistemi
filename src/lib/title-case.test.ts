import { describe, expect, it } from "vitest";

import { titleCaseTr } from "./title-case";

describe("titleCaseTr", () => {
  it("capitalises every word with Turkish letters, joining words aside", () => {
    expect(titleCaseTr("ilerleme anketi")).toBe("İlerleme Anketi");
    expect(titleCaseTr("sorular ve ışık")).toBe("Sorular ve Işık");
    expect(titleCaseTr("360° değerlendirme")).toBe("360° Değerlendirme");
  });
});
