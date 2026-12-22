// Program (iterasyon) seviye tanımlarını okuma ve kaydetme (Efe, 21 Aralık 2026; deg360.iteration_levels).
// Saf akış: Supabase bağlantısı iteration-levels-data.ts ve iteration-levels-actions.ts'dedir.
// Tablo ve RPC henüz src/types/database.ts'de yok; satırlar Zod ile doğrulanır (database.ts elle değiştirilmez).
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import type { AuthResult } from "@/lib/auth/guard";

import {
  type IterationLevel,
  ITERATION_LEVEL_MESSAGES,
  mapIterationLevelsDbError,
  saveIterationLevelsSchema,
} from "./iteration-levels-rules";

/** Düzenleyebilen rol (Efe, 21 Ara: aralıkları program ekibi elle belirler). Direktörlük yalnız okur (RLS). */
export const ITERATION_LEVEL_EDITOR_ROLES = ["program_ekibi"] as const;
export const ITERATION_LEVEL_READER_ROLES = ["program_ekibi", "direktor"] as const;

/**
 * Seviye listesinin kapsamı (Efe, 22 Ara): program listesi Genel bakıştaki Program seviyesi kartında, kişi listesi
 * Sonuçlar sayfasının kişi bazlı yerlerinde (Kişiler sekmesi, kişi sayfası) kullanılır. deg360.iteration_levels.scope.
 */
export const LEVEL_SCOPES = ["program", "person"] as const;
export type LevelScope = (typeof LEVEL_SCOPES)[number];

export type StoredIterationLevel = IterationLevel & { id: string; position: number };

export type IterationOption = { id: number; name: string; startsOn: string; endsOn: string };

export type IterationLevelsPageData = {
  iterations: IterationOption[];
  iteration: IterationOption | null;
  levels: StoredIterationLevel[];
  /** Listenin en son güncellenme zamanı; eşzamanlı kayıt kontrolü için düzenleyiciye verilir. */
  updatedAt: string | null;
  canEdit: boolean;
};

const levelRowsSchema = z.array(
  z.object({
    id: z.string(),
    label: z.string(),
    min_score: z.coerce.number(),
    max_score: z.coerce.number(),
    position: z.coerce.number(),
    updated_at: z.string(),
  }),
);

const iterationRowsSchema = z.array(
  z.object({ id: z.coerce.number(), name: z.string(), starts_on: z.string(), ends_on: z.string() }),
);

export function parseLevelRows(raw: unknown): { levels: StoredIterationLevel[]; updatedAt: string | null } {
  const rows = levelRowsSchema.parse(raw ?? []).toSorted((a, b) => a.position - b.position);
  const updatedAt = rows.reduce<string | null>((max, row) => (max === null || row.updated_at > max ? row.updated_at : max), null);
  return {
    levels: rows.map((row) => ({
      id: row.id,
      label: row.label,
      minScore: row.min_score,
      maxScore: row.max_score,
      position: row.position,
    })),
    updatedAt,
  };
}

/** Parametre geçerli bir iterasyonsa o; değilse bugünü kapsayan, o da yoksa en son başlayan iterasyon. */
export function pickIteration(
  iterations: readonly IterationOption[],
  param: number | null,
  today: string,
): IterationOption | null {
  const byParam = param === null ? undefined : iterations.find((i) => i.id === param);
  if (byParam) return byParam;
  const current = iterations.find((i) => i.startsOn <= today && today <= i.endsOn);
  if (current) return current;
  return iterations.toSorted((a, b) => b.startsOn.localeCompare(a.startsOn))[0] ?? null;
}

export interface LoadIterationLevelsDeps {
  authorize(): Promise<AuthResult>;
  listIterations(): Promise<unknown>;
  listLevels(iterationId: number, scope: LevelScope): Promise<unknown>;
  /** Bugünün tarihi (YYYY-MM-DD, İstanbul). */
  today(): string;
  logError(error: unknown): void;
}

export async function loadIterationLevelsPage(
  iterationParam: number | null,
  scope: LevelScope,
  deps: LoadIterationLevelsDeps,
): Promise<ActionResult<IterationLevelsPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;
    const canEdit = (ITERATION_LEVEL_EDITOR_ROLES as readonly string[]).includes(auth.user.role);

    const iterations = iterationRowsSchema
      .parse((await deps.listIterations()) ?? [])
      .map((row) => ({ id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on }))
      .toSorted((a, b) => b.startsOn.localeCompare(a.startsOn));
    const iteration = pickIteration(iterations, iterationParam, deps.today());
    if (iteration === null) return { ok: true, data: { iterations, iteration, levels: [], updatedAt: null, canEdit } };

    const { levels, updatedAt } = parseLevelRows(await deps.listLevels(iteration.id, scope));
    return { ok: true, data: { iterations, iteration, levels, updatedAt, canEdit } };
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: ITERATION_LEVEL_MESSAGES.loadFailed };
  }
}

export type SaveIterationLevelsResult = { levels: StoredIterationLevel[]; updatedAt: string | null };

export interface SaveIterationLevelsDeps {
  authorize(): Promise<AuthResult>;
  /** deg360.save_iteration_levels; hata kodu error.code ile döner. */
  save(args: {
    p_iteration_id: number;
    p_levels: { label: string; min_score: number; max_score: number }[];
    p_expected_updated_at: string | null;
    p_scope: LevelScope;
  }): Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
  logError(error: unknown): void;
}

export async function saveIterationLevels(
  scope: LevelScope,
  input: unknown,
  deps: SaveIterationLevelsDeps,
): Promise<ActionResult<SaveIterationLevelsResult>> {
  // Server Action dışarıdan çağrılabilir: önce oturum ve rol.
  const auth = await deps.authorize();
  if (!auth.ok) return auth;

  const parsed = saveIterationLevelsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? ITERATION_LEVEL_MESSAGES.invalidForm };
  }

  try {
    const { data, error } = await deps.save({
      p_iteration_id: parsed.data.iterationId,
      p_levels: parsed.data.levels.map((level) => ({
        label: level.label,
        min_score: level.minScore,
        max_score: level.maxScore,
      })),
      p_expected_updated_at: parsed.data.expectedUpdatedAt,
      p_scope: scope,
    });
    if (error) {
      deps.logError(error);
      return { ok: false, message: mapIterationLevelsDbError(error.code) };
    }
    return { ok: true, data: parseLevelRows(data) };
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: ITERATION_LEVEL_MESSAGES.saveFailed };
  }
}
