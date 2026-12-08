import { describe, expect, it } from "vitest";

import { ROUTING_MESSAGES } from "./messages";
import {
  DEFAULT_ORDER_VALUE,
  END_FORM_VALUE,
  routeFormSchema,
  toRouteChoice,
  toRouteValue,
} from "./schemas";

const QUESTION = "5eed3000-0000-4000-8000-000000000012";

describe("routeFormSchema (AC1)", () => {
  it("accepts the default order, 'Formu bitir' and a question id", () => {
    for (const value of [DEFAULT_ORDER_VALUE, END_FORM_VALUE, QUESTION]) {
      expect(routeFormSchema.safeParse({ targetQuestionId: value }).success).toBe(true);
    }
  });

  it("refuses anything else with a Turkish message", () => {
    const result = routeFormSchema.safeParse({ targetQuestionId: "q2" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(ROUTING_MESSAGES.invalidForm);
  });
});

describe("toRouteChoice / toRouteValue", () => {
  it("maps the form value to the two columns and back", () => {
    const cases = [
      [DEFAULT_ORDER_VALUE, { nextQuestionId: null, endsForm: false }],
      [END_FORM_VALUE, { nextQuestionId: null, endsForm: true }],
      [QUESTION, { nextQuestionId: QUESTION, endsForm: false }],
    ] as const;
    for (const [value, choice] of cases) {
      expect(toRouteChoice(value)).toEqual(choice);
      expect(toRouteValue(choice)).toBe(value);
    }
  });

  it("never writes a target together with 'Formu bitir' (database check)", () => {
    expect(toRouteChoice(END_FORM_VALUE).nextQuestionId).toBeNull();
  });
});
