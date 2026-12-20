import { describe, expect, it } from "vitest";

import { countQuestionsByPeriod, questionSetLabel } from "./question-set";

describe("question set size on Genel bakış (Efe, 21 Ara)", () => {
  it("says one number when every evaluation has the same set, a range otherwise", () => {
    expect(questionSetLabel([13, 13, 13])).toBe("13 soru");
    expect(questionSetLabel([13, 15, 14])).toBe("13–15 soru");
    expect(questionSetLabel([])).toBeNull();
  });

  it("counts questions per given period, zero for a period without questions, ignoring others", () => {
    const rows = [{ period_id: "a" }, { period_id: "a" }, { period_id: "b" }, { period_id: "x" }];
    expect(countQuestionsByPeriod(["a", "b", "c"], rows)).toEqual([2, 1, 0]);
  });
});
