import { describe, expect, it } from "vitest";

import { processBaselineInventoryFile } from "./process";
import { type InventoryItem, inventoryHeaderProblem } from "./schemas";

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
    M1: { periodQuestionId: "q1", optionIdByScore: { 1: "o1", 2: "o2", 3: "o3", 4: "o4" }, optionIdByLabel: {} },
    M2: { periodQuestionId: "q2", optionIdByScore: { 1: "o1", 2: "o2", 3: "o3", 4: "o4", 5: "o5" }, optionIdByLabel: {} },
    M3: { periodQuestionId: "q3", optionIdByScore: { 1: "o1", 2: "o2", 3: "o3", 4: "o4", 5: "o5" }, optionIdByLabel: {} },
    M4: { periodQuestionId: "q4", optionIdByScore: {}, optionIdByLabel: {} },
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

describe("processBaselineInventoryFile with multiple choice items", () => {
  const choiceItems: InventoryItem[] = [
    { code: "M1", competencyId: "c-a", scored: false, choices: [{ label: "Evet", score: 5 }, { label: "Hayır", score: 1 }] },
  ];

  it("accepts an option name in any case and scores it from the option", async () => {
    const result = await processBaselineInventoryFile(
      csvFile(["E-posta;M1", "ayse@example.com;evet", "mehmet@example.com;Belki"]),
      { periodId: null, participants, items: choiceItems, existingParticipantIds: [] },
      "skip",
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows).toEqual([
      expect.objectContaining({
        rowNumber: 2,
        data: expect.objectContaining({ choices: { M1: "Evet" } }),
        competencyScores: [{ competencyId: "c-a", score: 5, answerCount: 1 }],
      }),
    ]);
    expect(result.errors).toEqual([expect.objectContaining({ rowNumber: 3, column: "M1" })]);
  });
});

describe("processBaselineInventoryFile with an invalid first row", () => {
  it("skips a later row of the same participant with a warning", async () => {
    const result = await processBaselineInventoryFile(
      csvFile([header, "ayse@example.com;9;4;4;", "AYSE@example.com;4;4;4;", "mehmet@example.com;4;4;4;"]),
      { periodId: null, participants, items, existingParticipantIds: [] },
      "skip",
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => row.rowNumber)).toEqual([4]);
    expect(result.warnings).toEqual([
      expect.objectContaining({ rowNumber: 3, message: expect.stringContaining("2. satırı hatalı") }),
    ]);
  });
});

describe("processBaselineInventoryFile with a Google Forms export", () => {
  // Forms başlık olarak soru metnini yazar; tablo (ızgara) sorusunun her satırı
  // "Soru [Satır]" biçiminde ayrı sütundur. Örnek sorular gerçek formdan değildir.
  const formItems: InventoryItem[] = [
    { code: "Kendi işin [Görevi baştan sona teslim etmek]", competencyId: "c-a", scored: false, choices: [
      { label: "Yalnız yapabilirim", score: 4 },
      { label: "Destekle yapabilirim", score: 2 },
    ] },
    { code: "Daha önce hiç yapmadığın ama denemek istediğin iş hangisi?", competencyId: "c-a", scored: false },
  ];

  it("matches question text headers, ignores the timestamp column and keeps open answers", async () => {
    const result = await processBaselineInventoryFile(
      csvFile([
        `Zaman damgası;E-posta;KENDİ İŞİN [Görevi baştan sona teslim etmek];Daha önce hiç yapmadığın ama denemek istediğin iş hangisi?`,
        "12.12.2026 10:00;ayse@example.com;yalnız yapabilirim;Veri analizi",
      ]),
      { periodId: null, participants, items: formItems, existingParticipantIds: [] },
      "skip",
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows).toEqual([
      expect.objectContaining({
        rowNumber: 2,
        data: {
          participantId: "p-ayse",
          scores: {},
          choices: { "Kendi işin [Görevi baştan sona teslim etmek]": "Yalnız yapabilirim" },
          texts: { "Daha önce hiç yapmadığın ama denemek istediğin iş hangisi?": "Veri analizi" },
        },
      }),
    ]);
    expect(result.errors).toEqual([]);
  });
});

describe("processBaselineInventoryFile with an optional single choice question", () => {
  // Büşra, 8 Aralık: "Varsa, başka hangi konuda desteğe ihtiyacın var?" isteğe bağlı.
  const support: InventoryItem[] = [
    { code: "İlk haftalarda en çok hangi konuda desteğe ihtiyacın var?", competencyId: "c-a", scored: false, choices: [
      { label: "Git", score: null },
      { label: "Test", score: null },
    ] },
    { code: "Varsa, başka hangi konuda desteğe ihtiyacın var?", competencyId: "c-a", scored: false, choices: [
      { label: "Git", score: null },
      { label: "Test", score: null },
    ] },
  ];

  it("imports an empty choice cell as no answer and lists it as optional", async () => {
    const result = await processBaselineInventoryFile(
      csvFile([`E-posta;${support[0]?.code};${support[1]?.code}`, "ayse@example.com;Git;"]),
      { periodId: null, participants, items: support, existingParticipantIds: [] },
      "skip",
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.errors).toEqual([]);
    expect(result.rows.map((row) => row.data.choices)).toEqual([{ [support[0]?.code ?? ""]: "Git" }]);
    expect(result.notes).toEqual([
      expect.objectContaining({ rowNumber: 2, column: support[1]?.code, severity: "info", missing: "optional" }),
    ]);
  });
});

describe("inventoryHeaderProblem", () => {
  it("stops the import when two questions share a text or one is named like the e-mail column", () => {
    const same = (code: string): InventoryItem => ({ code, competencyId: "c", scored: true });

    expect(inventoryHeaderProblem([same("Soru A"), same("Soru B")])).toBeNull();
    expect(inventoryHeaderProblem([same("Soru A"), same(" soru a"), same("E-posta")])).toBe(
      'Dönemde aynı metne sahip sorular var; dosyadaki sütunlar eşleştirilemez:  soru a, E-posta. Soru metinleri birbirinden farklı olmalı.',
    );
  });
});
