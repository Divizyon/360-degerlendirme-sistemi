import { z } from "zod";

// Genel puan ağırlıkları (US 1.2.3, T1.2.3-02).
// PO kararı (6 Aralık 2026): ağırlıklar değerlendirme türlerine değil, ilişkilere
// (öz, akran, mentor, program yürütücüsü) ve yetkinliklere verilir. Program ekibi
// genel puana girecek ilişkileri dönem bazında seçer; öz değerlendirme isteğe bağlıdır.
// Karar bekliyor (PO): ilişki ve yetkinlik ağırlıklarının nasıl birleşeceği.
// O netleşince yetkinlik ağırlıkları bu şemaya eklenir.
//
// Aynı şema formda ve sunucuda kullanılır; hata mesajları Türkçedir (ADR-0007).

/** Genel puana girebilen ilişkiler. Adlar sözlükteki gibidir (AGENTS.md → Terim sözlüğü). */
export const WEIGHT_RELATIONS = ["self", "peer", "mentor", "directorate"] as const;
export type WeightRelation = (typeof WEIGHT_RELATIONS)[number];

export const RELATION_LABELS: Record<WeightRelation, string> = {
  self: "Öz değerlendirme",
  peer: "Akran",
  mentor: "Mentor",
  directorate: "Program yürütücüsü",
};

const TOTAL_WEIGHT = 100;
// Ondalıklı ağırlıklar (33,3 + 33,3 + 33,4) toplanırken oluşan küçük kayma için.
const WEIGHT_TOLERANCE = 1e-9;

const weightMessage = "Ağırlık 0'dan büyük, en fazla 100 olmalıdır.";
const requiredMessage = "En az bir ilişki seçin.";

const relationWeightSchema = z.object({
  relation: z.enum(WEIGHT_RELATIONS, { error: "Geçersiz ilişki." }),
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
    .array(relationWeightSchema, { error: requiredMessage })
    .min(1, { error: requiredMessage })
    .superRefine((weights, ctx) => {
      // Boş listede yalnızca "En az bir ilişki seçin" görünsün, "toplam %0" değil.
      if (weights.length === 0) return;

      const relations = weights.map((item) => item.relation);
      if (new Set(relations).size !== relations.length) {
        ctx.addIssue({
          code: "custom",
          message: "Aynı ilişki birden fazla kez seçilemez.",
        });
      }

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
