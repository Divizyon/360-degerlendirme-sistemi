// US 2.1.1 – envanter dosyasını önizlemeye çevirir.
// Okuma ve satır doğrulama ortak akıştan gelir (checkImportFile, ADR-0012);
// burada tekrar edenler ayıklanır, puanlanır ve sayılır. Hiçbir şey yazılmaz.
import "server-only";

import { checkImportFile, type ImportCheck, type ImportSpec } from "@/lib/import/check-file";
import { normalizeHeader } from "@/lib/import/table";
import type { ImportFile, ImportIssue, ImportTable } from "@/lib/import/types";
import type { ValidRow } from "@/lib/import/validate-rows";

import type { InventoryQuestionRef } from "./context";

import { type PlannedRow, resolveDuplicates } from "./duplicates";
import {
  BASELINE_INVENTORY_LIMITS,
  buildInventoryColumns,
  CANNOT_EVALUATE_CHOICE,
  createInventoryRowSchema,
  EMAIL_COLUMN,
  isChoiceItem,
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
  /**
   * Soru metni (sütun adı) → soru ve seçenekler. Verilirse karşılığı olan seçeneği bulunmayan
   * puan satırı hatalı yapar (import_responses puanı yalnızca seçenekten alır).
   */
  questions?: Record<string, InventoryQuestionRef>;
  /** Envanter görevi (tamamlanmış ya da değil) zaten açılmış katılımcılar. */
  assignedParticipantIds?: string[];
  /** Dönem durumu: yeni görev yalnızca taslak dönemde açılabilir (insert_assignments). */
  periodStatus?: string | null;
  /** Sonucu yayımlanmış döneme cevap yazılamaz (import_responses). */
  resultsPublished?: boolean;
};

export const PERIOD_NOT_DRAFT =
  "Envanter dönemi taslak durumda olmadığı için yeni katılımcılara görev açılamaz. Dosyada yalnızca görevi açılmış katılımcılar olabilir ya da dönem taslağa alınmalı.";
export const RESULTS_PUBLISHED = "Envanter döneminin sonuçları yayımlanmış; cevap aktarılamaz.";

/**
 * Kaydı dönem yüzünden yapılamayacaksa nedeni: sonuç yayımlanmış ya da dönem taslak
 * değilken görevi olmayan katılımcıya görev açılması gerekiyor. Önizleme bunu baştan
 * gösterir; kaydetme de aynı kurala bakar.
 */
export function periodBlockMessage(
  context: Pick<InventoryImportContext, "assignedParticipantIds" | "periodStatus" | "resultsPublished">,
  participantIds: readonly string[],
): string | null {
  if (context.resultsPublished === true) return RESULTS_PUBLISHED;
  if (context.periodStatus === undefined || context.periodStatus === "draft") return null;
  const assigned = new Set(context.assignedParticipantIds ?? []);
  return participantIds.some((id) => !assigned.has(id)) ? PERIOD_NOT_DRAFT : null;
}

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

/** import_responses metni bu uzunlukta keser; aşan satır yazılamaz. */
export const MAX_TEXT_LENGTH = 600;

/**
 * Veritabanına yazılamayacak cevaplar: puanı soruda seçenek olarak bulunmayan hücre
 * (ör. seçenekleri 1–4 olan soruya 5) ve 600 karakteri aşan metin.
 */
