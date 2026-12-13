import { describe, expect, it } from "vitest";

import type { InventoryItem } from "@/features/baseline-inventory-import/schemas";
import { checkImportFile } from "@/lib/import/check-file";

import {
  ANONYMOUS_ALREADY_IMPORTED,
  ANONYMOUS_NOT_CHECKED,
  importedAnonymousKeys,
  PERIOD_NOT_DRAFT,
  type PeerImportContext,
  peerSpec,
  periodBlockMessage,
  planPeerImport,
  RESULTS_PUBLISHED,
} from "./process";
import { ambiguousQuestions, SELF_RATING_MESSAGE } from "./schemas";

// Örnek veri; gerçek kişi değildir. Sorular test döneminin sorularını temsil eder.
const Q1 = "Ekip içinde açık iletişim kurar.";
const Q2 = "Sorumluluk alır.";
const Q3 = "Yorum";

const items: InventoryItem[] = [
  { code: Q1, competencyId: "c-iletisim", scored: true },
  { code: Q2, competencyId: "c-sorumluluk", scored: true },
  { code: Q3, competencyId: "c-sorumluluk", scored: false },
];

const scale = { 1: "o1", 2: "o2", 3: "o3", 4: "o4", 5: "o5" };

const context: PeerImportContext = {
  period: { id: "period-peer", status: "draft", resultsPublished: false },
  participants: [
    { id: "p-ayse", email: "ayse@example.com" },
    { id: "p-mehmet", email: "mehmet@example.com" },
    { id: "p-zeynep", email: "zeynep@example.com" },
  ],
  items,
  questions: {
    [Q1]: { periodQuestionId: "q1", optionIdByScore: scale, optionIdByLabel: {} },
    [Q2]: { periodQuestionId: "q2", optionIdByScore: { 1: "p1", 2: "p2", 3: "p3", 4: "p4" }, optionIdByLabel: {} },
    [Q3]: { periodQuestionId: "q3", optionIdByScore: {}, optionIdByLabel: {} },
  },
  assignments: [{ id: "a-done", rater_id: "p-zeynep", ratee_id: "p-ayse", status: "completed" }],
  importedAnonymousKeys: new Set(),
};

const header = `Zaman damgası;Değerlendirilen (e-posta);Değerlendiren (e-posta);${Q1};${Q2};${Q3}`;

function csvFile(lines: string[]) {
  return { name: "akran.csv", bytes: new TextEncoder().encode(lines.join("\r\n")) };
}

async function plan(lines: string[], mode: "skip" | "update" = "skip", ctx = context) {
  return planPeerImport(await checkImportFile(csvFile(lines), peerSpec(ctx)), ctx, mode);
}

describe("planPeerImport", () => {
  it("imports the two-row test file: one rater known, one anonymous", async () => {
    const result = await plan([
      header,
      "12.12.2026 14:05;ayse@example.com;Mehmet@Example.com ;4;4;Toplantılarda çok yardımcı oldu.",
      "12.12.2026 14:20;ayse@example.com;;3;4;",
    ]);

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => [row.rowNumber, row.action, row.data.raterId])).toEqual([
      [2, "create", "p-mehmet"],
      [3, "create", null],
    ]);
    expect(result.rows[0]?.data).toMatchObject({ rateeId: "p-ayse", scores: { [Q1]: 4, [Q2]: 4 }, texts: { [Q3]: "Toplantılarda çok yardımcı oldu." } });
    expect(result.summary).toEqual({ totalRows: 2, created: 2, updated: 0, anonymous: 1, skipped: 0, failed: 0 });
  });

  it("lists unmatched people, self ratings and scores without an option as errors", async () => {
    const result = await plan([
      header,
      ";yok@example.com;mehmet@example.com;4;4;",
      ";ayse@example.com;ayse@example.com;4;4;",
      ";ayse@example.com;mehmet@example.com;4;5;",
    ]);

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows).toEqual([]);
    expect(result.errors.map((issue) => [issue.rowNumber, issue.column])).toEqual([
      [2, "Değerlendirilen (e-posta)"],
      [3, "Değerlendiren (e-posta)"],
      [4, Q2],
    ]);
    expect(result.errors[1]?.message).toBe(SELF_RATING_MESSAGE);
    expect(result.summary.failed).toBe(3);
  });

  it("skips a pair repeated in the file and follows the choice for one already saved", async () => {
    const lines = [
      header,
      ";ayse@example.com;mehmet@example.com;4;4;",
      ";ayse@example.com;mehmet@example.com;2;2;",
      ";ayse@example.com;zeynep@example.com;3;3;",
      ";ayse@example.com;;3;3;",
      ";ayse@example.com;;3;3;",
    ];

    const skip = await plan(lines, "skip");
    if (!skip.ok) throw new Error("expected ok");
    expect(skip.rows.map((row) => [row.rowNumber, row.action])).toEqual([
      [2, "create"],
      [5, "create"],
      [6, "create"],
    ]);
    expect(skip.warnings.map((issue) => issue.rowNumber)).toEqual([3, 4]);

    const update = await plan(lines, "update");
    if (!update.ok) throw new Error("expected ok");
    expect(update.rows.map((row) => [row.rowNumber, row.action])).toEqual([
      [2, "create"],
      [4, "update"],
      [5, "create"],
      [6, "create"],
    ]);
  });

  it("rejects the whole file when a question column is missing", async () => {
    const result = await plan([`Değerlendirilen (e-posta);${Q1};${Q2}`, "ayse@example.com;4;4"]);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.map((issue) => issue.column)).toEqual([Q3]);
  });

  it("works without the optional timestamp and rater columns", async () => {
    const result = await plan([`Değerlendirilen (e-posta);${Q1};${Q2};${Q3}`, "ayse@example.com;4;4;"]);

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => row.data.raterId)).toEqual([null]);
  });
});

