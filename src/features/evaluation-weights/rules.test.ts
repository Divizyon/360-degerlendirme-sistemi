import { describe, expect, it } from "vitest";

import { checkWeightsEditable, WEIGHT_RULE_MESSAGES } from "./rules";

describe("checkWeightsEditable (AC6)", () => {
  it("allows changes in a draft period", () => {
    expect(checkWeightsEditable("draft")).toEqual({ ok: true });
  });

  it.each(["active", "closed", "", "DRAFT"])("blocks changes when the status is %j", (status) => {
    expect(checkWeightsEditable(status)).toEqual({
      ok: false,
      message: WEIGHT_RULE_MESSAGES.notDraft,
    });
  });

  it("uses a Turkish message", () => {
    expect(WEIGHT_RULE_MESSAGES.notDraft).toBe(
      "Ağırlıklar yalnızca taslak dönemde değiştirilebilir."
    );
  });
});
