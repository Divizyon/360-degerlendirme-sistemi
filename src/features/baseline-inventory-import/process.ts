// US 2.1.1 – envanter dosyasını önizlemeye çevirir.
// Okuma ve satır doğrulama ortak akıştan gelir (checkImportFile, ADR-0012);
// burada tekrar edenler ayıklanır, puanlanır ve sayılır. Hiçbir şey yazılmaz.
import "server-only";

import { checkImportFile, type ImportCheck, type ImportSpec } from "@/lib/import/check-file";
import type { ImportFile, ImportIssue } from "@/lib/import/types";

import { type PlannedRow, resolveDuplicates } from "./duplicates";
import {
  BASELINE_INVENTORY_LIMITS,
  buildInventoryColumns,
  createInventoryRowSchema,
  type DuplicateMode,
  type InventoryItem,
  type InventoryRow,
  type ParticipantRef,
} from "./schemas";
import { type CompetencyScore, scoreInventory } from "./scoring";
import { type InventoryImportSummary, summarizeInventoryImport } from "./summary";

export type InventoryImportContext = {
  /** Envanter dönemi (periods.source = 'baseline_inventory'); imports.period_id. */
  periodId: string | null;
  /** Programdaki katılımcılar (users şemasından okunur). */
  participants: ParticipantRef[];
  /** Onaylı madde–yetkinlik listesi. */
  items: InventoryItem[];
  /** Envanteri zaten kayıtlı olan katılımcılar. */
  existingParticipantIds: string[];
};

export type InventoryPreviewRow = PlannedRow & {
  /** AC2: dosyadaki hücreler; okuyucu yalnızca baştaki ve sondaki boşluğu kırpar (import_rows.raw). */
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

/** Ortak akışa verilen sütunlar ve satır şeması; sütunlar madde listesinden gelir. */
export function inventorySpec(
  context: Pick<InventoryImportContext, "participants" | "items">,
): ImportSpec<string, InventoryRow> {
  return {
    limits: BASELINE_INVENTORY_LIMITS,
    columns: buildInventoryColumns(context.items),
    schema: createInventoryRowSchema(context.participants, context.items),
  };
}

/**
 * Kontrol edilmiş dosyadan önizleme: tekrar edenleri ayıklar (AC4), puanlar (AC3)
 * ve sayar (AC5). Saf fonksiyon; önizleme ve kaydetme aynı kuralı kullanır.
 */
export function planInventoryImport(
  check: ImportCheck<InventoryRow>,
  context: InventoryImportContext,
  mode: DuplicateMode,
): InventoryImportPreview {
  if (!check.ok) return { ok: false, errors: check.issues };

  const { rows, warnings } = resolveDuplicates(check.valid, context.existingParticipantIds, mode);
  const cellsByRow = new Map(check.valid.map((row) => [row.rowNumber, row.cells]));
  // "info" (boş isteğe bağlı alan) satırı engellemez; yalnızca listelenir.
  const errors = check.issues.filter((issue) => issue.severity === "error");
  const notes = check.issues.filter((issue) => issue.severity === "info");

  return {
    ok: true,
    rows: rows.map((row) => ({
      ...row,
      raw: cellsByRow.get(row.rowNumber) ?? {},
      competencyScores: scoreInventory(row.data, context.items),
    })),
    errors,
    warnings,
    notes,
    summary: summarizeInventoryImport(check.table.rows.length, rows, errors, warnings),
  };
}

/** Dosyayı okuyup önizler (Storage'dan bağımsız; testler ve tek adımlı kullanım için). */
export async function processBaselineInventoryFile(
  file: ImportFile,
  context: InventoryImportContext,
  mode: DuplicateMode,
): Promise<InventoryImportPreview> {
  return planInventoryImport(await checkImportFile(file, inventorySpec(context)), context, mode);
}