describe("anonymous rows imported again (B-14)", () => {
  // İlk aktarımda kaydedilen anonim satır, import_rows.raw'daki gibi.
  const firstImport = [
    {
      "Zaman damgası": "12.12.2026 14:20",
      "Değerlendirilen (e-posta)": "Ayse@Example.com",
      "Değerlendiren (e-posta)": "",
      [Q1]: "3",
      [Q2]: "4",
      [Q3]: "İyi iş çıkardı.",
    },
    // Kimlikli satır anahtara girmez; görevden tanınır.
    {
      "Zaman damgası": "12.12.2026 14:05",
      "Değerlendirilen (e-posta)": "ayse@example.com",
      "Değerlendiren (e-posta)": "mehmet@example.com",
      [Q1]: "4",
      [Q2]: "4",
      [Q3]: "",
    },
  ];
  const imported = { ...context, importedAnonymousKeys: importedAnonymousKeys(firstImport, context) };

  it("keeps only anonymous rows that have a timestamp", () => {
    expect(imported.importedAnonymousKeys.size).toBe(1);
  });

  it("skips an anonymous row already imported and adds the new one (Forms export again)", async () => {
    const result = await plan(
      [
        header,
        " 12.12.2026 14:20 ;ayse@example.com;;3;4;İyi iş çıkardı.",
        "13.12.2026 09:00;ayse@example.com;;2;3;",
      ],
      "update",
      imported,
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => [row.rowNumber, row.action])).toEqual([[3, "create"]]);
    expect(result.warnings.map((issue) => [issue.rowNumber, issue.message])).toEqual([[2, ANONYMOUS_ALREADY_IMPORTED]]);
    expect(result.summary).toMatchObject({ created: 1, anonymous: 1, skipped: 1 });
  });

  it("treats a different answer or ratee as a new evaluation", async () => {
    const result = await plan(
      [header, "12.12.2026 14:20;ayse@example.com;;3;3;İyi iş çıkardı.", "12.12.2026 14:20;zeynep@example.com;;3;4;İyi iş çıkardı."],
      "skip",
      imported,
    );

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => row.rowNumber)).toEqual([2, 3]);
    expect(result.warnings).toEqual([]);
  });

  it("skips the same anonymous row twice in one file", async () => {
    const line = "13.12.2026 09:00;ayse@example.com;;2;3;";
    const result = await plan([header, line, line]);

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => row.rowNumber)).toEqual([2]);
    expect(result.warnings.map((issue) => issue.rowNumber)).toEqual([3]);
  });

  it("adds an anonymous row without a timestamp and notes that it could not be checked", async () => {
    const result = await plan([`Değerlendirilen (e-posta);${Q1};${Q2};${Q3}`, "ayse@example.com;3;4;İyi iş çıkardı."], "skip", imported);

    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.rows.map((row) => row.action)).toEqual(["create"]);
    expect(result.notes.map((issue) => issue.message)).toContain(ANONYMOUS_NOT_CHECKED);
  });
});

describe("periodBlockMessage", () => {
  const row = (raterId: string | null) => ({
    rowNumber: 2,
    data: { rateeId: "p-ayse", raterId, submittedAt: null, scores: {}, choices: {}, texts: {} },
  });

  it("blocks a period whose results are published", () => {
    const published = { ...context, period: { ...context.period, resultsPublished: true } };
    expect(periodBlockMessage(published, [row("p-zeynep")])).toBe(RESULTS_PUBLISHED);
  });

  it("blocks new assignments outside a draft period but allows existing ones", () => {
    const active = { ...context, period: { ...context.period, status: "active" } };
    expect(periodBlockMessage(active, [row("p-zeynep")])).toBeNull();
    expect(periodBlockMessage(active, [row(null)])).toBe(PERIOD_NOT_DRAFT);
  });
});

describe("ambiguousQuestions", () => {
  it("finds questions with the same text or a fixed column's name", () => {
    const same = [
      { code: "Sorumluluk alır.", competencyId: "c", scored: true },
      { code: "sorumluluk ALIR. ", competencyId: "c", scored: true },
      { code: "Değerlendiren (e-posta)", competencyId: "c", scored: true },
    ];
    expect(ambiguousQuestions(same)).toEqual(["sorumluluk ALIR. ", "Değerlendiren (e-posta)"]);
  });
});