export function answerIssues(
  rows: ValidRow<Pick<InventoryRow, "scores" | "choices" | "texts">>[],
  items: InventoryItem[],
  questions: Record<string, InventoryQuestionRef>,
): ImportIssue[] {
  const issues: ImportIssue[] = [];
  for (const row of rows) {
    for (const item of items) {
      const text = row.data.texts[item.code];
      if (!item.scored && text !== undefined && text.length > MAX_TEXT_LENGTH) {
        issues.push({
          rowNumber: row.rowNumber,
          column: item.code,
          message: `Cevap en fazla ${MAX_TEXT_LENGTH} karakter olabilir (${text.length} karakter).`,
          severity: "error",
          problem: "invalid",
        });
      }
      const label = row.data.choices[item.code];
      if (isChoiceItem(item) && label !== undefined && label !== CANNOT_EVALUATE_CHOICE) {
        if (questions[item.code]?.optionIdByLabel[label] === undefined) {
          issues.push({
            rowNumber: row.rowNumber,
            column: item.code,
            message: `"${label}" seçeneği bu maddede bulunamadı.`,
            severity: "error",
            problem: "invalid",
          });
        }
        continue;
      }
      const value = row.data.scores[item.code];
      if (typeof value !== "number") continue;
      if (questions[item.code]?.optionIdByScore[value] !== undefined) continue;
      issues.push({
        rowNumber: row.rowNumber,
        column: item.code,
        message: `${value} puanı bu maddenin seçenekleri arasında yok.`,
        severity: "error",
        problem: "invalid",
      });
    }
  }
  return issues;
}

/**
 * Şemadan geçen satırlar için envantere özgü sorunlar: seçeneği olmayan puan (hata)
 * ve tekrar eden ya da zaten kayıtlı katılımcı (uyarı, satır atlanır). Önizleme ve
 * kaydetme (saveImport'un classify adımı) aynı kuralı kullanır.
 */
export function inventoryRowIssues(
  valid: ValidRow<InventoryRow>[],
  context: InventoryImportContext,
  mode: DuplicateMode,
  table?: ImportTable,
): { rows: PlannedRow[]; errors: ImportIssue[]; warnings: ImportIssue[] } {
  const errors = context.questions ? answerIssues(valid, context.items, context.questions) : [];
  const failed = new Set(errors.flatMap((issue) => (issue.rowNumber === null ? [] : [issue.rowNumber])));
  const { rows, warnings } = resolveDuplicates(
    valid.filter((row) => !failed.has(row.rowNumber)),
    context.existingParticipantIds,
    mode,
    failedRowsByParticipant(valid, failed, context.participants, table),
  );
  return { rows, errors, warnings };
}

/**
 * Hatalı satırların katılımcısı → ilk hatalı satır. Şemadan geçmeyen satırların
 * katılımcısı dosyadaki e-postadan bulunur (table); seçeneği olmayan puan gibi
 * sonradan hatalı sayılan satırlarınki zaten bellidir.
 */
function failedRowsByParticipant(
  valid: ValidRow<InventoryRow>[],
  failed: ReadonlySet<number>,
  participants: ParticipantRef[],
  table: ImportTable | undefined,
): Map<string, number> {
  const result = new Map<string, number>();
  const note = (participantId: string | undefined, rowNumber: number) => {
    if (participantId === undefined) return;
    const known = result.get(participantId);
    if (known === undefined || rowNumber < known) result.set(participantId, rowNumber);
  };

  for (const row of valid) {
    if (failed.has(row.rowNumber)) note(row.data.participantId, row.rowNumber);
  }
  if (table === undefined) return result;

  const emailHeader = table.headers.find(
    (header) => normalizeHeader(header) === normalizeHeader(EMAIL_COLUMN.header),
  );
  if (emailHeader === undefined) return result;
  const idByEmail = new Map(participants.map((p) => [normalizeEmail(p.email), p.id]));
  const validRows = new Set(valid.map((row) => row.rowNumber));
  for (const row of table.rows) {
    if (validRows.has(row.rowNumber)) continue;
    note(idByEmail.get(normalizeEmail(row.cells[emailHeader] ?? "")), row.rowNumber);
  }
  return result;
}

function normalizeEmail(value: string): string {
  return value.trim().toLocaleLowerCase("tr");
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

  const { rows, errors: optionErrors, warnings } = inventoryRowIssues(check.valid, context, mode, check.table);
  const cellsByRow = new Map(check.valid.map((row) => [row.rowNumber, row.cells]));
  // "info" (boş isteğe bağlı alan) satırı engellemez; yalnızca listelenir.
  const errors = [...check.issues.filter((issue) => issue.severity === "error"), ...optionErrors];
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
