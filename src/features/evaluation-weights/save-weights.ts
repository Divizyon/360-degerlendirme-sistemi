// Dönemin genel puan ağırlıklarını kaydetme (US 1.2.3, T1.2.3-02, AC3–AC6).
// Yalnızca kurallar: Supabase'e gereken her şey `deps` ile gelir. Gerçek `deps` actions.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { checkWeightsEditable } from "./rules";
import { type EvaluationType, evaluationWeightsSchema } from "./schemas";

export const WEIGHT_MESSAGES = {
  notSignedIn: "Bu işlem için giriş yapmalısınız.",
  forbidden: "Bu işlem için yetkiniz yok.",
  periodNotFound: "Dönem bulunamadı.",
  invalidForm: "Formdaki hataları düzeltin.",
  saveFailed: "Ağırlıklar kaydedilemedi. Lütfen tekrar deneyin.",
  loadFailed: "Ağırlıklar yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

/** deg360.period_type_weights satırı. */
export type TypeWeightRow = { period_id: string; evaluation_type: EvaluationType; weight: number };

export interface SaveWeightsDeps {
  getUserId(): Promise<string | null>;
  /** period_type_weights için create, update ve delete izinlerinin hepsi. */
  canEditWeights(): Promise<boolean>;
  /** Dönemin sonuç durumu (deg360.periods.result_status); dönem yoksa ya da okunamıyorsa null. */
  getPeriodResultStatus(periodId: string): Promise<{ resultStatus: string | null } | null>;
  /**
   * Gelen türleri yazar (period_id + evaluation_type üzerinde upsert), listede olmayan
   * türlerin satırlarını siler. Veritabanı da yayımlanmış dönemde reddeder (REV24).
   */
  replaceWeights(periodId: string, rows: TypeWeightRow[]): Promise<void>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

export async function saveWeights(
  periodId: unknown,
  input: unknown,
  deps: SaveWeightsDeps,
): Promise<ActionResult> {
  try {
    // 1. Oturum ve yetki, girdiden ve veritabanından önce.
    if (!(await deps.getUserId())) return { ok: false, message: WEIGHT_MESSAGES.notSignedIn };
    if (!(await deps.canEditWeights())) return { ok: false, message: WEIGHT_MESSAGES.forbidden };

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: WEIGHT_MESSAGES.periodNotFound };

    // 2. Formla aynı şema (ADR-0007): en az bir tür, tekrar yok, toplam %100 (AC3–AC5).
    const parsed = evaluationWeightsSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: parsed.error.issues[0]?.message ?? WEIGHT_MESSAGES.invalidForm };
    }

    // 3. Sonuçlar yayımlanana kadar (karar #90).
    const period = await deps.getPeriodResultStatus(id.data);
    if (period === null) return { ok: false, message: WEIGHT_MESSAGES.periodNotFound };
    const editable = checkWeightsEditable(period.resultStatus);
    if (!editable.ok) return { ok: false, message: editable.message };

    await deps.replaceWeights(
      id.data,
      parsed.data.weights.map((w) => ({ period_id: id.data, evaluation_type: w.evaluationType, weight: w.weight })),
    );
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: WEIGHT_MESSAGES.saveFailed };
  }
}
