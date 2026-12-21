import { describe, expect, it } from "vitest";

import { questionSetLabel } from "./question-set";

describe("question set size on Genel bakış (Efe, 21 Ara)", () => {
  it("says one number when every evaluation has the same set, a range otherwise", () => {
    expect(questionSetLabel([13, 13, 13])).toBe("13 soru");
    expect(questionSetLabel([13, 15, 14])).toBe("13–15 soru");
    expect(questionSetLabel([])).toBeNull();
  });

  it("leaves out periods without questions (inceleme K-2)", () => {
    expect(questionSetLabel([0, 13, 15])).toBe("13–15 soru");
    expect(questionSetLabel([13, 0])).toBe("13 soru");
    expect(questionSetLabel([0, 0])).toBeNull();
  });
});
