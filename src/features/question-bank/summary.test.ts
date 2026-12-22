import { describe, expect, it } from "vitest";

import type { BankQuestionView } from "./question-bank";
import { EDITABLE_QUESTION_TYPES, QUESTION_TYPE_LABELS } from "./schemas";
import {
  buildCompetencyColorMap,
  buildCompetencyDistribution,
  buildQuestionTypeDistribution,
  countUsagePerQuestion,
} from "./summary";

function makeQuestion(overrides: Partial<BankQuestionView> = {}): BankQuestionView {
  return {
    id: "q1",
    body: "Örnek soru",
    competencyName: "İletişim",
    questionType: "scale",
    questionTypeLabel: "Ölçek (1–5)",
    relationLabels: ["Akran"],
    optionLabels: [],
    isArchived: false,
    ...overrides,
  };
}

describe("countUsagePerQuestion", () => {
  it("counts distinct periods per bank question", () => {
    const counts = countUsagePerQuestion([
      { bankQuestionId: "q1", periodId: "p1" },
      { bankQuestionId: "q1", periodId: "p1" },
      { bankQuestionId: "q1", periodId: "p2" },
      { bankQuestionId: "q2", periodId: "p1" },
    ]);
    expect(counts).toEqual({ q1: 2, q2: 1 });
  });
});

describe("buildCompetencyDistribution", () => {
  it("groups and sorts competencies descending by count", () => {
    const questions = [
      makeQuestion({ id: "1", competencyName: "İletişim" }),
      makeQuestion({ id: "2", competencyName: "İş birliği" }),
      makeQuestion({ id: "3", competencyName: "İletişim" }),
    ];
    const dist = buildCompetencyDistribution(questions);
    expect(dist.map((d) => [d.name, d.count])).toEqual([
      ["İletişim", 2],
      ["İş birliği", 1],
    ]);
  });
});

describe("buildCompetencyColorMap", () => {
  it("assigns stable token colors for competencies", () => {
    const map = buildCompetencyColorMap(
      [
        { id: "c1", name: "İletişim", isActive: true },
        { id: "c2", name: "İş birliği", isActive: true },
      ],
      [],
    );
    expect(map["İletişim"]).toBeTruthy();
    expect(map["İş birliği"]).toBeTruthy();
    expect(map["İletişim"]).not.toBe(map["İş birliği"]);
  });
});

describe("buildQuestionTypeDistribution", () => {
  it("returns every type the form offers, zeros included, with counts and percentages", () => {
    const questions = [
      makeQuestion({ id: "1", questionType: "scale" }),
      makeQuestion({ id: "2", questionType: "scale" }),
      makeQuestion({ id: "3", questionType: "open_ended" }),
    ];
    const dist = buildQuestionTypeDistribution(questions);
    expect(dist.map((d) => [d.type, d.count, d.percent])).toEqual([
      ["scale", 2, 67],
      ["multiple_choice", 0, 0],
      ["open_ended", 1, 33],
    ]);
  });

  it("follows EDITABLE_QUESTION_TYPES and its labels; Doğru / yanlış is not a row (Efe, 21 Ara)", () => {
    const dist = buildQuestionTypeDistribution([makeQuestion({ questionType: "multiple_choice" })]);
    expect(dist.map((d) => d.type)).toEqual([...EDITABLE_QUESTION_TYPES]);
    expect(dist.some((d) => d.type === "true_false")).toBe(false);
    expect(dist.find((d) => d.type === "multiple_choice")).toMatchObject({
      label: QUESTION_TYPE_LABELS.multiple_choice,
      count: 1,
      percent: 100,
    });
  });
});
