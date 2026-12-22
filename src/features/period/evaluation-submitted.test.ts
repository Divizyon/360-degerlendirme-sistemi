import { describe, expect, it } from "vitest";

import { BACK_TO_TASKS_LABEL, resolveFormReturn } from "@/features/evaluation/form-return";

import {
  NEXT_EVALUATION_LABEL,
  submittedMessage,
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

  it("keeps the way back to the given-feedback tab, also over the next evaluation", () => {
    const back = resolveFormReturn("/geri-bildirimler?gorunum=verilen&durum=draft", "program_ekibi");
    expect(submittedNextStep(null, back)).toEqual(back);
    const next = new URL(submittedNextStep("a1", back).href, "http://localhost");
    expect(next.pathname).toBe("/degerlendirmeler/a1");
    expect(next.searchParams.get("geri")).toBe(back.href);
  });
});

describe("submittedMessage", () => {
  it("says how many forms are left, or that none is waiting", () => {
    expect(submittedMessage(2)).toBe("Gönderildi, 2 form kaldı");
    expect(submittedMessage(0)).toBe("Gönderildi, bekleyen formun kalmadı");
    expect(submittedMessage(null)).toBe("Değerlendirmen gönderildi.");
  });
});
