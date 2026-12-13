// Aktarılmış tek cevabı düzeltme (US 2.4.5, T2.4.5-1, AC1–AC3, AC6, AC7) ve ardından
// düzeltilen katılımcının sonuçlarını güncelleme (T2.4.5-2, AC4; kurallar update-results.ts'de).
// Yalnızca kurallar: Supabase'e gereken her şey `deps` ile gelir. Gerçek `deps` actions.ts'dedir.
// Asıl denetim veritabanındadır (deg360.correct_imported_response): yalnız aktarılmış cevap,
// yayımlanmamış sonuç, zorunlu gerekçe; denetim kaydı aynı işlemde yazılır.
import type { ActionResult } from "@/lib/action-result";

import { CORRECT_MESSAGES } from "./messages";
import { CORRECTION_MESSAGES, type Correction, correctionSchema } from "./schemas";
import { type ResultsUpdate, updateResultsAfterCorrection, type UpdateResultsDeps } from "./update-results";

export { CORRECT_MESSAGES };

/** Veritabanının döndürdüğü hata: code PostgreSQL hata kodudur (ör. P0001). */
export type CorrectError = { code?: string; message: string };

/** Başarılı düzeltmenin sonucu: düzeltme kaydedildi; sonuçlara ne olduğu `results`'ta. */
export type CorrectionOutcome = { results: ResultsUpdate };

export interface CorrectResponseDeps extends UpdateResultsDeps {
  getUserId(): Promise<string | null>;
  /** imports:update izni (yalnız program ekibinde). */
  canCorrect(): Promise<boolean>;
  /** deg360.correct_imported_response çağrısı; hata varsa döner, atmaz. */
  correct(input: Correction): Promise<CorrectError | null>;
  logError?(error: unknown): void;
}

// Veritabanı fonksiyonunun kullanıcıya yönelik Türkçe hataları (P0001: kural, P0002: bulunamadı).
// Bunlar teknik ayrıntı taşımaz, olduğu gibi gösterilir. Diğer hatalar genel mesajla döner.
const USER_FACING_CODES = new Set(["P0001", "P0002"]);

export async function correctImportedResponse(
  input: unknown,
  deps: CorrectResponseDeps,
): Promise<ActionResult<CorrectionOutcome>> {
  try {
    // 1. Oturum ve yetki, girdiden ve veritabanından önce.
    if (!(await deps.getUserId())) return { ok: false, message: CORRECT_MESSAGES.notSignedIn };
    if (!(await deps.canCorrect())) return { ok: false, message: CORRECT_MESSAGES.forbidden };

    // 2. Formla aynı şema (ADR-0007): gerekçe zorunlu (AC2), yalnız seçenek ve metin (AC7).
    const parsed = correctionSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: parsed.error.issues[0]?.message ?? CORRECTION_MESSAGES.reasonRequired };
    }

    // 3. Yazma ve denetim kaydı tek işlemde (AC1, AC3, AC6).
    const error = await deps.correct(parsed.data);
    if (error === null) {
      // 4. Düzeltilen katılımcının sonuçları (AC4). Başarısız olsa da düzeltme kaydedilmiştir.
      return { ok: true, data: { results: await updateResultsAfterCorrection(parsed.data.responseId, deps) } };
    }
    if (error.code === "42501") return { ok: false, message: CORRECT_MESSAGES.forbidden };
    if (error.code !== undefined && USER_FACING_CODES.has(error.code)) return { ok: false, message: error.message };

    deps.logError?.(error);
    return { ok: false, message: CORRECT_MESSAGES.saveFailed };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: CORRECT_MESSAGES.saveFailed };
  }
}
