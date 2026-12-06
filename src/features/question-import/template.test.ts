import { describe, expect, it } from "vitest";

import { readCsv } from "@/lib/import/read-file";
import { validateRows } from "@/lib/import/validate-rows";

import { createQuestionRowSchema, QUESTION_IMPORT_COLUMNS, QUESTION_IMPORT_LIMITS } from "./schemas";
import { buildQuestionTemplateCsv } from "./template";

describe("question template", () => {
  it("can be uploaded as it is and passes validation", () => {
    const csv = buildQuestionTemplateCsv("Sorumluluk");
    const read = readCsv(new TextEncoder().encode(csv), QUESTION_IMPORT_LIMITS);
    if (!read.ok) throw new Error(JSON.stringify(read.issues));

    expect(read.table.headers).toEqual(["Soru metni", "Soru türü", "Yetkinlik", "İlişkiler", "Seçenekler"]);

    const result = validateRows(
      read.table,
      QUESTION_IMPORT_COLUMNS,
      createQuestionRowSchema([{ id: "c1", name: "Sorumluluk" }]),
    );

    // Only "info" notes may remain: scale and open-ended rows leave "Seçenekler" empty.
    expect(result.issues.filter((issue) => issue.severity !== "info")).toEqual([]);
    expect(result.valid.map((row) => [row.rowNumber, row.data.questionType])).toEqual([
      [2, "scale"],
      [3, "multiple_choice"],
      [4, "open_ended"],
    ]);
    expect(result.valid[1].data.options).toHaveLength(5);
  });
});
