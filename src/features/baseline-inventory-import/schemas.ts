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

/** Envanter aktarım türleri: başlangıç ve bitiş envanteri aynı akışla aktarılır. */
export const INVENTORY_KINDS = ["baseline_inventory", "end_inventory"] as const;
export type InventoryKind = (typeof INVENTORY_KINDS)[number];

export type InventoryKindConfig = {
  title: string;
  templateUrl: string;
  templateFileName: string;
  noPeriodsMessage: string;
  noItemsMessage: string;
  noTemplateItemsMessage: string;
};

export const INVENTORY_CONFIG: Record<InventoryKind, InventoryKindConfig> = {
  baseline_inventory: {
    title: "Başlangıç envanteri aktarımı",
    templateUrl: "/aktarim/baslangic-envanteri/sablon",
    templateFileName: "baslangic-envanteri-sablonu.csv",
    noPeriodsMessage: "Başlangıç envanteri dönemi yok. Önce dönem oluşturulmalı ve sorular eklenmeli.",
    noItemsMessage: "Başlangıç envanteri maddeleri bulunamadı. Önce seçilen döneme sorular eklenmeli.",
    noTemplateItemsMessage: "Başlangıç envanteri maddeleri henüz tanımlanmadı.",
  },
  end_inventory: {
    title: "Bitiş envanteri aktarımı",
    templateUrl: "/aktarim/bitis-envanteri/sablon",
    templateFileName: "bitis-envanteri-sablonu.csv",
    noPeriodsMessage: "Bitiş envanteri dönemi yok. Önce dönem oluşturulmalı ve sorular eklenmeli.",
    noItemsMessage: "Bitiş envanteri maddeleri bulunamadı. Önce seçilen döneme sorular eklenmeli.",
    noTemplateItemsMessage: "Bitiş envanteri maddeleri henüz tanımlanmadı.",
  },
};

/** Onaylı madde listesindeki bir madde. */
export type InventoryItem = {
  /** Şablondaki sütun başlığı, ör. "M1". */
  code: string;
  /** Maddenin bağlı olduğu yetkinlik (deg360.competencies.id); envanter setinden gelen soruda null. */
  competencyId: string | null;
  /** true: 1–5 ölçek sorusu; puan dosyadaki sayıdır. */
  scored: boolean;
  /**
   * Çoktan seçmeli ve doğru/yanlış sorularda seçenekler: dosyada seçeneğin adı yazılır,
   * puan seçenekten gelir (puansız seçenek hesaplamaya girmez). scored false ve
   * seçenek yoksa madde açık uçludur; cevabı metin olarak saklanır.
   */
  choices?: InventoryChoice[];
};

export type InventoryChoice = { label: string; score: number | null };

/** Seçenekli madde mi (çoktan seçmeli, doğru/yanlış)? */
export function isChoiceItem(item: InventoryItem): item is InventoryItem & { choices: InventoryChoice[] } {
  return !item.scored && item.choices !== undefined;
}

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
  /** Seçenekli maddelerin cevabı: seçeneğin listedeki adı ya da "cannotEvaluate". */
  choices: Record<string, ChoiceValue>;
  /** Açık uçlu maddelerin cevabı, olduğu gibi. */
  texts: Record<string, string>;
};

export type ChoiceValue = string;
export const CANNOT_EVALUATE_CHOICE = "cannotEvaluate";

const CANNOT_EVALUATE = "değerlendiremiyorum";

function normalizeChoice(value: string): string {
  return value.trim().toLocaleLowerCase("tr");
}

