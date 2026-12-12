// Puan seviyelerinin kilit ve değişiklik (diff) kuralları (US 5.2.2, CU-z8r3feb5yk).
// Saf fonksiyonlar: veritabanına bağlanmaz.
import type { LevelRaterType, LevelSettingsRow } from "./level-settings-schemas";

export type LevelRuleResult = { ok: true } | { ok: false; message: string };

export const LEVEL_SETTINGS_LOCKED_MESSAGE = "Sonuçlar onaylandığı için seviyeler değiştirilemez.";

export const LEVEL_SETTINGS_MESSAGES = {
  notSignedIn: "Bu işlem için giriş yapmalısınız.",
  forbidden: "Bu işlem için yetkiniz yok.",
  periodNotFound: "Dönem bulunamadı.",
  invalidForm: "Formdaki hataları düzeltin.",
  staleList: "Seviye listesi başka bir oturumda değişmiş. Sayfayı yenileyip tekrar deneyin.",
  loadFailed: "Seviyeler yüklenemedi. Lütfen sayfayı yenileyin.",
  saveFailed: "Seviyeler kaydedilemedi. Lütfen tekrar deneyin.",
  levelUsedByProgram:
    "Bu seviye program seviyesi olarak seçilmiş. Önce Program seviyesi sayfasından değiştirin.",
  recomputeHint: "Değişikliğin sonuçlara yansıması için Sonuçlar sayfasından 'Sonuçları yeniden hesapla'yı çalıştırın.",
} as const;

function dbErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code?: unknown };
  return typeof code === "string" ? code : undefined;
}

/**
 * 23503: silinmek istenen seviye deg360.program_levels.level_id tarafından kullanılıyor
 * (foreign key, on delete restrict).
 */
export function isKnownLevelSettingsDbError(error: unknown): boolean {
  return dbErrorCode(error) === "23503";
}

/** Bilinen veritabanı hata kodlarını kullanıcıya gösterilen Türkçe mesaja çevirir. */
export function mapLevelSettingsDbError(error: unknown, fallback: string): string {
  if (dbErrorCode(error) === "23503") return LEVEL_SETTINGS_MESSAGES.levelUsedByProgram;
  return fallback;
}

/**
 * Seviye listesi yalnızca sonuçlar onaylanana kadar (result_status === "pending") düzenlenebilir.
 * Onaylandıktan (approved) veya yayımlandıktan (published) sonra salt okunur olur.
 */
export function checkLevelSettingsEditable(resultStatus: string): LevelRuleResult {
  if (resultStatus === "pending") return { ok: true };
  return { ok: false, message: LEVEL_SETTINGS_LOCKED_MESSAGE };
}

export type ExistingScoreLevel = {
  id: string;
  raterType: LevelRaterType;
  label: string;
  minScore: number;
  maxScore: number;
};

export type NewScoreLevel = Omit<ExistingScoreLevel, "id">;

export type LevelSettingsDiff = {
  toUpdate: ExistingScoreLevel[];
  toInsert: NewScoreLevel[];
  toDeleteIds: string[];
};

export type DiffResult = { ok: true; diff: LevelSettingsDiff } | { ok: false; message: string };

/**
 * Mevcut satırları silip yeniden eklemek yerine (participant_results.level_id ON DELETE SET NULL
 * olduğundan sonuçlardaki seviyeler boşalmasın) kimlik bazlı fark çıkarır:
 * - Veritabanında olup `loadedIds` içinde olmayan (başka oturumda eklenmiş) satır varsa reddeder.
 * - Mevcut satırın `raterType` alanı değiştirilmişse güncelleme yapmaz, reddeder.
 * - Değişen mevcut satırlar `id` ile güncellenir, yeni satırlar eklenir.
 * - Yalnızca `loadedIds` içinde olup gönderilen listede olmayan satırlar silinir.
 */
export function computeLevelSettingsDiff(
  existing: readonly ExistingScoreLevel[],
  submitted: readonly LevelSettingsRow[],
  loadedIds: readonly string[],
): DiffResult {
  const existingById = new Map(existing.map((row) => [row.id, row]));
  const loadedSet = new Set(loadedIds);
  if (existing.some((row) => !loadedSet.has(row.id))) {
    return { ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList };
  }

  const seenIds = new Set<string>();
  const toUpdate: ExistingScoreLevel[] = [];
  const toInsert: NewScoreLevel[] = [];

  for (const row of submitted) {
    if (row.id !== undefined) {
      const current = existingById.get(row.id);
      if (!current || !loadedSet.has(row.id) || seenIds.has(row.id)) {
        return { ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList };
      }
      if (current.raterType !== row.raterType) {
        return { ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList };
      }
      seenIds.add(row.id);

      const changed =
        current.label !== row.label ||
        current.minScore !== row.minScore ||
        current.maxScore !== row.maxScore;

      if (changed) {
        toUpdate.push({
          id: row.id,
          raterType: row.raterType,
          label: row.label,
          minScore: row.minScore,
          maxScore: row.maxScore,
        });
      }
      continue;
    }

    toInsert.push({
      raterType: row.raterType,
      label: row.label,
      minScore: row.minScore,
      maxScore: row.maxScore,
    });
  }

  const toDeleteIds = existing
    .filter((row) => loadedSet.has(row.id) && !seenIds.has(row.id))
    .map((row) => row.id);
  return { ok: true, diff: { toUpdate, toInsert, toDeleteIds } };
}
