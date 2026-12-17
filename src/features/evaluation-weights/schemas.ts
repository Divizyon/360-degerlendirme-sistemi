import { z } from "zod";

import type { Database } from "@/types/database";

// Değerlendirme türleri ve genel puan ağırlıkları (US 1.2.3, T1.2.3-02).
// Model veritabanını izler (Tech Lead, 6 Aralık 2026): ağırlıklar dönem bazında
// değerlendirme türlerine verilir ve deg360.period_type_weights tablosunda tutulur.
// Tür adları deg360.evaluation_type değerleriyle aynıdır ("kod, ilişki adlarını
// veritabanına uydurur"). Liste Database["deg360"]["Enums"]["evaluation_type"]
// ile denetlenir: veritabanına tür eklenir ya da çıkarılırsa derleme hata verir.
// Çıktı, genel puan hesabının beklediği { typeId, weight } biçimine kolayca çevrilir.
//
// Aynı şema formda ve sunucuda kullanılır; hata mesajları Türkçedir (ADR-0007).

export const EVALUATION_TYPES = [
  "self",
  "teammate",
  "mentor",
  "baseline_inventory",
  "end_inventory",
  "technical",
] as const satisfies readonly Database["deg360"]["Enums"]["evaluation_type"][];
export type EvaluationType = (typeof EVALUATION_TYPES)[number];

export const EVALUATION_TYPE_LABELS: Record<EvaluationType, string> = {
  self: "Öz değerlendirme",
  teammate: "Akran",
  mentor: "Mentor",
  baseline_inventory: "Başlangıç envanteri",
  end_inventory: "Bitiş envanteri",
  technical: "Teknik değerlendirme",
};

/**
 * Envanterler genel puana girmez; gelişim farkı için ayrı izlenir (PO kararı, 15 Aralık 2026).
 * Veritabanındaki türler durur: eski bir dönemde kayıtlı ağırlık okunabilmeli ve kaldırılabilmelidir.
 */
export function isInventoryType(type: EvaluationType): boolean {
  return type === "baseline_inventory" || type === "end_inventory";
}

/**
 * Ağırlık verilebilen tür mü? Verilemeyen türe ağırlık verilirse genel puan hesabı eksik tür yüzünden
 * hiçbir katılımcı için genel puan üretmez (calculate-overall-score). Teknik değerlendirmenin
 * kaynağı PO kararını bekliyor.
 */
export function isEvaluationTypeAvailable(type: EvaluationType): boolean {
  return type !== "technical" && !isInventoryType(type);
}

export const UNAVAILABLE_TYPE_MESSAGE =
  "Bu türün puanı henüz sisteme girilemiyor; genel puana dahil edilemez. Seçimi kaldırın.";
export const INVENTORY_TYPE_MESSAGE = "Envanterler genel puana dahil edilmez. Seçimi kaldırın.";

/** Ağırlık verilemeyen türün altında görünen açıklama. */
export function unavailableTypeHint(type: EvaluationType): string {
  return isInventoryType(type)
    ? "Envanterler genel puana dahil edilmez."
    : "Henüz bu türün puanı sisteme girilemiyor.";
}

const TOTAL_WEIGHT = 100;
// Ondalıklı ağırlıklar (33,3 + 33,3 + 33,4) toplanırken oluşan küçük kayma için.
const WEIGHT_TOLERANCE = 1e-9;

const weightMessage = "Ağırlık 0'dan büyük, en fazla 100 olmalıdır.";
const requiredMessage = "En az bir değerlendirme türü seçin.";

const typeWeightSchema = z.object({
  evaluationType: z
    .enum(EVALUATION_TYPES, { error: "Geçersiz değerlendirme türü." })
    .refine((type) => !isInventoryType(type), { error: INVENTORY_TYPE_MESSAGE })
    .refine((type) => type !== "technical", { error: UNAVAILABLE_TYPE_MESSAGE }),
  weight: z
    .number({ error: weightMessage })
    .gt(0, { error: weightMessage })
    .max(TOTAL_WEIGHT, { error: weightMessage }),
});

/** Ekranda gösterim için: 90.5 → "90,5". */
function formatPercent(value: number): string {
  return String(Math.round(value * 100) / 100).replace(".", ",");
}

export const evaluationWeightsSchema = z.object({
  weights: z
    .array(typeWeightSchema, { error: requiredMessage })
    .min(1, { error: requiredMessage })
    .superRefine((weights, ctx) => {
      // Boş listede yalnızca "En az bir tür seçin" görünsün, "toplam %0" değil.
      if (weights.length === 0) return;

      const types = weights.map((item) => item.evaluationType);
      if (new Set(types).size !== types.length) {
        ctx.addIssue({
          code: "custom",
          message: "Aynı değerlendirme türü birden fazla kez seçilemez.",
        });
      }

      // Veritabanı satır satır yazdığı için %100 kuralını tabloda zorlamaz; burada kontrol edilir.
      const total = weights.reduce((sum, item) => sum + item.weight, 0);
      if (Math.abs(total - TOTAL_WEIGHT) > WEIGHT_TOLERANCE) {
        ctx.addIssue({
          code: "custom",
          message: `Ağırlıkların toplamı %${TOTAL_WEIGHT} olmalıdır (şu an %${formatPercent(total)}).`,
        });
      }
    }),
});

export type EvaluationWeightsInput = z.input<typeof evaluationWeightsSchema>;
export type EvaluationWeights = z.output<typeof evaluationWeightsSchema>;
