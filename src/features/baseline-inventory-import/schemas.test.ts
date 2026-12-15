// Envanter setinden gelen soruların aktarımı: sütun başlığı soru metnidir, çok seçimli
// cevaplar virgülle yazılır, puanlanmayan sorular boş bırakılabilir.
import { describe, expect, it } from "vitest";

import { type InventoryQuestionWithOptionsRow, toInventoryItems, toQuestionRefs } from "./context";
import { processBaselineInventoryFile } from "./process";
import { toImportResponseRows } from "./save";
import { inventoryHeaderProblem, parseSelections } from "./schemas";
import { buildInventoryTemplateCsv } from "./template";

const SCORED = "Ekip içinde ne sıklıkla geri bildirim verirsin?";
const MULTIPLE = "Hangi konularda destek istersin? [İlk tercih]";
const OPTIONAL = "İkinci destek ihtiyacın nedir?";

function option(id: string, label: string, score: number | null, position: number) {
  return { id, label, score, position };
}

// Örnek sorular; gerçek envanterden alınmamıştır.
const questions: InventoryQuestionWithOptionsRow[] = [
  {
    id: "q1",
    position: 1,
    body: ` ${SCORED} `,
    competency_id: null,
    question_type: "multiple_choice",
    allow_multiple: false,
    question_options: [option("o-often", "Sık sık", 4.5, 1), option("o-rare", "Nadiren", 2, 2)],
  },
  {
    id: "q2",
    position: 2,
    body: MULTIPLE,
    competency_id: null,
    question_type: "multiple_choice",
    allow_multiple: true,
    question_options: [
      option("o-plan", "Planlama, önceliklendirme", null, 1),
      option("o-talk", "İletişim", null, 2),
      option("o-code", "Kod kalitesi", null, 3),
    ],
  },
  {
    id: "q3",
    position: 3,
    body: OPTIONAL,
    competency_id: null,
    question_type: "multiple_choice",
    allow_multiple: false,
    question_options: [option("o-a", "Mentorluk", null, 1), option("o-b", "Eğitim", null, 2)],
  },
];

const items = toInventoryItems(questions);
const refs = toQuestionRefs(questions);
const participants = [
  { id: "p-ayse", email: "ayse@example.com" },
  { id: "p-mehmet", email: "mehmet@example.com" },
  { id: "p-zeynep", email: "zeynep@example.com" },
];

function importCsv(rows: string[][], headers = ["Zaman damgası", "E-posta", SCORED, MULTIPLE, OPTIONAL]) {
  const csv = [headers, ...rows].map((cells) => cells.map((cell) => `"${cell}"`).join(",")).join("\r\n");
  return processBaselineInventoryFile(
    { name: "envanter.csv", bytes: new TextEncoder().encode(csv) },
    { periodId: "period-1", participants, items, questions: refs, existingParticipantIds: [] },
    "skip",
  );
}

