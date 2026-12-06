// US 2.1.1 – yüklenen envanter dosyasını önizlemeye çevirir.
// oku → her satırı doğrula → tekrar edenleri ayıkla → puanla → say.
// Burada hiçbir şey yazılmaz; kaydetmeyi çağıran taraf (Server Action) yapar.
import "server-only";

import { readImportFile } from "@/lib/import/read-file";
import type { ImportFile, ImportIssue } from "@/lib/import/types";
import { validateRows } from "@/lib/import/validate-rows";

import { type PlannedRow, resolveDuplicates } from "./duplicates";
import {
  BASELINE_INVENTORY_LIMITS,
  buildInventoryColumns,
  createInventoryRowSchema,
  type DuplicateMode,
  type InventoryItem,
  type ParticipantRef,
} from "./schemas";
import { type CompetencyScore, scoreInventory } from "./scoring";
import { type InventoryImportSummary, summarizeInventoryImport } from "./summary";

export type InventoryImportContext = {
  /** Programdaki katılımcılar (users şemasından okunur). */
  participants: ParticipantRef[];
  /** Onaylı madde–yetkinlik listesi. */
  items: InventoryItem[];
  /** Envanteri zaten kayıtlı olan katılımcılar. */
  existingParticipantIds: string[];
};

export type InventoryPreviewRow = PlannedRow & {
  /** AC2: dosyadaki hücreler, değiştirilmeden (import_rows.raw). */
  raw: Record<string, string>;
  competencyScores: CompetencyScore[];
};

export type InventoryImportPreview =
  | {
      ok: true;
      rows: InventoryPreviewRow[];
      errors: ImportIssue[];
      warnings: ImportIssue[];
      /** Aktarılan ama listelenen satırlar (ör. boş isteğe bağlı alan). */
      notes: ImportIssue[];
      summary: InventoryImportSummary;
    }
  | {
      /** Dosya okunamadı ya da şablon sütunları eksik; hiçbir satır işlenmedi. */
      ok: false;
      errors: ImportIssue[];
    };

/** Başlık satırındaki sorunlar (eksik sütun) dosyanın tamamını geçersiz kılar. */
const HEADER_ROW = 1;

export async function processBaselineInventoryFile(
  file: ImportFile,
  context: InventoryImportContext,
  mode: DuplicateMode,
): Promise<InventoryImportPreview> {
  const read = await readImportFile(file, BASELINE_INVENTORY_LIMITS);
  if (!read.ok) return { ok: false, errors: read.issues };

  const validated = validateRows(
    read.table,
    buildInventoryColumns(context.items),
    createInventoryRowSchema(context.participants, context.items),
  );
  if (validated.issues.some((issue) => issue.rowNumber === HEADER_ROW)) {
    return { ok: false, errors: validated.issues };
  }

  const { rows, warnings } = resolveDuplicates(
    validated.valid,
    context.existingParticipantIds,
    mode,
  );
  const rawByRow = new Map(read.table.rows.map((row) => [row.rowNumber, row.cells]));
  // "info" (boş isteğe bağlı alan) satırı engellemez; yalnızca listelenir.
  const errors = validated.issues.filter((issue) => issue.severity === "error");
  const notes = validated.issues.filter((issue) => issue.severity === "info");

  return {
    ok: true,
    rows: rows.map((row) => ({
      ...row,
      raw: rawByRow.get(row.rowNumber) ?? {},
      competencyScores: scoreInventory(row.data, context.items),
    })),
    errors,
    warnings,
    notes,
    summary: summarizeInventoryImport(read.table.rows.length, rows, errors, warnings),
  };
}
