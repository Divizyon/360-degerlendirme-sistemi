// Turns an uploaded inventory question file into a preview: read → check each row → skip questions that
// are already in the set (or earlier in the file) → check the whole set once more with the inventory
// form's schema. Nothing is written here; the Server Action saves only after the preview is approved.
import "server-only";

import { type QuestionInput, questionSetSchema } from "@/features/inventory-questions/schemas";
import { readImportFile } from "@/lib/import/read-file";
import type { ImportFile, ImportIssue, ImportRow } from "@/lib/import/types";
import { validateRows, type ValidRow } from "@/lib/import/validate-rows";

import {
  duplicateKey,
  INVENTORY_IMPORT_COLUMNS,
  INVENTORY_IMPORT_LIMITS,
  inventoryQuestionRowSchema,
} from "./schemas";

export type InventoryImportPreview =
  | {
      ok: true;
      /** Questions that will be added at the end of the set, in file order. */
      rows: ValidRow<QuestionInput>[];
      errors: ImportIssue[];
      /** Rows skipped because the question is already in the set or the file. */
      warnings: ImportIssue[];
      totalRows: number;
      /** The file's rows as read; kept on the server for deg360.import_rows. */
      sourceRows: ImportRow[];
    }
  | { ok: false; errors: ImportIssue[] };

const DUPLICATE_MESSAGE = "Bu soru metni sette ya da dosyanın önceki bir satırında zaten var; satır atlandı.";

export async function processInventoryQuestionFile(
  file: ImportFile,
  existing: readonly QuestionInput[],
): Promise<InventoryImportPreview> {
  const read = await readImportFile(file, INVENTORY_IMPORT_LIMITS);
  if (!read.ok) return { ok: false, errors: read.issues };

  const validated = validateRows(read.table, INVENTORY_IMPORT_COLUMNS, inventoryQuestionRowSchema);
  const errors = validated.issues.filter((issue) => issue.severity === "error");
  const warnings: ImportIssue[] = [];

  const seen = new Set(existing.map((question) => duplicateKey(question.body)));
  let rows: ValidRow<QuestionInput>[] = [];
  for (const row of validated.valid) {
    const key = duplicateKey(row.data.body);
    if (seen.has(key)) {
      warnings.push({
        rowNumber: row.rowNumber,
        column: INVENTORY_IMPORT_COLUMNS.body.header,
        message: DUPLICATE_MESSAGE,
        severity: "warning",
      });
      continue;
    }
    seen.add(key);
    rows.push(row);
  }

  // The whole set as it would be saved: a rule that needs the other questions (texts that would
  // clash as file headers) drops the row with an error instead of failing the save.
  for (let attempt = 0; attempt < 3 && rows.length > 0; attempt++) {
    const checked = questionSetSchema.safeParse({ questions: [...existing, ...rows.map((row) => row.data)] });
    if (checked.success) break;
    const failed = new Map<number, string>();
    for (const issue of checked.error.issues) {
      const index = Number(issue.path[1]) - existing.length;
      if (index >= 0 && !failed.has(index)) failed.set(index, issue.message);
    }
    if (failed.size === 0) break;
    for (const [index, message] of failed) {
      const row = rows[index];
      if (row) errors.push({ rowNumber: row.rowNumber, column: null, message, severity: "error", problem: "invalid" });
    }
    rows = rows.filter((_, index) => !failed.has(index));
  }

  return { ok: true, rows, errors, warnings, totalRows: read.table.rows.length, sourceRows: read.table.rows };
}
