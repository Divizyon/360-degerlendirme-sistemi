// Puanlama ayarları merkez sayfasının verisini yükler (saf kurallar; Supabase bağlantısı data.ts'dedir).
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

export const SCORING_SETTINGS_MESSAGES = {
  periodNotFound: "Değerlendirme dönemi bulunamadı.",
  loadFailed: "Puanlama ayarları yüklenemedi. Lütfen tekrar deneyin.",
} as const;

export type ScoringSettingsPageData = {
  period: {
    id: string;
    title: string | null;
  };
};

export type AuthorizeScoringSettingsResult = { ok: true } | { ok: false; message: string };

export interface LoadScoringSettingsDeps {
  authorize(periodId: unknown): Promise<AuthorizeScoringSettingsResult>;
  getPeriod(periodId: string): Promise<unknown>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

const periodSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
});

export async function loadScoringSettings(
  periodId: unknown,
  deps: LoadScoringSettingsDeps,
): Promise<ActionResult<ScoringSettingsPageData>> {
  try {
    const auth = await deps.authorize(periodId);
    if (!auth.ok) return auth;

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: SCORING_SETTINGS_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: SCORING_SETTINGS_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);

    return {
      ok: true,
      data: {
        period: {
          id: period.id,
          title: period.title,
        },
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SCORING_SETTINGS_MESSAGES.loadFailed };
  }
}
