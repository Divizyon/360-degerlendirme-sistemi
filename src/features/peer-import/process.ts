// US 2.2.1 – akran dosyasını önizlemeye çevirir. Okuma ve satır doğrulama ortak
// akıştan gelir (checkImportFile, ADR-0012); burada yazılamayacak cevaplar,
// tekrar eden ve zaten kayıtlı değerlendirmeler ayıklanır ve sayılır. Saf
// fonksiyonlar; önizleme ve kaydetme aynı kuralı kullanır. Hiçbir şey yazılmaz.
import "server-only";

import type { InventoryQuestionRef } from "@/features/baseline-inventory-import/context";
import { answerIssues } from "@/features/baseline-inventory-import/process";
import type { InventoryItem } from "@/features/baseline-inventory-import/schemas";
import type { ImportCheck, ImportSpec } from "@/lib/import/check-file";
import type { ImportIssue } from "@/lib/import/types";
import type { ValidRow } from "@/lib/import/validate-rows";

import { missingPeerAssignments, type PeerAssignment } from "./assignments";
import {
  buildPeerColumns,
  createPeerRowSchema,
  type DuplicateMode,
  type ParticipantRef,
  PEER_IMPORT_LIMITS,
  type PeerRow,
  RATER_COLUMN,
} from "./schemas";

export type PeerPeriod = {
  id: string;
  /** Yeni görev yalnızca taslak dönemde açılabilir (insert_assignments). */
  status: string;
  /** Sonucu yayımlanmış döneme cevap yazılamaz (import_responses). */
  resultsPublished: boolean;
};

export type PeerImportContext = {
  period: PeerPeriod;
  participants: ParticipantRef[];
  /** Dönemin soruları; sütun adı soru metnidir. */
  items: InventoryItem[];
  /** Soru metni → soru ve seçenek kimlikleri. */
  questions: Record<string, InventoryQuestionRef>;
  /** Dönemin kaldırılmamış akran görevleri. */
  assignments: PeerAssignment[];
};

export type PeerAction = "create" | "update";
export type PlannedPeerRow = ValidRow<PeerRow> & { action: PeerAction };

export type PeerImportSummary = {
  /** Dosyadaki veri satırı sayısı (boş satırlar sayılmaz). */
  totalRows: number;
  created: number;
  updated: number;
  /** Aktarılacak satırlardan değerlendireni boş olanlar (anonim). */
  anonymous: number;
  /** Uyarıyla atlanan satırlar. */
  skipped: number;
  /** En az bir hatası olan satırlar. */
  failed: number;
};

export const RESULTS_PUBLISHED = "Bu dönemin sonuçları yayımlanmış; cevap aktarılamaz.";
export const PERIOD_NOT_DRAFT =
  "Dönem taslak durumda olmadığı için yeni değerlendirme görevi açılamaz. Dönemi taslağa alın ya da dosyada yalnızca görevi açılmış değerlendirmeler olsun.";

export function peerSpec(context: Pick<PeerImportContext, "participants" | "items">): ImportSpec<string, PeerRow> {
  return {
    limits: PEER_IMPORT_LIMITS,
    columns: buildPeerColumns(context.items),
    schema: createPeerRowSchema(context.participants, context.items),
  };
}

/** Kaydı dönem yüzünden yapılamayacaksa nedeni; önizleme baştan gösterir, kaydetme de bakar. */
export function periodBlockMessage(
  context: Pick<PeerImportContext, "period" | "assignments">,
  rows: readonly ValidRow<PeerRow>[],
): string | null {
  if (context.period.resultsPublished) return RESULTS_PUBLISHED;
  if (context.period.status === "draft") return null;
  const pairs = rows.map((row) => ({ rowNumber: row.rowNumber, raterId: row.data.raterId, rateeId: row.data.rateeId }));
  return missingPeerAssignments(pairs, context.assignments).length > 0 ? PERIOD_NOT_DRAFT : null;
}

function warning(rowNumber: number, message: string): ImportIssue {
  return { rowNumber, column: RATER_COLUMN.header, message, severity: "warning" };
}

