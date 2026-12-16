import { describe, expect, it } from "vitest";

import {
  BACK_TO_TASKS_LABEL,
  NEXT_EVALUATION_LABEL,
  submittedNextStep,
} from "./evaluation-submitted";

describe("submittedNextStep", () => {
  it("opens the next waiting evaluation directly (AC2)", () => {
    expect(submittedNextStep("a1000000-0000-4000-8000-000000000000")).toEqual({
      href: "/degerlendirmeler/a1000000-0000-4000-8000-000000000000",
      label: NEXT_EVALUATION_LABEL,
    });
  });

  it("goes back to the task list with its own label when nothing is waiting (AC3)", () => {
    expect(submittedNextStep(null)).toEqual({
      href: "/degerlendirmelerim",
      label: BACK_TO_TASKS_LABEL,
    });
    expect(NEXT_EVALUATION_LABEL).not.toBe(BACK_TO_TASKS_LABEL);
  });
});
