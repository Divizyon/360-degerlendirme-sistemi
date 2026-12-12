// Dönemin tür bazlı ve genel puan seviyelerini kaydetme (US 5.2.2, CU-z8r3feb5yk).
// Saf kurallar: Supabase bağlantısı level-settings-actions.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { type AuthorizeLevelSettingsResult, mapStoredScoreLevels } from "./level-settings-load";
import {
  checkLevelSettingsEditable,
  computeLevelSettingsDiff,
  type ExistingScoreLevel,
  isKnownLevelSettingsDbError,
  LEVEL_SETTINGS_MESSAGES,
  type LevelSettingsDiff,
  mapLevelSettingsDbError,
} from "./level-settings-rules";
import { levelSettingsSchema } from "./level-settings-schemas";

export type SaveLevelSettingsResult = {
  levels: ExistingScoreLevel[];
  needsRecompute: boolean;
};

export interface SaveLevelSettingsDeps {
  authorize(periodId: unknown): Promise<AuthorizeLevelSettingsResult>;
  getPeriod(periodId: string): Promise<unknown>;
  listScoreLevels(periodId: string): Promise<unknown>;
  applyDiff(periodId: string, diff: LevelSettingsDiff): Promise<void>;
  hasComputedResults(periodId: string): Promise<boolean>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

const periodSchema = z.object({
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
});

export async function saveLevelSettings(
  periodId: unknown,
  input: unknown,
  deps: SaveLevelSettingsDeps,
): Promise<ActionResult<SaveLevelSettingsResult>> {
  try {
    // 1. Oturum ve rol kontrolü her şeyden önce.
    const auth = await deps.authorize(periodId);
    if (!auth.ok) return auth;

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: LEVEL_SETTINGS_MESSAGES.periodNotFound };

    // 2. Yazmadan önce listenin tamamını Zod ile doğrula.
    const parsed = levelSettingsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? LEVEL_SETTINGS_MESSAGES.invalidForm,
      };
    }

    // 3. Kilit kontrolü: yalnızca result_status === "pending" iken değiştirilebilir.
    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: LEVEL_SETTINGS_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);

    const editable = checkLevelSettingsEditable(period.result_status);
    if (!editable.ok) return { ok: false, message: editable.message };

    // 4. Kimlik bazlı fark: mevcut satırları güncelle, yenileri ekle, yalnız kaldırılanları sil.
    const existing = mapStoredScoreLevels(await deps.listScoreLevels(id.data));
    const diff = computeLevelSettingsDiff(existing, parsed.data.levels, parsed.data.loadedIds);
    if (!diff.ok) return diff;

    await deps.applyDiff(id.data, diff.diff);

    const [freshLevels, hasResults] = await Promise.all([
      deps.listScoreLevels(id.data),
      period.status === "closed" ? deps.hasComputedResults(id.data) : Promise.resolve(false),
    ]);

    return {
      ok: true,
      data: {
        levels: mapStoredScoreLevels(freshLevels),
        needsRecompute: period.status === "closed" && period.result_status === "pending" && hasResults,
      },
    };
  } catch (error) {
    if (!isKnownLevelSettingsDbError(error)) {
      deps.logError?.(error);
    }
    return { ok: false, message: mapLevelSettingsDbError(error, LEVEL_SETTINGS_MESSAGES.saveFailed) };
  }
}
