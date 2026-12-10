// US 2.2.1 – Akran değerlendirmesi aktarımı: şablon sütunları ve satır kuralları.
//
// Şablon (Büşra, 8 Aralık; "Akran değerlendirmesi aktarım şablonu" belgesi):
// her satır bir değerlendirme, yani bir kişinin bir ekip arkadaşını değerlendirmesi.
// - "Değerlendirilen (e-posta)": zorunlu; katılımcıyla e-postadan eşleşir.
// - "Değerlendiren (e-posta)": isteğe bağlı; boşsa cevap anonim kaydedilir (AC3).
// - "Zaman damgası": isteğe bağlı; import_rows.raw'da saklanır. Anonim satırın
//   daha önce aktarılıp aktarılmadığını anlamak için de kullanılır (process.ts).
// - Her soru bir sütun; başlık, sorunun dönemdeki metnidir.
// Dosya hangi döneme aitse yükleme ekranında seçilir; dosyada yazmaz.
//
// Puan, seçenek ve metin kuralları başlangıç envanteriyle aynıdır (itemShape).
// Şablon değişirse yalnızca bu dosya değişir.
import { z } from "zod";

import {
  duplicateModeSchema,
  type InventoryItem,
  type ItemAnswers,
  itemKey,
  itemShape,
  pickAnswers,
} from "@/features/baseline-inventory-import/schemas";
import { type ParticipantRef, participantEmail } from "@/lib/import/rules";
import { normalizeHeader } from "@/lib/import/table";
import type { ImportLimits } from "@/lib/import/types";
import type { ImportColumns } from "@/lib/import/validate-rows";

export type { ParticipantRef };
export { duplicateModeSchema, type DuplicateMode } from "@/features/baseline-inventory-import/schemas";

export const PEER_IMPORT_LIMITS: ImportLimits = {
  maxFileSizeBytes: 5 * 1024 * 1024,
  maxRows: 5000,
};

export const TIMESTAMP_COLUMN = { key: "timestamp", header: "Zaman damgası" } as const;
export const RATEE_COLUMN = { key: "ratee", header: "Değerlendirilen (e-posta)" } as const;
export const RATER_COLUMN = { key: "rater", header: "Değerlendiren (e-posta)" } as const;

const FIXED_HEADERS = [TIMESTAMP_COLUMN.header, RATEE_COLUMN.header, RATER_COLUMN.header];

/** Sorunun sütun adı: dönemdeki metni (baştaki ve sondaki boşluk olmadan). */
export function questionCode(question: { body?: string }): string {
  return (question.body ?? "").trim();
}

/**
 * Sütun başlıkları birbirinden ayrılmalı. Dönemde aynı metne sahip iki soru (ya da
 * sabit sütunlardan biriyle aynı metin) varsa dosyadaki sütunun hangi soruya ait
 * olduğu bilinemez; aktarım başlamadan durdurulur. Büyük/küçük harf fark etmez.
 */
export function ambiguousQuestions(items: readonly InventoryItem[]): string[] {
  const seen = new Set(FIXED_HEADERS.map(normalizeHeader));
  const ambiguous: string[] = [];
  for (const item of items) {
    const header = normalizeHeader(item.code);
    if (header === "" || seen.has(header)) ambiguous.push(item.code);
    seen.add(header);
  }
  return ambiguous;
}

export function ambiguousQuestionsMessage(names: readonly string[]): string {
  return `Dönemde aynı metne sahip sorular var; dosyadaki sütunlar eşleştirilemez: ${names.join(", ")}. Soru metinleri birbirinden farklı olmalı.`;
}

export function buildPeerColumns(items: readonly InventoryItem[]): ImportColumns<string> {
  const columns: ImportColumns<string> = {
    [TIMESTAMP_COLUMN.key]: { header: TIMESTAMP_COLUMN.header, required: false },
    [RATEE_COLUMN.key]: { header: RATEE_COLUMN.header, required: true },
    [RATER_COLUMN.key]: { header: RATER_COLUMN.header, required: false },
  };
  for (const item of items) {
    columns[itemKey(item.code)] = { header: item.code, required: true };
  }
  return columns;
}

/** Bir satırın doğrulanmış hâli. */
export type PeerRow = ItemAnswers & {
  rateeId: string;
  /** Boş = anonim; kimlik uydurulmaz (AC3). */
  raterId: string | null;
  /** Dosyadaki "Zaman damgası", olduğu gibi (baştaki/sondaki boşluk olmadan); boşsa null. */
  submittedAt: string | null;
};

export const SELF_RATING_MESSAGE =
  "Değerlendiren ile değerlendirilen aynı kişi olamaz; öz değerlendirme bu aktarımla yüklenmez.";

export function createPeerRowSchema(
  participants: ParticipantRef[],
  items: readonly InventoryItem[],
): z.ZodType<PeerRow> {
  const shape: Record<string, z.ZodType> = {
    [TIMESTAMP_COLUMN.key]: z.string().optional(),
    [RATEE_COLUMN.key]: participantEmail(participants, RATEE_COLUMN.header),
    [RATER_COLUMN.key]: participantEmail(participants, RATER_COLUMN.header).optional(),
    ...itemShape(items),
  };

  return z
    .object(shape)
    .superRefine((parsed, ctx) => {
      if (parsed[RATER_COLUMN.key] !== undefined && parsed[RATER_COLUMN.key] === parsed[RATEE_COLUMN.key]) {
        ctx.addIssue({ code: "custom", path: [RATER_COLUMN.key], message: SELF_RATING_MESSAGE });
      }
    })
    .transform(
      (parsed): PeerRow => ({
        rateeId: parsed[RATEE_COLUMN.key] as string,
        raterId: (parsed[RATER_COLUMN.key] as string | undefined) ?? null,
        submittedAt: (parsed[TIMESTAMP_COLUMN.key] as string | undefined)?.trim() || null,
        ...pickAnswers(parsed, items),
      }),
    );
}

const NO_FILE = "Yüklenecek CSV ya da XLSX dosyasını seçin.";
const NO_PERIOD = "Dosyanın ait olduğu dönemi seçin.";

/**
 * Önizleme isteği: dönem, Storage'daki dosyanın yolu ve zaten kayıtlı
 * değerlendirmeler için seçim. Dosya önce tarayıcıdan Storage'a yüklenir (ADR-0012).
 */
export const peerPreviewSchema = z.object({
  periodId: z.guid({ error: NO_PERIOD }),
  path: z.string({ error: NO_FILE }).trim().min(1, { error: NO_FILE }),
  mode: duplicateModeSchema,
});

/** Kaydetme isteği: önizlenen dosya, özgün adı (imports.file_name) ve aynı seçimler. */
export const peerSaveSchema = peerPreviewSchema.extend({
  fileName: z.string({ error: NO_FILE }).trim().min(1, { error: NO_FILE }).max(255, { error: "Dosya adı çok uzun." }),
});
