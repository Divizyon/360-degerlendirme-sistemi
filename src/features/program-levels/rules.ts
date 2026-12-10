// Program düzeyi seviye girişi için rol ve hata kuralları (US 5.1.1, CU-z8r3feb5ym).
// Saf kurallar: veritabanına bağlanmaz.
import type { Role } from "@/lib/auth/roles";
import type { Database } from "@/types/database";

export type DbPeriodSource = Database["deg360"]["Enums"]["period_source"];

export const PERIOD_SOURCE_LABELS: Record<DbPeriodSource, string> = {
  system: "360° Sistem",
  peer_import: "Akran aktarımı",
  baseline_inventory: "Başlangıç envanteri",
  end_inventory: "Bitiş envanteri",
};

/**
 * Açık karar (PO teyidi bekleniyor): şimdilik DB'deki (deg360.program_levels) izinle
 * uyumlu olarak yalnız Direktörlük girer. Karar değişirse yalnız bu sabit güncellenir.
 */
export const PROGRAM_LEVEL_EDITOR_ROLES = ["direktor"] as const satisfies readonly Role[];

export const PROGRAM_LEVEL_MESSAGES = {
  periodInvalid: "Geçersiz dönem kimliği.",
  levelRequired: "Lütfen bir seviye seçin.",
  publishedLocked: "Sonuçlar yayımlandığı için değiştirilemez.",
  noLevelsDefined:
    "Bu dönem için seviye listesi tanımlanmamış. Program ekibi Seviyeler sayfasından tanımlamalı.",
  invalidLevelForPeriod: "Seviye bu dönemin listesinde değil.",
  forbidden: "Bu işlem için yetkiniz yok.",
  loadFailed: "Program seviyeleri yüklenemedi. Lütfen sayfayı yenileyin.",
  saveFailed: "Program seviyesi kaydedilemedi. Lütfen tekrar deneyin.",
  deleteFailed: "Program seviyesi kaldırılamadı. Lütfen tekrar deneyin.",
  deleteNotFoundOrForbidden: "Kaldırılacak program seviyesi bulunamadı veya bu işlem için yetkiniz yok.",
} as const;

export function isProgramLevelLocked(resultStatus: string): boolean {
  return resultStatus === "published";
}

function dbErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code?: unknown };
  return typeof code === "string" ? code : undefined;
}

export function isKnownProgramLevelDbError(error: unknown): boolean {
  const code = dbErrorCode(error);
  return code === "55000" || code === "23514" || code === "42501";
}

/** Veritabanı tetikleyici ve RLS hata kodlarını kullanıcıya gösterilen Türkçe mesaja çevirir. */
export function mapProgramLevelDbError(error: unknown, fallback: string): string {
  const code = dbErrorCode(error);
  if (code === "55000") return PROGRAM_LEVEL_MESSAGES.publishedLocked;
  if (code === "23514") return PROGRAM_LEVEL_MESSAGES.invalidLevelForPeriod;
  if (code === "42501") return PROGRAM_LEVEL_MESSAGES.forbidden;
  return fallback;
}
