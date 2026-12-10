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
  recomputeHint: "Değişikliğin sonuçlara yansıması için Sonuçlar sayfasından 'Sonuçları yeniden hesapla'yı çalıştırın.",
} as const;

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
 * - Mevcut ve değişmiş satırlar `id` ile güncellenir,
 * - Yeni satırlar eklenir,
 * - Yalnızca kullanıcının kaldırdığı satırlar silinir.
 */
export function computeLevelSettingsDiff(
  existing: readonly ExistingScoreLevel[],
  submitted: readonly LevelSettingsRow[],
): DiffResult {
  const existingById = new Map(existing.map((row) => [row.id, row]));
  const seenIds = new Set<string>();
  const toUpdate: ExistingScoreLevel[] = [];
  const toInsert: NewScoreLevel[] = [];

  for (const row of submitted) {
    if (row.id !== undefined) {
      const current = existingById.get(row.id);
      if (!current || seenIds.has(row.id)) {
        return { ok: false, message: LEVEL_SETTINGS_MESSAGES.staleList };
      }
      seenIds.add(row.id);

      const changed =
        current.raterType !== row.raterType ||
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

  const toDeleteIds = existing.filter((row) => !seenIds.has(row.id)).map((row) => row.id);
  return { ok: true, diff: { toUpdate, toInsert, toDeleteIds } };
}
