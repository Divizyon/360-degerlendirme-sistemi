import { describe, expect, it } from "vitest";

import { MAX_PREVIEW_ROWS, toQuestionPreviewView } from "./preview-view";
import type { QuestionImportPreview } from "./process";

const competencies = [{ id: "c-iletisim", name: "İletişim" }];

const row = (rowNumber: number) => ({
  rowNumber,
  data: {
    body: `Soru ${rowNumber}`,
    questionType: "multiple_choice" as const,
    competencyId: "c-iletisim",
    raterTypes: ["self" as const, "member_to_program_team" as const],
    options: [
      { label: "Her zaman", score: 5 },
      { label: "Bazen", score: 3 },
    ],
  },
});

describe("toQuestionPreviewView", () => {
  it("shows Turkish labels and counts errors per row", () => {
    const preview: QuestionImportPreview = {
      ok: true,
      totalRows: 4,
      rows: [row(2)],
      errors: [
        { rowNumber: 3, column: "Soru türü", message: "a", severity: "error" },
        { rowNumber: 3, column: "Yetkinlik", message: "b", severity: "error" },
      ],
      warnings: [{ rowNumber: 4, column: "Soru metni", message: "c", severity: "warning" }],
      sourceRows: [],
    };

    const view = toQuestionPreviewView(preview, competencies);

    expect(view).toMatchObject({ totalRows: 4, addCount: 1, errorRowCount: 1, skippedCount: 1 });
    expect(view.rows).toEqual([
      {
        rowNumber: 2,
        body: "Soru 2",
        questionType: "Çoktan seçmeli",
        competency: "İletişim",
        raterTypes: ["Öz", "Üye → Program yürütücüsü"],
        options: ["Her zaman (5)", "Bazen (3)"],
      },
    ]);
    expect(view.issues.totalCount).toBe(3);
  });

  it("draws at most MAX_PREVIEW_ROWS rows but counts all of them", () => {
    const rows = Array.from({ length: MAX_PREVIEW_ROWS + 5 }, (_, index) => row(index + 2));
    const view = toQuestionPreviewView({ ok: true, totalRows: rows.length, rows, errors: [], warnings: [], sourceRows: [] }, competencies);

    expect(view.addCount).toBe(MAX_PREVIEW_ROWS + 5);
    expect(view.rows).toHaveLength(MAX_PREVIEW_ROWS);
    expect(view.issues.csv).toBeNull();
  });

  it("shows only the file problem when the file could not be read", () => {
    const view = toQuestionPreviewView(
      { ok: false, errors: [{ rowNumber: null, column: null, message: "Dosya boş.", severity: "error" }] },
      competencies,
    );

    expect(view).toMatchObject({ totalRows: 0, addCount: 0, rows: [] });
    expect(view.issues.rows.map((issue) => issue.message)).toEqual(["Dosya boş."]);
  });
});
