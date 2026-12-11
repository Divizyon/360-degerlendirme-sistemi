// Dönemin seviye ayarları sayfası verisini yükler (US 5.2.2, CU-z8r3feb5yk).
// Saf kurallar: Supabase bağlantısı level-settings-data.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { checkLevelSettingsEditable, LEVEL_SETTINGS_MESSAGES } from "./level-settings-rules";
import { type ExistingScoreLevel } from "./level-settings-rules";
import { LEVEL_RATER_TYPES, sortLevelRows } from "./level-settings-schemas";

export type LevelSettingsPageData = {
  period: {
    id: string;
    title: string | null;
    status: "draft" | "active" | "closed";
    resultStatus: "pending" | "approved" | "published";
  };
  levels: ExistingScoreLevel[];
  editable: boolean;
  lockedReason: string | null;
  hasComputedResults: boolean;
};

export type AuthorizeLevelSettingsResult = { ok: true } | { ok: false; message: string };

export interface LoadLevelSettingsDeps {
  authorize(periodId: unknown): Promise<AuthorizeLevelSettingsResult>;
  getPeriod(periodId: string): Promise<unknown>;
  listScoreLevels(periodId: string): Promise<unknown>;
  hasComputedResults(periodId: string): Promise<boolean>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

const periodSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
});

const scoreLevelRowsSchema = z.array(
  z.object({
    id: z.string(),
    label: z.string(),
    min_score: z.coerce.number(),
    max_score: z.coerce.number(),
    rater_type: z.enum(LEVEL_RATER_TYPES).nullable(),
  }),
);

export function mapStoredScoreLevels(raw: unknown): ExistingScoreLevel[] {
  const mapped = scoreLevelRowsSchema.parse(raw).map((row) => ({
    id: row.id,
    raterType: row.rater_type,
    label: row.label,
    minScore: row.min_score,
    maxScore: row.max_score,
  }));
  return sortLevelRows(mapped);
}

export async function loadLevelSettings(
  periodId: unknown,
  deps: LoadLevelSettingsDeps,
): Promise<ActionResult<LevelSettingsPageData>> {
  try {
    const auth = await deps.authorize(periodId);
    if (!auth.ok) return auth;

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: LEVEL_SETTINGS_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: LEVEL_SETTINGS_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);

    const [levelRows, hasComputedResults] = await Promise.all([
      deps.listScoreLevels(id.data),
      period.status === "closed" ? deps.hasComputedResults(id.data) : Promise.resolve(false),
    ]);

    const editCheck = checkLevelSettingsEditable(period.result_status);

    return {
      ok: true,
      data: {
        period: {
          id: period.id,
          title: period.title,
          status: period.status,
          resultStatus: period.result_status,
        },
        levels: mapStoredScoreLevels(levelRows),
        editable: editCheck.ok,
        lockedReason: editCheck.ok ? null : editCheck.message,
        hasComputedResults,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: LEVEL_SETTINGS_MESSAGES.loadFailed };
  }
}