/**
 * Şemadan geçen satırlar için akrana özgü sorunlar:
 * - yazılamayacak cevap (seçeneği olmayan puan, 600 karakteri aşan metin): hata;
 * - aynı değerlendiren → değerlendirilen dosyada ikinci kez: uyarı, satır atlanır;
 * - zaten kayıtlı değerlendirme: seçime göre güncellenir ya da atlanır (AC5).
 * Anonim satırlar ayırt edilemez; her biri ayrı değerlendirme sayılır. Aynı dosyanın
 * ikinci kez yüklenmesini ortak akış dosya özetiyle (file_hash) engeller.
 */
export function peerRowIssues(
  valid: ValidRow<PeerRow>[],
  context: PeerImportContext,
  mode: DuplicateMode,
): { rows: PlannedPeerRow[]; errors: ImportIssue[]; warnings: ImportIssue[] } {
  const errors = answerIssues(valid, context.items, context.questions);
  const failed = new Set(errors.flatMap((issue) => (issue.rowNumber === null ? [] : [issue.rowNumber])));
  const completed = new Set(
    context.assignments
      .filter((assignment) => assignment.rater_id !== null && assignment.status === "completed")
      .map((assignment) => `${assignment.rater_id}:${assignment.ratee_id}`),
  );

  const firstRowByPair = new Map<string, number>();
  const rows: PlannedPeerRow[] = [];
  const warnings: ImportIssue[] = [];

  for (const row of valid) {
    const { raterId, rateeId } = row.data;
    if (raterId === null) {
      if (!failed.has(row.rowNumber)) rows.push({ ...row, action: "create" });
      continue;
    }

    const key = `${raterId}:${rateeId}`;
    const firstRow = firstRowByPair.get(key);
    if (firstRow !== undefined) {
      if (!failed.has(row.rowNumber)) {
        warnings.push(warning(row.rowNumber, `Bu değerlendirme ${firstRow}. satırda da var; satır atlandı.`));
      }
      continue;
    }
    firstRowByPair.set(key, row.rowNumber);
    if (failed.has(row.rowNumber)) continue;

    if (!completed.has(key)) {
      rows.push({ ...row, action: "create" });
    } else if (mode === "skip") {
      warnings.push(warning(row.rowNumber, "Bu değerlendirme zaten kayıtlı; seçiminize göre satır atlandı."));
    } else {
      rows.push({ ...row, action: "update" });
    }
  }

  return { rows, errors, warnings };
}

export type PeerImportPreview =
  | {
      ok: true;
      rows: PlannedPeerRow[];
      errors: ImportIssue[];
      warnings: ImportIssue[];
      /** Aktarılan ama listelenen satırlar (ör. boş isteğe bağlı alan). */
      notes: ImportIssue[];
      summary: PeerImportSummary;
    }
  | {
      /** Dosya okunamadı ya da şablon sütunları eksik; hiçbir satır işlenmedi. */
      ok: false;
      errors: ImportIssue[];
    };

function rowsWith(issues: readonly ImportIssue[]): number {
  return new Set(issues.flatMap((issue) => (issue.rowNumber === null ? [] : [issue.rowNumber]))).size;
}

export function planPeerImport(
  check: ImportCheck<PeerRow>,
  context: PeerImportContext,
  mode: DuplicateMode,
): PeerImportPreview {
  if (!check.ok) return { ok: false, errors: check.issues };

  const { rows, errors: rowErrors, warnings } = peerRowIssues(check.valid, context, mode);
  // "info" (boş isteğe bağlı alan) satırı engellemez; yalnızca listelenir.
  const errors = [...check.issues.filter((issue) => issue.severity === "error"), ...rowErrors];
  const notes = check.issues.filter((issue) => issue.severity === "info");

  return {
    ok: true,
    rows,
    errors,
    warnings,
    notes,
    summary: {
      totalRows: check.table.rows.length,
      created: rows.filter((row) => row.action === "create").length,
      updated: rows.filter((row) => row.action === "update").length,
      anonymous: rows.filter((row) => row.data.raterId === null).length,
      skipped: rowsWith(warnings),
      failed: rowsWith(errors),
    },
  };
}
