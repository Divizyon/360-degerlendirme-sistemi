import { describe, expect, it } from "vitest";

import { checkWeightsEditable, isDraftPeriod, WEIGHT_RULE_MESSAGES, weightsSaveRecalculates } from "./rules";

describe("checkWeightsEditable (karar #90, Efe rev25)", () => {
  it.each([null, "", "draft", "calculated", "unpublished"])("allows changes before publishing (%j)", (resultStatus) => {
    expect(checkWeightsEditable(resultStatus)).toEqual({ ok: true });
  });

  it("locks the weights once the results are published", () => {
    expect(checkWeightsEditable("published")).toEqual({ ok: false, message: WEIGHT_RULE_MESSAGES.locked });
    expect(WEIGHT_RULE_MESSAGES.locked).toBe("Sonuçlar yayımlandı, ağırlıklar kilitli.");
  });
});

describe("isDraftPeriod / weightsSaveRecalculates", () => {
  it("only a draft period skips the recalculation note", () => {
    expect(isDraftPeriod("draft")).toBe(true);
    expect(weightsSaveRecalculates("draft")).toBe(false);
    expect(weightsSaveRecalculates("active")).toBe(true);
    expect(weightsSaveRecalculates("closed")).toBe(true);
    expect(isDraftPeriod("DRAFT")).toBe(false);
  });
});
