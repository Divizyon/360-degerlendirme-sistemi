import { describe, expect, it } from "vitest";

import type { MyFeedbackPageData } from "@/features/my-feedback/load-my-feedback";

import { mergeFeedback } from "./merge-feedback";

const part = (id: string, overallScore: number | null, score: number | null, texts: string[]): MyFeedbackPageData => ({
  periods: [{ id, label: id }],
  selectedPeriod: { id, label: id },
  hasFeedback: texts.length > 0,
  overallScore,
  competencies: [{ competencyId: "c1", name: "İletişim", score }],
  comments: texts.map((text) => ({ text, kind: "strength" })),
});

describe("mergeFeedback", () => {
  it("averages the teams' scores, leaves missing ones out and mixes the comments", () => {
    const merged = mergeFeedback(
      [part("a", 4, 3, ["Çok net", "Aynı"]), part("b", 3, null, ["Bazen geç"]), part("c", null, null, [])],
      "Sprint 1 · Tüm ekipler",
    );
    expect(merged.selectedPeriod).toEqual({ id: "a", label: "Sprint 1 · Tüm ekipler" });
    expect(merged.overallScore).toBe(3.5);
    expect(merged.competencies).toEqual([{ competencyId: "c1", name: "İletişim", score: 3 }]);
    expect(merged.comments.map((comment) => comment.text)).toEqual(["Aynı", "Bazen geç", "Çok net"]);
    expect(merged.hasFeedback).toBe(true);
  });

  it("has no score when no team has one", () => {
    const merged = mergeFeedback([part("a", null, null, [])], "x");
    expect(merged).toMatchObject({ overallScore: null, hasFeedback: false });
  });
});
