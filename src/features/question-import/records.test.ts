import { describe, expect, it } from "vitest";

import type { ValidRow } from "@/lib/import/validate-rows";

import { buildImportRows, buildQuestionSavePlan, type BuildSavePlanInput } from "./records";
import type { QuestionRow } from "./schemas";

function row(rowNumber: number, data: Partial<QuestionRow>): ValidRow<QuestionRow> {
  return {
    rowNumber,
    data: {
      body: "Geri bildirim verir",
      questionType: "scale",
      competencyId: "c1",
      raterTypes: ["self"],
      options: [],
      ...data,
    },
  };
}

function ids() {
  let count = 0;
  return () => `id${++count}`;
}

const choice = row(5, {
  body: "Sunum yapar",
  questionType: "multiple_choice",
  competencyId: "c2",
  raterTypes: ["teammate", "member_to_mentor"],
  options: [
    { label: "Her zaman", score: 5 },
    { label: "Bazen", score: 3 },
  ],
});

function plan(input: Partial<BuildSavePlanInput>) {
  return buildQuestionSavePlan({
    periodId: "p1",
    saveToBank: false,
    rows: [],
    existingPositions: [],
    existingBank: [],
    userId: "u1",
    newId: ids(),
    ...input,
  });
}

describe("buildQuestionSavePlan", () => {
  it("adds period questions after the existing ones, with raterTypes and options", () => {
    const result = plan({
      existingPositions: [1, 4, 2],
      rows: [row(2, {}), choice, row(6, { body: "Neyi geliştirmeli?", questionType: "open_ended" })],
    });

    expect(result.bankQuestions).toEqual([]);
    expect(result.periodQuestions).toEqual([
      { id: "id1", period_id: "p1", bank_question_id: null, body: "Geri bildirim verir", competency_id: "c1", question_type: "scale", rater_types: ["self"], position: 5 },
      { id: "id2", period_id: "p1", bank_question_id: null, body: "Sunum yapar", competency_id: "c2", question_type: "multiple_choice", rater_types: ["teammate", "member_to_mentor"], position: 6 },
      { id: "id3", period_id: "p1", bank_question_id: null, body: "Neyi geliştirmeli?", competency_id: "c1", question_type: "open_ended", rater_types: ["self"], position: 7 },
    ]);
    expect(result.options).toEqual([
      // Scale: 1–5, like a question added by hand (US 1.2.1). Open-ended: none.
      ...[1, 2, 3, 4, 5].map((score) => ({ period_question_id: "id1", label: String(score), score, position: score })),
      { period_question_id: "id2", label: "Her zaman", score: 5, position: 1 },
      { period_question_id: "id2", label: "Bazen", score: 3, position: 2 },
    ]);
  });

  it("starts at position 1 in an empty period", () => {
    expect(plan({ rows: [row(2, {})] }).periodQuestions[0].position).toBe(1);
  });

  it("writes only bank questions when there is no period", () => {
    const result = plan({ periodId: null, rows: [row(2, {}), choice] });

    expect(result.periodQuestions).toEqual([]);
    expect(result.options).toEqual([]);
    expect(result.bankQuestions).toEqual([
      { id: "id1", body: "Geri bildirim verir", competency_id: "c1", question_type: "scale", rater_types: ["self"], options: [], created_by: "u1" },
      {
        id: "id2",
        body: "Sunum yapar",
        competency_id: "c2",
        question_type: "multiple_choice",
        rater_types: ["teammate", "member_to_mentor"],
        options: [
          { label: "Her zaman", score: 5 },
          { label: "Bazen", score: 3 },
        ],
        created_by: "u1",
      },
    ]);
  });

  it("links period questions to the bank and reuses a bank question that is already there", () => {
    const result = plan({
      saveToBank: true,
      rows: [row(2, { body: "geri bildirim verir." }), choice],
      existingBank: [{ id: "bank-old", body: "Geri bildirim verir", competencyId: "c1" }],
    });

    expect(result.bankQuestions.map((question) => question.id)).toEqual(["id2"]);
    expect(result.periodQuestions.map((question) => [question.id, question.bank_question_id])).toEqual([
      ["id1", "bank-old"],
      ["id3", "id2"],
    ]);
  });

  it("makes real unique ids by default", () => {
    const result = plan({ newId: undefined, rows: [row(2, {}), row(3, {})] });
    const [first, second] = result.periodQuestions.map((question) => question.id);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(first).not.toBe(second);
  });
});

describe("buildImportRows", () => {
  const sourceRows = [
    { rowNumber: 2, cells: { "Soru metni": "A" } },
    { rowNumber: 3, cells: { "Soru metni": "B" } },
    { rowNumber: 4, cells: { "Soru metni": "C" } },
  ];

  it("writes one row per problem row with its status and cells", () => {
    const rows = buildImportRows(
      "imp1",
      [
        { rowNumber: 4, column: "Soru metni", message: "tekrar", severity: "warning" },
        { rowNumber: 2, column: "Yetkinlik", message: "yok", severity: "error", problem: "unmatched" },
        { rowNumber: 3, column: "Yetkinlik", message: "yok", severity: "error", problem: "unmatched" },
        { rowNumber: 3, column: "Soru türü", message: "geçersiz", severity: "error", problem: "invalid" },
        { rowNumber: null, column: null, message: "dosya", severity: "error" },
        { rowNumber: 2, column: "Seçenekler", message: "boş", severity: "info" },
      ],
      sourceRows,
    );

    expect(rows).toEqual([
      { import_id: "imp1", row_number: 2, status: "unmatched", raw: { "Soru metni": "A" }, issues: [{ column: "Yetkinlik", message: "yok" }] },
      {
        import_id: "imp1",
        row_number: 3,
        status: "invalid",
        raw: { "Soru metni": "B" },
        issues: [
          { column: "Yetkinlik", message: "yok" },
          { column: "Soru türü", message: "geçersiz" },
        ],
      },
      { import_id: "imp1", row_number: 4, status: "skipped", raw: { "Soru metni": "C" }, issues: [{ column: "Soru metni", message: "tekrar" }] },
    ]);
  });
});
