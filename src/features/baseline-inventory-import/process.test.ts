import { describe, expect, it } from "vitest";

import { processBaselineInventoryFile } from "./process";
import type { InventoryItem } from "./schemas";

// Örnek veri; gerçek kişi değildir.
const participants = [
  { id: "p-ayse", email: "ayse@example.com" },
  { id: "p-mehmet", email: "mehmet@example.com" },
  { id: "p-zeynep", email: "zeynep@example.com" },
];

const items: InventoryItem[] = [
  { code: "M1", competencyId: "c-iletisim", scored: true },
  { code: "M2", competencyId: "c-iletisim", scored: true },
  { code: "M3", competencyId: "c-sorumluluk", scored: true },
  { code: "M4", competencyId: "c-sorumluluk", scored: false },
];

function csvFile(lines: string[], name = "envanter.csv") {
  return { name, bytes: new TextEncoder().encode(lines.join("\r\n")) };
}

const header = "E-posta;M1;M2;M3;M4";

describe("processBaselineInventoryFile", () => {
  it("returns planned rows, errors, warnings and counts together", async () => {
    const result = await processBaselineInventoryFile(
      csvFile([
        header,
        "Ayse@Example.com ;4;5;3;Not",
        "mehmet@example.com;2;7;3;",
        "yok@example.com;3;3;3;",
        "ayse@example.com;1;1;1;",
        "zeynep@example.com;5;Değerlendiremiyorum;2;",
      ]),
      { periodId: null, participants, items, existingParticipantIds: ["p-zeynep"] },
      "update",
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => [row.rowNumber, row.action])).toEqual([
      [2, "create"],
      [6, "update"],
    ]);
    expect(result.errors.map((issue) => [issue.rowNumber, issue.column])).toEqual([
      [3, "M2"],
      [4, "E-posta"],
    ]);
    expect(result.warnings.map((issue) => issue.rowNumber)).toEqual([5]);
    // Boş puansız madde (M4) yalnızca listelenir, satırı hatalı yapmaz.
    expect(result.notes.map((issue) => [issue.rowNumber, issue.column, issue.severity])).toEqual([
      [3, "M4", "info"],
      [4, "M4", "info"],
      [5, "M4", "info"],
      [6, "M4", "info"],
    ]);
    expect(result.summary).toEqual({ totalRows: 5, created: 1, updated: 1, skipped: 1, failed: 2 });
  });

  it("keeps the raw cells and scores each competency", async () => {
    const result = await processBaselineInventoryFile(
      csvFile([header, "ayse@example.com;4;5;3;Açık cevap"]),
      { periodId: null, participants, items, existingParticipantIds: [] },
      "skip",
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const [row] = result.rows;
    expect(row.raw).toEqual({ "E-posta": "ayse@example.com", M1: "4", M2: "5", M3: "3", M4: "Açık cevap" });
    expect(row.data.texts).toEqual({ M4: "Açık cevap" });
    expect(row.competencyScores).toEqual([
      { competencyId: "c-iletisim", score: 4.5, answerCount: 2 },
      { competencyId: "c-sorumluluk", score: 3, answerCount: 1 },
    ]);
  });

  it("rejects the whole file when a template column is missing", async () => {
    const result = await processBaselineInventoryFile(
      csvFile(["E-posta;M1;M2;M4", "ayse@example.com;4;5;"]),
      { periodId: null, participants, items, existingParticipantIds: [] },
      "skip",
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      expect.objectContaining({ rowNumber: 1, column: "M3", severity: "error" }),
    ]);
  });
});

describe("processBaselineInventoryFile with question options", () => {
  const questions = {
    M1: { periodQuestionId: "q1", optionIdByScore: { 1: "o1", 2: "o2", 3: "o3", 4: "o4" } },
    M2: { periodQuestionId: "q2", optionIdByScore: { 1: "o1", 2: "o2", 3: "o3", 4: "o4", 5: "o5" } },
    M3: { periodQuestionId: "q3", optionIdByScore: { 1: "o1", 2: "o2", 3: "o3", 4: "o4", 5: "o5" } },
    M4: { periodQuestionId: "q4", optionIdByScore: {} },
  };

  it("fails a row whose score is not an option or whose text is too long", async () => {
    const result = await processBaselineInventoryFile(
      csvFile([header, "ayse@example.com;5;5;5;", `mehmet@example.com;1;1;1;${"a".repeat(601)}`]),
      { periodId: null, participants, items, existingParticipantIds: [], questions },
      "skip",
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.errors.map((issue) => [issue.rowNumber, issue.column])).toEqual([
      [2, "M1"],
      [3, "M4"],
    ]);
    expect(result.summary).toMatchObject({ created: 0, failed: 2 });
  });
});
