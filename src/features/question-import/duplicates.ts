// US 1.2.6 AC5: the same question text and competency is not added twice.
// Rows that repeat a question already in the period, or an earlier row of
// the same file, are skipped with a warning.
import type { ImportIssue } from "@/lib/import/types";
import type { ValidRow } from "@/lib/import/validate-rows";

import { QUESTION_IMPORT_COLUMNS, type QuestionRow } from "./schemas";

export type ExistingQuestion = { body: string; competencyId: string };

/** Where the existing questions come from: the chosen period or the question bank. */
export type DuplicateScope = "period" | "bank";

/** Case, extra spaces and the final "?" or "." do not make a new question. */
export function duplicateKey(body: string, competencyId: string): string {
  const text = body
    .toLocaleLowerCase("tr-TR")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[?.!]+$/, "")
    .trim();
  return `${competencyId}\u0000${text}`;
}

export function skipDuplicates(
  rows: ValidRow<QuestionRow>[],
  existing: ExistingQuestion[],
  scope: DuplicateScope = "period",
): { rows: ValidRow<QuestionRow>[]; warnings: ImportIssue[] } {
  const inPeriod = new Set(existing.map((question) => duplicateKey(question.body, question.competencyId)));
  const firstRowByKey = new Map<string, number>();
  const kept: ValidRow<QuestionRow>[] = [];
  const warnings: ImportIssue[] = [];

  for (const row of rows) {
    const key = duplicateKey(row.data.body, row.data.competencyId);
    const firstRow = firstRowByKey.get(key);

    if (inPeriod.has(key) || firstRow !== undefined) {
      warnings.push({
        rowNumber: row.rowNumber,
        column: QUESTION_IMPORT_COLUMNS.body.header,
        message: inPeriod.has(key)
          ? `Bu soru aynı yetkinlikle ${scope === "bank" ? "soru havuzunda" : "dönemde"} zaten var; satır atlandı.`
          : `Bu soru aynı yetkinlikle ${firstRow}. satırda da var; satır atlandı.`,
        severity: "warning",
      });
      continue;
    }

    firstRowByKey.set(key, row.rowNumber);
    kept.push(row);
  }

  return { rows: kept, warnings };
}