describe("question set import", () => {
  it("uses the question text as the column for set questions and M + position for the others", () => {
    const manual = { ...questions[0], id: "q4", position: 4, competency_id: "c-a" };
    expect(toInventoryItems([...questions, manual]).map((item) => item.code)).toEqual([SCORED, MULTIPLE, OPTIONAL, "M4"]);
    expect(Object.keys(toQuestionRefs([...questions, manual]))).toEqual([SCORED, MULTIPLE, OPTIONAL, "M4"]);
  });

  it("reads a Google Forms export and writes several choices as option_ids", async () => {
    const result = await importCsv([
      ["1.12.2026 10:00", "ayse@example.com", "Sık sık", "Planlama, önceliklendirme, Kod kalitesi", "Eğitim"],
    ]);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.errors).toEqual([]);

    const [row] = result.rows;
    const written = toImportResponseRows(
      [{ rowNumber: row.rowNumber, data: row.data, cells: row.raw, importRowId: "ir-2" }],
      items,
      refs,
      new Map([["p-ayse", "a-1"]]),
    );
    const base = { assignment_id: "a-1", import_row_id: "ir-2", text_answer: null };
    expect(written).toEqual([
      { ...base, period_question_id: "q1", option_id: "o-often" },
      { ...base, period_question_id: "q2", option_id: null, option_ids: ["o-plan", "o-code"] },
      { ...base, period_question_id: "q3", option_id: "o-b" },
    ]);
  });

  it("accepts empty cells only in questions without scores", async () => {
    const result = await importCsv([
      ["", "ayse@example.com", "Nadiren", "", ""],
      ["", "mehmet@example.com", "", "İletişim", ""],
    ]);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.errors.map((issue) => [issue.rowNumber, issue.column])).toEqual([[3, SCORED]]);
    expect(result.rows.map((row) => row.rowNumber)).toEqual([2]);

    // Boş çok seçimli cevap boş dizi yazılır: "güncelle" eski cevabı siler.
    const [row] = result.rows;
    const written = toImportResponseRows(
      [{ rowNumber: 2, data: row.data, cells: {}, importRowId: "ir-2" }],
      items,
      refs,
      new Map([["p-ayse", "a-1"]]),
    );
    expect(written.map((answer) => [answer.option_id, answer.option_ids])).toEqual([
      ["o-rare", undefined],
      [null, []],
      [null, undefined],
    ]);
  });

  it("reports an unknown choice and a missing question column", async () => {
    const unknown = await importCsv([["", "ayse@example.com", "Nadiren", "İletişim, Uyku", ""]]);
    if (!unknown.ok) throw new Error(JSON.stringify(unknown.errors));
    expect(unknown.errors).toEqual([expect.objectContaining({ rowNumber: 2, column: MULTIPLE })]);

    const missing = await importCsv([["", "ayse@example.com", "Nadiren"]], ["Zaman damgası", "E-posta", SCORED]);
    expect(missing.ok).toBe(false);
    expect(missing.errors.map((issue) => issue.column)).toEqual([MULTIPLE, OPTIONAL]);
  });

  it("writes a template that the import accepts", async () => {
    const csv = buildInventoryTemplateCsv(items).replace("ornek.katilimci@example.com", "ayse@example.com");
    const result = await processBaselineInventoryFile(
      { name: "sablon.csv", bytes: new TextEncoder().encode(csv) },
      { periodId: "period-1", participants, items, questions: refs, existingParticipantIds: [] },
      "skip",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.errors).toEqual([]);
    expect(result.rows[0].data.selections).toEqual({ [MULTIPLE]: ["Planlama, önceliklendirme", "İletişim"] });
  });
});

describe("parseSelections", () => {
  it("ignores case and the space after a comma, and keeps each choice once", () => {
    expect(parseSelections("iletişim,KOD, İletişim", ["İletişim", "Kod"])).toEqual(["İletişim", "Kod"]);
  });

  it("finds the split that fits even when a longer choice starts the same way", () => {
    expect(parseSelections("A, B, C", ["A", "A, B", "B, C"])).toEqual(["A", "B, C"]);
  });

  it("does not guess when the cell can be split in two ways", () => {
    expect(parseSelections("A, B", ["A", "B", "A, B"])).toBe("ambiguous");
  });

  it("refuses text that the choices do not cover", () => {
    expect(parseSelections("A, X", ["A", "B"])).toBe("none");
  });

  it("stays fast on a very long cell", () => {
    expect(parseSelections(Array(5000).fill("A").join(", "), ["A", "A, A"])).toBe("ambiguous");
  });
});

describe("inventoryHeaderProblem", () => {
  it("stops the import when two columns cannot be told apart", () => {
    expect(inventoryHeaderProblem(items)).toBeNull();
    expect(inventoryHeaderProblem([...items, { ...items[0], code: SCORED.toLocaleUpperCase("tr") }])).not.toBeNull();
    expect(inventoryHeaderProblem([{ ...items[0], code: "e-posta" }])).not.toBeNull();
  });
});
