import { describe, expect, it } from "vitest";

import type { BankCompetency, BankQuestionView } from "./question-bank";
import {
  buildCompetencyColorMap,
  buildCompetencyDistribution,
  buildQuestionTypeDistribution,
  countUsagePerQuestion,
  findLowCompetencies,
  findMostUsedQuestion,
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

describe("findMostUsedQuestion", () => {
  it("returns the highest-usage question when usage > 0", () => {
    const questions = [
      makeQuestion({ id: "q1", body: "Soru 1" }),
      makeQuestion({ id: "q2", body: "Soru 2" }),
    ];
    expect(findMostUsedQuestion(questions, { q1: 2, q2: 5 })).toEqual({ body: "Soru 2", count: 5 });
    expect(findMostUsedQuestion(questions, {})).toBeNull();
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
  it("always returns the 3 core question types with counts and percentages", () => {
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
});

describe("findLowCompetencies", () => {
  it("returns only active competencies with <= 1 question", () => {
    const competencies: BankCompetency[] = [
      { id: "c1", name: "İletişim", isActive: true },
      { id: "c2", name: "Geri bildirim", isActive: true },
      { id: "c3", name: "Eski yetkinlik", isActive: false },
    ];
    const questions = [
      makeQuestion({ id: "1", competencyName: "İletişim" }),
      makeQuestion({ id: "2", competencyName: "İletişim" }),
      makeQuestion({ id: "3", competencyName: "Geri bildirim" }),
    ];
    expect(findLowCompetencies(competencies, questions)).toEqual([{ name: "Geri bildirim", count: 1 }]);
  });
});
