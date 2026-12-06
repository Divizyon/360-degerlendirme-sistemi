// US 2.1.1 – Başlangıç envanteri aktarımı: şablon sütunları ve satır kuralları.
//
// Şablon (karar bekliyor: onaylı şablon henüz gelmedi):
// her satır bir katılımcı; ilk sütun "E-posta", sonraki sütunlar madde
// kodları (M1, M2, …). Hangi maddenin hangi yetkinliğe ait olduğu ve puanlı
// olup olmadığı dosyada değil, onaylı madde listesinde (InventoryItem) durur.
import { z } from "zod";

import { type ParticipantRef, score, type ScoreValue, participantEmail } from "@/lib/import/rules";
import type { ImportLimits } from "@/lib/import/types";
import type { ImportColumns } from "@/lib/import/validate-rows";

export type { ParticipantRef };

/** Onaylı madde listesindeki bir madde. */
export type InventoryItem = {
  /** Şablondaki sütun başlığı, ör. "M1". */
  code: string;
  /** Maddenin bağlı olduğu yetkinlik (deg360.competencies.id). */
  competencyId: string;
  /** false ise madde puanlanmaz; cevabı yalnızca saklanır. */
  scored: boolean;
};

export const BASELINE_INVENTORY_LIMITS: ImportLimits = {
  maxFileSizeBytes: 5 * 1024 * 1024,
  maxRows: 5000,
};

export const EMAIL_COLUMN = { key: "email", header: "E-posta" } as const;

/** Madde sütunlarının anahtarı; "email" ile çakışmasın diye önekli. */
export function itemKey(code: string): string {
  return `item:${code}`;
}

export function buildInventoryColumns(items: InventoryItem[]): ImportColumns<string> {
  const columns: ImportColumns<string> = {
    [EMAIL_COLUMN.key]: { header: EMAIL_COLUMN.header, required: true },
  };
  for (const item of items) {
    columns[itemKey(item.code)] = { header: item.code, required: true };
  }
  return columns;
}

/** Bir satırın doğrulanmış hâli. */
export type InventoryRow = {
  participantId: string;
  /** Puanlı maddelerin cevabı; "cannotEvaluate" hesaplamaya girmez. */
  scores: Record<string, ScoreValue>;
  /** Puansız maddelerin cevabı, olduğu gibi. */
  texts: Record<string, string>;
};

export function createInventoryRowSchema(
  participants: ParticipantRef[],
  items: InventoryItem[],
): z.ZodType<InventoryRow> {
  const shape: Record<string, z.ZodType> = {
    [EMAIL_COLUMN.key]: participantEmail(participants, EMAIL_COLUMN.header),
  };
  for (const item of items) {
    shape[itemKey(item.code)] = item.scored ? score(item.code) : z.string().optional();
  }

  return z.object(shape).transform((parsed): InventoryRow => {
    const scores: Record<string, ScoreValue> = {};
    const texts: Record<string, string> = {};
    for (const item of items) {
      const value = parsed[itemKey(item.code)];
      if (item.scored) scores[item.code] = value as ScoreValue;
      else if (typeof value === "string") texts[item.code] = value;
    }
    return { participantId: parsed[EMAIL_COLUMN.key] as string, scores, texts };
  });
}

/** AC4: aynı katılımcı tekrar yüklenirse ne yapılacağı. */
export const duplicateModeSchema = z.enum(["update", "skip"], {
  error: "Mevcut kayıtlar için güncelle ya da atla seçeneğini seçin.",
});
export type DuplicateMode = z.infer<typeof duplicateModeSchema>;

const NO_FILE = "Yüklenecek CSV ya da XLSX dosyasını seçin.";

/**
 * Önizleme isteği: dosya önce tarayıcıdan Storage'a yüklenir (ADR-0012), Server
 * Action'a yalnızca sunucunun verdiği yol gelir. Yolun bize ait olduğunu ortak
 * akış (parseImportPath) ayrıca denetler.
 */
export const inventoryPreviewSchema = z.object({
  path: z.string({ error: NO_FILE }).trim().min(1, { error: NO_FILE }),
  mode: duplicateModeSchema,
});

/** Kaydetme isteği: önizlenen dosyanın yolu, özgün adı (imports.file_name) ve seçim. */
export const inventorySaveSchema = inventoryPreviewSchema.extend({
  fileName: z.string({ error: NO_FILE }).trim().min(1, { error: NO_FILE }).max(255, { error: "Dosya adı çok uzun." }),
});
