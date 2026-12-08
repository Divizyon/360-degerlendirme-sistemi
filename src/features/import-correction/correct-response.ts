// Aktarılmış tek cevabı düzeltme (US 2.4.5, T2.4.5-1, AC1–AC3, AC6, AC7).
// Yalnızca kurallar: Supabase'e gereken her şey `deps` ile gelir. Gerçek `deps` actions.ts'dedir.
// Asıl denetim veritabanındadır (deg360.correct_imported_response): yalnız aktarılmış cevap,
// yayımlanmamış sonuç, zorunlu gerekçe; denetim kaydı aynı işlemde yazılır.
import type { ActionResult } from "@/lib/action-result";

import { CORRECTION_MESSAGES, type Correction, correctionSchema } from "./schemas";

export const CORRECT_MESSAGES = {
  notSignedIn: "Bu işlem için giriş yapmalısınız.",
  forbidden: "Bu işlem için yetkiniz yok.",
  saveFailed: "Düzeltme kaydedilemedi. Lütfen tekrar deneyin.",
} as const;

/** Veritabanının döndürdüğü hata: code PostgreSQL hata kodudur (ör. P0001). */
export type CorrectError = { code?: string; message: string };

export interface CorrectResponseDeps {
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
): Promise<ActionResult> {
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
    if (error === null) return { ok: true, data: undefined };
    if (error.code === "42501") return { ok: false, message: CORRECT_MESSAGES.forbidden };
    if (error.code !== undefined && USER_FACING_CODES.has(error.code)) return { ok: false, message: error.message };

    deps.logError?.(error);
    return { ok: false, message: CORRECT_MESSAGES.saveFailed };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: CORRECT_MESSAGES.saveFailed };
  }
}