/** Seçeneğin adını (büyük-küçük harfe bakmadan) ya da "Değerlendiremiyorum"u kabul eder. */
export function choice(label: string, choices: InventoryChoice[]) {
  const byName = new Map(choices.map((option) => [normalizeChoice(option.label), option.label]));
  const required = `${label} zorunludur.`;
  return z
    .string({ error: required })
    .trim()
    .min(1, { error: required })
    .transform((value, ctx): ChoiceValue => {
      const normalized = normalizeChoice(value);
      if (normalized === CANNOT_EVALUATE) return CANNOT_EVALUATE_CHOICE;
      const match = byName.get(normalized);
      if (match !== undefined) return match;
      const names = choices.map((option) => option.label).join(", ");
      ctx.addIssue({
        code: "custom",
        message: `${label} şu seçeneklerden biri ya da "Değerlendiremiyorum" olmalıdır: ${names} (girilen: ${value}).`,
      });
      return z.NEVER;
    });
}

export function createInventoryRowSchema(
  participants: ParticipantRef[],
  items: InventoryItem[],
): z.ZodType<InventoryRow> {
  const shape: Record<string, z.ZodType> = {
    [EMAIL_COLUMN.key]: participantEmail(participants, EMAIL_COLUMN.header),
    ...itemShape(items),
  };

  return z.object(shape).transform(
    (parsed): InventoryRow => ({ participantId: parsed[EMAIL_COLUMN.key] as string, ...pickAnswers(parsed, items) }),
  );
}

/** Madde sütunlarının şeması: ölçekte puan, seçenekli maddede seçenek adı, açık uçluda metin. */
export function itemShape(items: readonly InventoryItem[]): Record<string, z.ZodType> {
  const shape: Record<string, z.ZodType> = {};
  for (const item of items) {
    shape[itemKey(item.code)] = item.scored
      ? score(item.code)
      : isChoiceItem(item)
        ? choice(item.code, item.choices)
        : z.string().optional();
  }
  return shape;
}

export type ItemAnswers = Pick<InventoryRow, "scores" | "choices" | "texts">;

/** Şemadan geçen satırdaki madde cevaplarını türlerine göre ayırır. */
export function pickAnswers(parsed: Record<string, unknown>, items: readonly InventoryItem[]): ItemAnswers {
  const scores: Record<string, ScoreValue> = {};
  const choices: Record<string, ChoiceValue> = {};
  const texts: Record<string, string> = {};
  for (const item of items) {
    const value = parsed[itemKey(item.code)];
    if (item.scored) scores[item.code] = value as ScoreValue;
    else if (isChoiceItem(item)) choices[item.code] = value as ChoiceValue;
    else if (typeof value === "string") texts[item.code] = value;
  }
  return { scores, choices, texts };
}

/** AC4: aynı katılımcı tekrar yüklenirse ne yapılacağı. */
export const duplicateModeSchema = z.enum(["update", "skip"], {
  error: "Mevcut kayıtlar için güncelle ya da atla seçeneğini seçin.",
});
export type DuplicateMode = z.infer<typeof duplicateModeSchema>;

const NO_FILE = "Yüklenecek CSV ya da XLSX dosyasını seçin.";
export const NO_PERIOD = "Dosyanın ait olduğu dönemi seçin.";
export const PERIOD_NOT_FOUND = "Seçilen envanter dönemi bulunamadı. Sayfayı yenileyip dönemi yeniden seçin.";

export const inventoryPeriodIdSchema = z.guid({ error: NO_PERIOD });

/**
 * Önizleme isteği: dosya önce tarayıcıdan Storage'a yüklenir (ADR-0012), Server
 * Action'a yalnızca sunucunun verdiği yol gelir. Yolun bize ait olduğunu ortak
 * akış (parseImportPath) ayrıca denetler.
 */
export const inventoryPreviewSchema = z.object({
  periodId: inventoryPeriodIdSchema,
  path: z.string({ error: NO_FILE }).trim().min(1, { error: NO_FILE }),
  mode: duplicateModeSchema,
});

/** Kaydetme isteği: önizlenen dönem, dosyanın yolu, özgün adı (imports.file_name) ve seçim. */
export const inventorySaveSchema = inventoryPreviewSchema.extend({
  fileName: z.string({ error: NO_FILE }).trim().min(1, { error: NO_FILE }).max(255, { error: "Dosya adı çok uzun." }),
});
